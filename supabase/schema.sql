-- SkoolSync database schema for Supabase (multi-school).
-- Run this in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- It is safe to re-run: it only creates what is missing, adds missing safety checks,
-- and replaces functions and policies. It never deletes school data.

-------------------------------------------------------------------------------
-- 0. Refuse to run on a project that still has the old single-school tables
-------------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.school') is not null then
    raise exception 'This project still has tables from the first, single-school version of SkoolSync (public.school). They must be removed by hand before this script can run; this script never deletes data on its own.';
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
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    if auth.uid() is not null and not public.is_platform_admin() then
      raise exception 'Only SkoolSync platform owners can change a school''s status.';
    end if;
    perform public.log_platform_event('status: ' || old.status || ' -> ' || new.status, new.id, new.name);
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists schools_guard on public.schools;
create trigger schools_guard
  before update on public.schools
  for each row execute function public.guard_school_change();

-- A record of platform-owner actions (approving, suspending, deleting schools).
create table if not exists public.platform_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  actor_email text not null default '',
  action text not null,
  school_id uuid,
  school_name text not null default ''
);

create or replace function public.log_platform_event(p_action text, p_school_id uuid, p_school_name text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.platform_events (actor, actor_email, action, school_id, school_name)
  values (auth.uid(), coalesce((select email from auth.users where id = auth.uid()), ''), p_action, p_school_id, coalesce(p_school_name, ''));
$$;

-- Wrong join codes entered by each account, to stop anyone guessing codes in a loop.
-- Only the database functions use this table.
create table if not exists public.join_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists join_attempts_user_at_idx on public.join_attempts (user_id, at);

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
  -- Payment history is a financial record: a student who has payments cannot be deleted.
  constraint payments_student_fk foreign key (school_id, student_id)
    references public.students (school_id, id),
  constraint payments_school_fk foreign key (school_id)
    references public.schools (id) on delete cascade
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

-- Databases created before these safety checks existed: bring them up to date.
do $$
declare
  v_name text;
begin
  -- Payments must block deleting their student (older databases deleted them with the student).
  for v_name in
    select conname from pg_constraint
    where conrelid = 'public.payments'::regclass and contype = 'f'
      and confrelid = 'public.students'::regclass and confdeltype = 'c'
  loop
    execute format('alter table public.payments drop constraint %I', v_name);
  end loop;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.payments'::regclass and contype = 'f' and confrelid = 'public.students'::regclass
  ) then
    alter table public.payments add constraint payments_student_fk
      foreign key (school_id, student_id) references public.students (school_id, id);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.payments'::regclass and contype = 'f' and confrelid = 'public.schools'::regclass
  ) then
    alter table public.payments add constraint payments_school_fk
      foreign key (school_id) references public.schools (id) on delete cascade;
  end if;
end;
$$;

-- Dates are stored as YYYY-MM-DD text. These checks make the database refuse anything else,
-- so dates always sort correctly.
create or replace function public.is_iso_date(p text)
returns boolean
language sql
immutable
as $$
  select p ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
$$;

do $$
declare
  v_check record;
begin
  for v_check in
    select * from (values
      ('activities', 'activities_date_format', 'public.is_iso_date(date)'),
      ('attendance', 'attendance_date_format', 'public.is_iso_date(date)'),
      ('payments', 'payments_date_format', 'public.is_iso_date(date)'),
      ('students', 'students_enrolled_format', 'enrolled = '''' or public.is_iso_date(enrolled)'),
      ('students', 'students_dob_format', 'dob = '''' or public.is_iso_date(dob)')
    ) as t(tbl, name, expr)
  loop
    if not exists (select 1 from pg_constraint where conname = v_check.name) then
      execute format('alter table public.%I add constraint %I check (%s)', v_check.tbl, v_check.name, v_check.expr);
    end if;
  end loop;
end;
$$;

create index if not exists attendance_school_date_idx on public.attendance (school_id, date);
create index if not exists payments_school_student_idx on public.payments (school_id, student_id);

-------------------------------------------------------------------------------
-- 3. Row level security
--   The permission functions are wrapped as (select ...) so Postgres works them out once per
--   query instead of once for every row it checks.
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
  for select using (user_id = (select auth.uid()));

drop policy if exists "members see their school" on public.schools;
create policy "members see their school" on public.schools
  for select using (id = (select public.my_school_id()) or (select public.is_platform_admin()));
drop policy if exists "school admins edit their school" on public.schools;
create policy "school admins edit their school" on public.schools
  for update using ((id = (select public.my_school_id()) and (select public.is_admin())) or (select public.is_platform_admin()))
  with check ((id = (select public.my_school_id()) and (select public.is_admin())) or (select public.is_platform_admin()));

drop policy if exists "see self, school admins see staff" on public.profiles;
create policy "see self, school admins see staff" on public.profiles
  for select using (
    id = (select auth.uid())
    or (school_id = (select public.my_school_id()) and (select public.is_admin()))
    or (select public.is_platform_admin())
  );
drop policy if exists "school admins manage staff" on public.profiles;
create policy "school admins manage staff" on public.profiles
  for update using (id <> (select auth.uid()) and school_id = (select public.my_school_id()) and (select public.is_admin()))
  with check (school_id = (select public.my_school_id()));

do $$
declare t text;
begin
  -- Staff read; only admins change.
  foreach t in array array['programmes', 'periods', 'activity_types', 'fees', 'payments', 'timetable']
  loop
    execute format('drop policy if exists "staff read" on public.%I', t);
    execute format('create policy "staff read" on public.%I for select using (school_id = (select public.my_school_id()) and (select public.is_staff()))', t);
    execute format('drop policy if exists "admins write" on public.%I', t);
    execute format('create policy "admins write" on public.%I for all using (school_id = (select public.my_school_id()) and (select public.is_admin())) with check (school_id = (select public.my_school_id()) and (select public.is_admin()))', t);
  end loop;

  -- Staff read, add and edit; only admins delete.
  foreach t in array array['students', 'activities']
  loop
    execute format('drop policy if exists "staff read" on public.%I', t);
    execute format('create policy "staff read" on public.%I for select using (school_id = (select public.my_school_id()) and (select public.is_staff()))', t);
    execute format('drop policy if exists "staff insert" on public.%I', t);
    execute format('create policy "staff insert" on public.%I for insert with check (school_id = (select public.my_school_id()) and (select public.is_staff()))', t);
    execute format('drop policy if exists "staff update" on public.%I', t);
    execute format('create policy "staff update" on public.%I for update using (school_id = (select public.my_school_id()) and (select public.is_staff())) with check (school_id = (select public.my_school_id()) and (select public.is_staff()))', t);
    execute format('drop policy if exists "admins delete" on public.%I', t);
    execute format('create policy "admins delete" on public.%I for delete using (school_id = (select public.my_school_id()) and (select public.is_admin()))', t);
  end loop;

  -- Any staff member reads and writes.
  foreach t in array array['attendance', 'index_counters']
  loop
    execute format('drop policy if exists "staff all" on public.%I', t);
    execute format('create policy "staff all" on public.%I for all using (school_id = (select public.my_school_id()) and (select public.is_staff())) with check (school_id = (select public.my_school_id()) and (select public.is_staff()))', t);
  end loop;
end;
$$;

-------------------------------------------------------------------------------
-- 4. Functions the app calls
-------------------------------------------------------------------------------

-- A readable join code such as ACA-7K2PQ9: 6 random characters, about 1 billion possibilities
-- (no 0/O/1/I to avoid confusion). Older 4-character codes keep working.
create or replace function public.new_join_code(p_name text)
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  v_prefix text := upper(left(regexp_replace(coalesce(p_name, ''), '[^A-Za-z]', '', 'g'), 3));
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 32 characters, no 0/O/1/I
  v_bytes bytea;
  v_code text;
begin
  if length(v_prefix) < 3 then v_prefix := rpad(v_prefix, 3, 'X'); end if;
  for attempt in 1..25 loop
    -- gen_random_uuid() uses a cryptographically secure random source; 256 is a
    -- multiple of 32, so taking each byte modulo 32 picks characters evenly.
    v_bytes := uuid_send(gen_random_uuid());
    v_code := v_prefix || '-' ||
      substr(v_chars, 1 + get_byte(v_bytes, 0) % 32, 1) ||
      substr(v_chars, 1 + get_byte(v_bytes, 1) % 32, 1) ||
      substr(v_chars, 1 + get_byte(v_bytes, 2) % 32, 1) ||
      substr(v_chars, 1 + get_byte(v_bytes, 3) % 32, 1) ||
      substr(v_chars, 1 + get_byte(v_bytes, 4) % 32, 1) ||
      substr(v_chars, 1 + get_byte(v_bytes, 5) % 32, 1);
    if not exists (select 1 from public.schools where join_code = v_code) then
      return v_code;
    end if;
  end loop;
  raise exception 'Could not create a unique join code. Please try again.';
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
  if (select count(*) from public.join_attempts
      where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many incorrect join codes. Please wait an hour, and check the code with your school admin.';
  end if;

  select * into v_school from public.schools
  where join_code = upper(trim(coalesce(p_code, ''))) and status = 'active';
  if v_school.id is null then
    -- Record the wrong guess and return nothing (no error), so the record is kept.
    insert into public.join_attempts (user_id) values (auth.uid());
    delete from public.join_attempts where at < now() - interval '1 day';
    return null;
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
declare v_name text;
begin
  if not public.is_platform_admin() then
    raise exception 'Only SkoolSync platform owners can delete schools.';
  end if;
  select name into v_name from public.schools where id = p_id and status = 'suspended';
  if v_name is null then
    raise exception 'Suspend the school before deleting it.';
  end if;
  perform set_config('skoolsync.deleting_school', 'on', true);
  update public.profiles set school_id = null, role = null where school_id = p_id;
  delete from public.payments where school_id = p_id;
  delete from public.schools where id = p_id;
  perform public.log_platform_event('deleted school', p_id, v_name);
end;
$$;

-- Platform owners: every school with its staff numbers, without sending anyone's
-- personal details to the browser.
create or replace function public.platform_overview()
returns table (
  id uuid,
  name text,
  status text,
  join_code text,
  created_at timestamptz,
  staff_count int,
  pending_count int,
  admin_names text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only SkoolSync platform owners can see all schools.';
  end if;
  return query
  select s.id, s.name, s.status, s.join_code, s.created_at,
         (count(p.id) filter (where p.role in ('admin', 'teacher')))::int,
         (count(p.id) filter (where p.role = 'pending'))::int,
         coalesce(string_agg(coalesce(nullif(p.full_name, ''), p.email), ', ' order by p.created_at) filter (where p.role = 'admin'), '')
  from public.schools s
  left join public.profiles p on p.school_id = s.id
  group by s.id
  order by s.created_at desc;
end;
$$;

-- School admins: their school's join code (other staff can't read it).
create or replace function public.school_join_code()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select join_code from public.schools
  where id = public.my_school_id() and public.is_admin()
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
  if exists (select 1 from public.payments where school_id = v_school and student_id = p_id) then
    raise exception 'This student has fee payment records, which must be kept. Change their status to Graduated or Suspended instead of deleting them.';
  end if;
  update public.activities set scores = scores - p_id where school_id = v_school and scores ? p_id;
  delete from public.students where school_id = v_school and id = p_id;
end;
$$;

-- Save marks for one assessment. Only the marks that changed are sent and merged in,
-- so two teachers entering marks for the same assessment never overwrite each other.
-- Returns the assessment's full, up-to-date marks.
create or replace function public.save_scores(p_activity_id text, p_changes jsonb, p_removed text[])
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_school uuid := public.my_school_id();
  v_total numeric;
  v_scores jsonb;
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  select total into v_total from public.activities where school_id = v_school and id = p_activity_id;
  if v_total is null then
    raise exception 'That assessment no longer exists. It may have been deleted by someone else.';
  end if;
  if jsonb_typeof(coalesce(p_changes, '{}'::jsonb)) <> 'object' or exists (
    select 1 from jsonb_each(coalesce(p_changes, '{}'::jsonb)) as e(key, value)
    where jsonb_typeof(e.value) <> 'number' or (e.value)::numeric < 0 or (e.value)::numeric > v_total
  ) then
    raise exception 'Each mark must be a number from 0 to %.', v_total;
  end if;
  update public.activities
  set scores = (scores - coalesce(p_removed, '{}'::text[])) || coalesce(p_changes, '{}'::jsonb)
  where school_id = v_school and id = p_activity_id
  returning scores into v_scores;
  return v_scores;
end;
$$;

-- Save the school's grading rules and apply the CA/exam split to every standard term,
-- in one step: either everything is saved or nothing is. School admins only.
create or replace function public.save_school_settings(p_settings jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_school uuid := public.my_school_id();
  v_ca numeric := (p_settings ->> 'caSplit')::numeric;
  v_exam numeric := (p_settings ->> 'examSplit')::numeric;
begin
  if not public.is_admin() then raise exception 'Only school admins can change grading rules.'; end if;
  if v_ca is null or v_exam is null or v_ca < 0 or v_exam < 0 or v_ca + v_exam <> 100 then
    raise exception 'The CA and exam weights must add up to 100.';
  end if;
  update public.schools set settings = p_settings where id = v_school;
  update public.periods set ca_split = v_ca, exam_split = v_exam
  where school_id = v_school and assessment_mode = 'STANDARD';
end;
$$;

-- Erase all students and everything that belongs to them (scores, attendance, payments),
-- keeping the school's setup: profile, programmes, terms, fees and timetable. Admins only.
-- Works directly in the database, so nothing else is overwritten.
create or replace function public.clear_student_records()
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare v_school uuid := public.my_school_id();
begin
  if not public.is_admin() then raise exception 'Only school admins can clear student records.'; end if;
  delete from public.attendance where school_id = v_school;
  delete from public.payments where school_id = v_school;
  delete from public.activities where school_id = v_school;
  delete from public.students where school_id = v_school;
  delete from public.index_counters where school_id = v_school;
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
  public.programmes, public.periods, public.activity_types, public.students, public.activities,
  public.attendance, public.fees, public.payments, public.timetable, public.index_counters
to authenticated;
grant select on public.platform_admins, public.platform_events to authenticated;
revoke all on
  public.platform_admins, public.platform_events, public.schools, public.profiles, public.programmes,
  public.periods, public.activity_types, public.students, public.activities, public.attendance,
  public.fees, public.payments, public.timetable, public.index_counters
from anon;

-- Schools: created only through create_school(), never inserted or deleted directly.
-- Every column except the join code is readable; school admins get the code from
-- school_join_code(). Only the name, profile, settings and status can be changed
-- (row level security and the guard trigger decide by whom).
revoke all on public.schools from authenticated;
grant select (id, name, status, profile, settings, created_by, created_at, updated_at)
  on public.schools to authenticated;
grant update (name, profile, settings, status) on public.schools to authenticated;

-- Profiles: created by the sign-up trigger. School admins may change only a person's role;
-- joining, leaving and removal go through the functions below.
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (role) on public.profiles to authenticated;

-- Join attempts: used only inside join_school(); nobody reads or writes it directly.
alter table public.join_attempts enable row level security;
revoke all on public.join_attempts from anon, authenticated;

-- Platform audit log: readable by platform owners only.
alter table public.platform_events enable row level security;
drop policy if exists "platform owners read events" on public.platform_events;
create policy "platform owners read events" on public.platform_events
  for select using (public.is_platform_admin());

-- Functions the app calls. The checks inside each one decide who may use it.
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.create_school(text) to authenticated;
grant execute on function public.join_school(text) to authenticated;
grant execute on function public.cancel_join_request() to authenticated;
grant execute on function public.regenerate_join_code() to authenticated;
grant execute on function public.school_join_code() to authenticated;
grant execute on function public.remove_staff(uuid) to authenticated;
grant execute on function public.delete_school(uuid) to authenticated;
grant execute on function public.platform_overview() to authenticated;
grant execute on function public.next_student_index(text) to authenticated;
grant execute on function public.delete_student(text) to authenticated;
grant execute on function public.save_scores(text, jsonb, text[]) to authenticated;
grant execute on function public.save_school_settings(jsonb) to authenticated;
grant execute on function public.clear_student_records() to authenticated;
grant execute on function public.replace_workspace(jsonb) to authenticated;

-- Internal helpers: never callable from the app or by visitors.
revoke execute on function public.new_join_code(text) from public, anon, authenticated;
revoke execute on function public.log_platform_event(text, uuid, text) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Visitors who are not signed in cannot call any SkoolSync function.
revoke execute on function
  public.create_school(text), public.join_school(text), public.cancel_join_request(),
  public.regenerate_join_code(), public.school_join_code(), public.remove_staff(uuid),
  public.delete_school(uuid), public.platform_overview(), public.next_student_index(text),
  public.delete_student(text), public.save_scores(text, jsonb, text[]), public.save_school_settings(jsonb),
  public.clear_student_records(), public.replace_workspace(jsonb)
from public, anon;
