-- SkoolSync database schema for Supabase (multi-school).
-- Run this in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- It is safe to re-run: it only creates what is missing and replaces functions/policies.
--
-- Upgrading from the first, single-school version? Running this script removes the old
-- single-school tables (they only held sample/test data). Staff accounts are kept.

-------------------------------------------------------------------------------
-- 0. Remove the version-1 single-school tables, if present
-------------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.school') is not null then
    drop table if exists public.attendance, public.payments, public.activities, public.students,
      public.fees, public.timetable, public.programmes, public.periods, public.activity_types,
      public.index_counters, public.school, public.profiles cascade;
    drop function if exists public.replace_workspace(jsonb);
    drop function if exists public.delete_student(text);
    drop function if exists public.next_student_index(text);
    drop function if exists public.keep_one_admin() cascade;
  end if;
end;
$$;

-------------------------------------------------------------------------------
-- 1. Platform owners, schools and staff accounts
-------------------------------------------------------------------------------

-- People who run SkoolSync itself and approve new schools.
-- Add yourself after running this script (see README).
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  join_code text not null unique,
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended')),
  -- School profile and grading settings, filled in during first-time setup.
  profile jsonb,
  settings jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One school per account. school_id is null until the person creates or joins a school.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  school_id uuid references public.schools (id) on delete set null,
  role text check (role in ('admin', 'teacher', 'pending')),
  created_at timestamptz not null default now(),
  check ((school_id is null) = (role is null))
);

create index if not exists profiles_school_idx on public.profiles (school_id);

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;

create or replace function public.my_school_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select school_id from public.profiles where id = auth.uid()
$$;

-- Role in the person's own school, but only while that school is active.
create or replace function public.my_active_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.role
  from public.profiles p
  join public.schools s on s.id = p.school_id
  where p.id = auth.uid() and s.status = 'active'
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
as $$
  select coalesce(public.my_active_role() in ('admin', 'teacher'), false)
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce(public.my_active_role() = 'admin', false)
$$;

-- Every new sign-up gets a profile with no school yet.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts created before this script ran also need a profile.
insert into public.profiles (id, email, full_name)
select id, coalesce(email, ''), coalesce(raw_user_meta_data ->> 'full_name', '')
from auth.users
on conflict (id) do nothing;

-- Guard rails on staff changes:
--  * a school always keeps at least one admin
--  * a school admin can only approve, change roles, or remove people in their own school
create or replace function public.guard_profile_change()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_school uuid := coalesce(old.school_id, new.school_id);
begin
  if tg_op = 'UPDATE'
     and new.school_id is not null
     and new.school_id is distinct from old.school_id
     and auth.uid() is not null
     and not public.is_platform_admin()
     and current_setting('skoolsync.membership_change', true) is distinct from 'on' then
    raise exception 'Staff can only join a school with its join code.';
  end if;

  -- Applies everywhere, including the Supabase dashboard: to delete a school's only
  -- admin, make someone else admin first.
  if old.role = 'admin'
     and current_setting('skoolsync.deleting_school', true) is distinct from 'on'
     and (tg_op = 'DELETE' or new.role is distinct from 'admin' or new.school_id is distinct from old.school_id)
     and (select count(*) from public.profiles where school_id = v_school and role = 'admin') <= 1 then
    raise exception 'A school needs at least one admin. Make someone else admin first.';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard
  before update or delete on public.profiles
  for each row execute function public.guard_profile_change();

-- Only platform owners may approve or suspend a school.
create or replace function public.guard_school_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status is distinct from old.status
     and auth.uid() is not null
     and not public.is_platform_admin() then
    raise exception 'Only SkoolSync platform owners can change a school''s status.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists schools_guard on public.schools;
create trigger schools_guard
  before update on public.schools
  for each row execute function public.guard_school_change();

-------------------------------------------------------------------------------
-- 2. School data. Every row belongs to one school.
-------------------------------------------------------------------------------

create table if not exists public.programmes (
  school_id uuid not null default public.my_school_id() references public.schools (id) on delete cascade,
  name text not null,
  code text not null,
  subjects text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (school_id, name)
);

create table if not exists public.periods (
  school_id uuid not null default public.my_school_id() references public.schools (id) on delete cascade,
  id text not null,
  name text not null,
  start_month text not null default '',
  end_month text not null default '',
  ca_split numeric not null,
  exam_split numeric not null,
  assessment_mode text not null default 'STANDARD'
    check (assessment_mode in ('STANDARD', 'EXAM_ONLY', 'CA_ONLY')),
  created_at timestamptz not null default now(),
  primary key (school_id, id)
);

create table if not exists public.activity_types (
  school_id uuid not null default public.my_school_id() references public.schools (id) on delete cascade,
  name text not null,
  weight numeric not null,
  created_at timestamptz not null default now(),
  primary key (school_id, name)
);

create table if not exists public.students (
  school_id uuid not null default public.my_school_id() references public.schools (id) on delete cascade,
  id text not null,
  index_no text not null,
  name text not null,
  gender text not null check (gender in ('Female', 'Male')),
  programme text not null,
  period_id text not null,
  subjects text[] not null default '{}',
  year int not null default 1,
  enrolled text not null default '',
  dob text not null default '',
  location text not null default '',
  phone text not null default '',
  email text not null default '',
  guardian text not null default '',
  guardphone text not null default '',
  status text not null default 'Active' check (status in ('Active', 'Graduated', 'Suspended')),
  created_at timestamptz not null default now(),
  primary key (school_id, id),
  unique (school_id, index_no)
);

create table if not exists public.activities (
  school_id uuid not null default public.my_school_id() references public.schools (id) on delete cascade,
  id text not null,
  title text not null,
  programme text not null,
  subject text not null,
  type text not null,
  total numeric not null check (total > 0),
  date text not null,
  period_id text not null,
  note text not null default '',
  exam boolean not null default false,
  scores jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (school_id, id)
);

create table if not exists public.attendance (
  school_id uuid not null default public.my_school_id(),
  student_id text not null,
  date text not null,
  status text not null check (status in ('Present', 'Late', 'Excused', 'Absent')),
  primary key (school_id, student_id, date),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);

create table if not exists public.fees (
  school_id uuid not null default public.my_school_id() references public.schools (id) on delete cascade,
  id text not null,
  label text not null,
  amount numeric not null check (amount > 0),
  programme text,
  created_at timestamptz not null default now(),
  primary key (school_id, id)
);

create table if not exists public.payments (
  school_id uuid not null default public.my_school_id(),
  id text not null,
  student_id text not null,
  amount numeric not null check (amount > 0),
  date text not null,
  method text not null check (method in ('Mobile Money', 'Bank Transfer', 'Cash')),
  reference text not null default '',
  created_at timestamptz not null default now(),
  primary key (school_id, id),
  foreign key (school_id, student_id) references public.students (school_id, id) on delete cascade
);

create table if not exists public.timetable (
  school_id uuid not null default public.my_school_id() references public.schools (id) on delete cascade,
  id text not null,
  day int not null check (day between 0 and 4),
  start_minutes int not null,
  end_minutes int not null,
  subject text not null,
  programme text not null,
  category text not null check (category in ('Core', 'Elective', 'Lab', 'Assembly')),
  teacher text not null default '',
  room text not null default '',
  created_at timestamptz not null default now(),
  primary key (school_id, id),
  check (end_minutes > start_minutes)
);

create table if not exists public.index_counters (
  school_id uuid not null default public.my_school_id() references public.schools (id) on delete cascade,
  key text not null,
  value int not null default 0,
  primary key (school_id, key)
);

create index if not exists attendance_school_date_idx on public.attendance (school_id, date);
create index if not exists payments_school_student_idx on public.payments (school_id, student_id);

-------------------------------------------------------------------------------
-- 3. Row level security
--   Everything is limited to the person's own school, and only while it is active.
--   admin   : everything in their school
--   teacher : read everything; add/edit students, assessments, scores, attendance
--   pending : nothing until a school admin approves them
-------------------------------------------------------------------------------

alter table public.platform_admins enable row level security;
alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.programmes enable row level security;
alter table public.periods enable row level security;
alter table public.activity_types enable row level security;
alter table public.students enable row level security;
alter table public.activities enable row level security;
alter table public.attendance enable row level security;
alter table public.fees enable row level security;
alter table public.payments enable row level security;
alter table public.timetable enable row level security;
alter table public.index_counters enable row level security;

drop policy if exists "see own platform role" on public.platform_admins;
create policy "see own platform role" on public.platform_admins
  for select using (user_id = auth.uid());

drop policy if exists "members see their school" on public.schools;
create policy "members see their school" on public.schools
  for select using (id = public.my_school_id() or public.is_platform_admin());
drop policy if exists "school admins edit their school" on public.schools;
create policy "school admins edit their school" on public.schools
  for update using ((id = public.my_school_id() and public.is_admin()) or public.is_platform_admin())
  with check ((id = public.my_school_id() and public.is_admin()) or public.is_platform_admin());

drop policy if exists "see self, school admins see staff" on public.profiles;
create policy "see self, school admins see staff" on public.profiles
  for select using (
    id = auth.uid()
    or (school_id = public.my_school_id() and public.is_admin())
    or public.is_platform_admin()
  );
drop policy if exists "school admins manage staff" on public.profiles;
create policy "school admins manage staff" on public.profiles
  for update using (id <> auth.uid() and school_id = public.my_school_id() and public.is_admin())
  with check (school_id = public.my_school_id());

do $$
declare t text;
begin
  -- Staff read; only admins change.
  foreach t in array array['programmes', 'periods', 'activity_types', 'fees', 'payments', 'timetable']
  loop
    execute format('drop policy if exists "staff read" on public.%I', t);
    execute format('create policy "staff read" on public.%I for select using (school_id = public.my_school_id() and public.is_staff())', t);
    execute format('drop policy if exists "admins write" on public.%I', t);
    execute format('create policy "admins write" on public.%I for all using (school_id = public.my_school_id() and public.is_admin()) with check (school_id = public.my_school_id() and public.is_admin())', t);
  end loop;

  -- Staff read, add and edit; only admins delete.
  foreach t in array array['students', 'activities']
  loop
    execute format('drop policy if exists "staff read" on public.%I', t);
    execute format('create policy "staff read" on public.%I for select using (school_id = public.my_school_id() and public.is_staff())', t);
    execute format('drop policy if exists "staff insert" on public.%I', t);
    execute format('create policy "staff insert" on public.%I for insert with check (school_id = public.my_school_id() and public.is_staff())', t);
    execute format('drop policy if exists "staff update" on public.%I', t);
    execute format('create policy "staff update" on public.%I for update using (school_id = public.my_school_id() and public.is_staff()) with check (school_id = public.my_school_id() and public.is_staff())', t);
    execute format('drop policy if exists "admins delete" on public.%I', t);
    execute format('create policy "admins delete" on public.%I for delete using (school_id = public.my_school_id() and public.is_admin())', t);
  end loop;

  -- Any staff member reads and writes.
  foreach t in array array['attendance', 'index_counters']
  loop
    execute format('drop policy if exists "staff all" on public.%I', t);
    execute format('create policy "staff all" on public.%I for all using (school_id = public.my_school_id() and public.is_staff()) with check (school_id = public.my_school_id() and public.is_staff())', t);
  end loop;
end;
$$;

-------------------------------------------------------------------------------
-- 4. Functions the app calls
-------------------------------------------------------------------------------

-- A short, readable join code such as ACA-7K2P (no 0/O/1/I to avoid confusion).
create or replace function public.new_join_code(p_name text)
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  v_prefix text := upper(left(regexp_replace(coalesce(p_name, ''), '[^A-Za-z]', '', 'g'), 3));
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  if length(v_prefix) < 3 then v_prefix := rpad(v_prefix, 3, 'X'); end if;
  loop
    v_code := v_prefix || '-' ||
      (select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '')
       from generate_series(1, 4));
    exit when not exists (select 1 from public.schools where join_code = v_code);
  end loop;
  return v_code;
end;
$$;

-- Create a school; the creator becomes its admin. New schools wait for platform approval,
-- except those created by a platform owner.
create or replace function public.create_school(p_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_name text := trim(coalesce(p_name, ''));
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if length(v_name) < 3 then raise exception 'Enter the school''s full name.'; end if;
  if (select school_id from public.profiles where id = auth.uid()) is not null then
    raise exception 'Your account already belongs to a school.';
  end if;

  insert into public.schools (name, join_code, status, created_by)
  values (
    v_name,
    public.new_join_code(v_name),
    case when public.is_platform_admin() then 'active' else 'pending' end,
    auth.uid()
  )
  returning id into v_id;

  perform set_config('skoolsync.membership_change', 'on', true);
  update public.profiles set school_id = v_id, role = 'admin' where id = auth.uid();
  return v_id;
end;
$$;

-- Ask to join a school with its join code. The school's admin then approves.
create or replace function public.join_school(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_school public.schools;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if (select school_id from public.profiles where id = auth.uid()) is not null then
    raise exception 'Your account already belongs to a school.';
  end if;

  select * into v_school from public.schools
  where join_code = upper(trim(coalesce(p_code, ''))) and status = 'active';
  if v_school.id is null then
    raise exception 'No active school has that join code. Check it with your school admin.';
  end if;

  perform set_config('skoolsync.membership_change', 'on', true);
  update public.profiles set school_id = v_school.id, role = 'pending' where id = auth.uid();
  return v_school.name;
end;
$$;

-- Withdraw a join request that has not been approved yet (e.g. wrong school).
create or replace function public.cancel_join_request()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set school_id = null, role = null
  where id = auth.uid() and role = 'pending';
end;
$$;

-- Platform owners: permanently delete a suspended school and all of its data.
-- Its staff keep their accounts and return to the welcome screen with no school.
create or replace function public.delete_school(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only SkoolSync platform owners can delete schools.';
  end if;
  if not exists (select 1 from public.schools where id = p_id and status = 'suspended') then
    raise exception 'Suspend the school before deleting it.';
  end if;
  perform set_config('skoolsync.deleting_school', 'on', true);
  update public.profiles set school_id = null, role = null where school_id = p_id;
  delete from public.schools where id = p_id;
end;
$$;

-- School admins: remove someone from the school (they keep their account, with no school).
create or replace function public.remove_staff(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Only school admins can remove staff.'; end if;
  if p_user = auth.uid() then raise exception 'You cannot remove yourself.'; end if;
  update public.profiles set school_id = null, role = null
  where id = p_user and school_id = public.my_school_id();
  if not found then raise exception 'That person is not on your school''s staff.'; end if;
end;
$$;

-- School admins: replace the join code (e.g. if it was shared too widely).
create or replace function public.regenerate_join_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if not public.is_admin() then raise exception 'Only school admins can change the join code.'; end if;
  v_code := public.new_join_code((select name from public.schools where id = public.my_school_id()));
  update public.schools set join_code = v_code where id = public.my_school_id();
  return v_code;
end;
$$;

-- Next number in an index-number series (e.g. 'SCI-2611') for the person's school.
create or replace function public.next_student_index(p_key text)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare v int;
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  insert into public.index_counters as c (school_id, key, value)
  values (public.my_school_id(), p_key, 1)
  on conflict (school_id, key) do update set value = c.value + 1
  returning value into v;
  return v;
end;
$$;

-- Remove a student and their marks from every assessment (school admins only).
create or replace function public.delete_student(p_id text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare v_school uuid := public.my_school_id();
begin
  if not public.is_admin() then raise exception 'Only admins can remove students'; end if;
  update public.activities set scores = scores - p_id where school_id = v_school and scores ? p_id;
  delete from public.students where school_id = v_school and id = p_id;
end;
$$;

-- Replace all of the person's school data in one step (first-time setup, import, reset).
-- School admins only; affects only their own school; all-or-nothing.
create or replace function public.replace_workspace(payload jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_school uuid := public.my_school_id();
  v_now timestamptz := clock_timestamp();
begin
  if not public.is_admin() then raise exception 'Only school admins can replace school data'; end if;

  delete from public.attendance where school_id = v_school;
  delete from public.payments where school_id = v_school;
  delete from public.activities where school_id = v_school;
  delete from public.students where school_id = v_school;
  delete from public.fees where school_id = v_school;
  delete from public.timetable where school_id = v_school;
  delete from public.programmes where school_id = v_school;
  delete from public.periods where school_id = v_school;
  delete from public.activity_types where school_id = v_school;
  delete from public.index_counters where school_id = v_school;

  update public.schools
  set profile = payload -> 'school',
      settings = payload -> 'settings',
      name = coalesce(nullif(trim(payload -> 'school' ->> 'name'), ''), name)
  where id = v_school;

  -- Lists shown oldest-first keep their order with increasing timestamps.
  insert into public.programmes (school_id, name, code, subjects, created_at)
  select v_school, p ->> 'name', p ->> 'code',
         coalesce(array(select jsonb_array_elements_text(p -> 'subjects')), '{}'),
         v_now + make_interval(secs => ord / 1000.0)
  from jsonb_array_elements(coalesce(payload -> 'programmes', '[]')) with ordinality as x(p, ord);

  insert into public.periods (school_id, id, name, start_month, end_month, ca_split, exam_split, assessment_mode, created_at)
  select v_school, p ->> 'id', p ->> 'name', coalesce(p ->> 'start', ''), coalesce(p ->> 'end', ''),
         (p ->> 'caSplit')::numeric, (p ->> 'examSplit')::numeric,
         coalesce(p ->> 'assessmentMode', 'STANDARD'),
         v_now + make_interval(secs => ord / 1000.0)
  from jsonb_array_elements(coalesce(payload -> 'periods', '[]')) with ordinality as x(p, ord);

  insert into public.activity_types (school_id, name, weight, created_at)
  select v_school, p ->> 'name', (p ->> 'weight')::numeric, v_now + make_interval(secs => ord / 1000.0)
  from jsonb_array_elements(coalesce(payload -> 'types', '[]')) with ordinality as x(p, ord);

  insert into public.fees (school_id, id, label, amount, programme, created_at)
  select v_school, p ->> 'id', p ->> 'label', (p ->> 'amount')::numeric, p ->> 'programme',
         v_now + make_interval(secs => ord / 1000.0)
  from jsonb_array_elements(coalesce(payload -> 'fees', '[]')) with ordinality as x(p, ord);

  insert into public.timetable (school_id, id, day, start_minutes, end_minutes, subject, programme, category, teacher, room, created_at)
  select v_school, p ->> 'id', (p ->> 'day')::int, (p ->> 'startMinutes')::int, (p ->> 'endMinutes')::int,
         p ->> 'subject', p ->> 'programme', p ->> 'category',
         coalesce(p ->> 'teacher', ''), coalesce(p ->> 'room', ''),
         v_now + make_interval(secs => ord / 1000.0)
  from jsonb_array_elements(coalesce(payload -> 'timetable', '[]')) with ordinality as x(p, ord);

  -- Lists shown newest-first keep their order with decreasing timestamps.
  insert into public.students (school_id, id, index_no, name, gender, programme, period_id, subjects, year,
                               enrolled, dob, location, phone, email, guardian, guardphone, status, created_at)
  select v_school, p ->> 'id', p ->> 'index', p ->> 'name', p ->> 'gender', p ->> 'programme', p ->> 'periodId',
         coalesce(array(select jsonb_array_elements_text(p -> 'subjects')), '{}'),
         coalesce((p ->> 'year')::int, 1),
         coalesce(p ->> 'enrolled', ''), coalesce(p ->> 'dob', ''), coalesce(p ->> 'location', ''),
         coalesce(p ->> 'phone', ''), coalesce(p ->> 'email', ''), coalesce(p ->> 'guardian', ''),
         coalesce(p ->> 'guardphone', ''), coalesce(p ->> 'status', 'Active'),
         v_now - make_interval(secs => ord / 1000.0)
  from jsonb_array_elements(coalesce(payload -> 'students', '[]')) with ordinality as x(p, ord);

  insert into public.activities (school_id, id, title, programme, subject, type, total, date, period_id, note, exam, scores, created_at)
  select v_school, p ->> 'id', p ->> 'title', p ->> 'programme', p ->> 'subject', p ->> 'type',
         (p ->> 'total')::numeric, p ->> 'date', p ->> 'periodId', coalesce(p ->> 'note', ''),
         coalesce((p ->> 'exam')::boolean, false), coalesce(p -> 'scores', '{}'::jsonb),
         v_now - make_interval(secs => ord / 1000.0)
  from jsonb_array_elements(coalesce(payload -> 'activities', '[]')) with ordinality as x(p, ord);

  insert into public.payments (school_id, id, student_id, amount, date, method, reference, created_at)
  select v_school, p ->> 'id', p ->> 'studentId', (p ->> 'amount')::numeric, p ->> 'date', p ->> 'method',
         coalesce(p ->> 'reference', ''), v_now - make_interval(secs => ord / 1000.0)
  from jsonb_array_elements(coalesce(payload -> 'payments', '[]')) with ordinality as x(p, ord)
  where exists (select 1 from public.students s where s.school_id = v_school and s.id = p ->> 'studentId');

  insert into public.attendance (school_id, student_id, date, status)
  select v_school, p ->> 'studentId', p ->> 'date', p ->> 'status'
  from jsonb_array_elements(coalesce(payload -> 'attendance', '[]')) as x(p)
  where exists (select 1 from public.students s where s.school_id = v_school and s.id = p ->> 'studentId')
  on conflict (school_id, student_id, date) do update set status = excluded.status;

  insert into public.index_counters (school_id, key, value)
  select v_school, key, value::int
  from jsonb_each_text(coalesce(payload -> 'counters', '{}'::jsonb));
end;
$$;

-------------------------------------------------------------------------------
-- 5. Access for signed-in users (row level security above decides which rows)
-------------------------------------------------------------------------------

grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.schools, public.profiles, public.programmes, public.periods, public.activity_types,
  public.students, public.activities, public.attendance, public.fees, public.payments,
  public.timetable, public.index_counters
to authenticated;
grant select on public.platform_admins to authenticated;
revoke all on
  public.platform_admins, public.schools, public.profiles, public.programmes, public.periods,
  public.activity_types, public.students, public.activities, public.attendance, public.fees,
  public.payments, public.timetable, public.index_counters
from anon;

-- Schools are created only through create_school(), never inserted directly.
revoke insert, delete on public.schools from authenticated;
-- Profiles are created by the sign-up trigger, never inserted directly.
revoke insert on public.profiles from authenticated;

grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.create_school(text) to authenticated;
grant execute on function public.join_school(text) to authenticated;
grant execute on function public.cancel_join_request() to authenticated;
grant execute on function public.regenerate_join_code() to authenticated;
grant execute on function public.remove_staff(uuid) to authenticated;
grant execute on function public.delete_school(uuid) to authenticated;
grant execute on function public.next_student_index(text) to authenticated;
grant execute on function public.delete_student(text) to authenticated;
grant execute on function public.replace_workspace(jsonb) to authenticated;
revoke execute on function public.new_join_code(text) from public, anon, authenticated;
