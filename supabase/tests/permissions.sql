-- SkoolSync permission tests.
--
-- Run in the Supabase dashboard: SQL Editor -> New query -> paste -> Run (after schema.sql).
-- It creates throwaway users and schools, checks what each role can and cannot do, and then
-- undoes everything, so nothing is saved.
--
-- The result always appears as an error message, because the script ends by raising one to
-- undo its changes:
--   "PASS: all NN permission checks passed (test data removed)"  -> everything is correct
--   "FAIL: <what went wrong>"                                    -> a permission rule is broken

do $test$
declare
  v_owner uuid := gen_random_uuid();
  v_admin1 uuid := gen_random_uuid();
  v_admin2 uuid := gen_random_uuid();
  v_teacher uuid := gen_random_uuid();
  v_outsider uuid := gen_random_uuid();
  v_school1 uuid;
  v_school2 uuid;
  v_code1 text;
  v_text text;
  v_n int;
  v_scores jsonb;
  v_passed int := 0;
  v_payload jsonb;
begin
  -- Setup (as the database owner) ------------------------------------------
  insert into auth.users (id, email) values
    (v_owner, 'owner-' || v_owner || '@skoolsync.test'),
    (v_admin1, 'admin1-' || v_admin1 || '@skoolsync.test'),
    (v_admin2, 'admin2-' || v_admin2 || '@skoolsync.test'),
    (v_teacher, 'teacher-' || v_teacher || '@skoolsync.test'),
    (v_outsider, 'outsider-' || v_outsider || '@skoolsync.test');
  insert into public.platform_admins (user_id) values (v_owner);

  v_payload := jsonb_build_object(
    'school', jsonb_build_object('name', 'Test School', 'prefix', 'TST', 'currency', 'GHS'),
    'settings', jsonb_build_object('caSplit', 40, 'examSplit', 60, 'passMark', 40, 'attendanceWarning', 80),
    'programmes', jsonb_build_array(jsonb_build_object('name', 'General Science', 'code', 'SCI', 'subjects', jsonb_build_array('Physics'))),
    'periods', jsonb_build_array(jsonb_build_object('id', 'p1', 'name', 'Term 1', 'start', '2026-09', 'end', '2026-12', 'caSplit', 40, 'examSplit', 60, 'assessmentMode', 'STANDARD')),
    'types', jsonb_build_array(jsonb_build_object('name', 'Quiz', 'weight', 30)),
    'fees', jsonb_build_array(jsonb_build_object('id', 'fee1', 'label', 'Tuition', 'amount', 100, 'programme', null)),
    'timetable', '[]'::jsonb,
    'students', jsonb_build_array(
      jsonb_build_object('id', 'stu1', 'index', 'TST-SCI-2609-001', 'name', 'Student One', 'gender', 'Female', 'programme', 'General Science', 'periodId', 'p1', 'subjects', jsonb_build_array('Physics'), 'enrolled', '2026-09-07', 'dob', '2010-01-15'),
      jsonb_build_object('id', 'stu2', 'index', 'TST-SCI-2609-002', 'name', 'Student Two', 'gender', 'Male', 'programme', 'General Science', 'periodId', 'p1', 'subjects', jsonb_build_array('Physics'), 'enrolled', '2026-09-07', 'dob', '')),
    'activities', jsonb_build_array(jsonb_build_object('id', 'act1', 'title', 'Quiz 1', 'programme', 'General Science', 'subject', 'Physics', 'type', 'Quiz', 'total', 20, 'date', '2026-09-20', 'periodId', 'p1', 'exam', false, 'scores', '{}'::jsonb)),
    'attendance', jsonb_build_array(jsonb_build_object('studentId', 'stu1', 'date', '2026-09-08', 'status', 'Present')),
    'payments', jsonb_build_array(jsonb_build_object('id', 'pay1', 'studentId', 'stu1', 'amount', 50, 'date', '2026-09-10', 'method', 'Cash', 'reference', 'R1')),
    'counters', jsonb_build_object('SCI-2609', 2)
  );

  -- 1. A new account has a profile but no school --------------------------
  select count(*) into v_n from public.profiles where id = v_admin1 and school_id is null and role is null;
  if v_n <> 1 then raise exception 'FAIL: a new account should get a profile with no school'; end if;
  v_passed := v_passed + 1;

  -- 2. Admin 1 registers a school; it waits for approval ------------------
  perform set_config('request.jwt.claim.sub', v_admin1::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_school1 := public.create_school('Alpha Senior High');
  if public.is_staff() then raise exception 'FAIL: a school under review must not be usable yet'; end if;
  v_passed := v_passed + 1;
  update public.schools set status = 'active' where id = v_school1;
  execute 'reset role';
  if (select status from public.schools where id = v_school1) <> 'pending' then
    raise exception 'FAIL: a school admin must not be able to approve their own school';
  end if;
  v_passed := v_passed + 1;

  -- 3. The platform owner approves it, and it is logged -------------------
  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.schools set status = 'active' where id = v_school1;
  execute 'reset role';
  if (select status from public.schools where id = v_school1) <> 'active' then
    raise exception 'FAIL: the platform owner should be able to approve a school';
  end if;
  if not exists (select 1 from public.platform_events where school_id = v_school1 and action like 'status:%') then
    raise exception 'FAIL: approving a school should be recorded in platform_events';
  end if;
  v_passed := v_passed + 2;

  -- 4. Admin 1 loads data; admin 2 registers a second school with the same data
  perform set_config('request.jwt.claim.sub', v_admin1::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.replace_workspace(v_payload);
  v_code1 := public.school_join_code();
  if v_code1 is null then raise exception 'FAIL: a school admin should be able to read the join code'; end if;
  v_passed := v_passed + 1;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub', v_admin2::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_school2 := public.create_school('Beta Academy');
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.schools set status = 'active' where id = v_school2;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub', v_admin2::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.replace_workspace(v_payload);

  -- 5. Schools cannot see or change each other's data ---------------------
  select count(*) into v_n from public.students;
  if v_n <> 2 then raise exception 'FAIL: admin 2 should see only their own 2 students, saw %', v_n; end if;
  v_passed := v_passed + 1;
  select count(*) into v_n from public.schools;
  if v_n <> 1 then raise exception 'FAIL: a school admin should see only their own school, saw %', v_n; end if;
  v_passed := v_passed + 1;
  update public.students set name = 'Changed by another school' where school_id = v_school1;
  begin
    insert into public.students (school_id, id, index_no, name, gender, programme, period_id)
    values (v_school1, 'intruder', 'X-1', 'Intruder', 'Male', 'General Science', 'p1');
    raise exception 'FAIL: a school must not be able to add students to another school';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 1;
  execute 'reset role';
  if exists (select 1 from public.students where school_id = v_school1 and name = 'Changed by another school') then
    raise exception 'FAIL: a school must not be able to edit another school''s students';
  end if;
  v_passed := v_passed + 1;

  -- 6. A teacher joins with the code and waits for approval ----------------
  perform set_config('request.jwt.claim.sub', v_teacher::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_text := public.join_school(lower(v_code1));
  select count(*) into v_n from public.students;
  if v_n <> 0 then raise exception 'FAIL: a pending teacher must not see any students'; end if;
  v_passed := v_passed + 1;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub', v_admin1::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.profiles set role = 'teacher' where id = v_teacher;
  begin
    update public.profiles set email = 'someone-else@example.com' where id = v_teacher;
    raise exception 'FAIL: a school admin must only be able to change a person''s role, not their email';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 1;
  execute 'reset role';

  -- 7. What an approved teacher can and cannot do -------------------------
  perform set_config('request.jwt.claim.sub', v_teacher::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.students;
  if v_n <> 2 then raise exception 'FAIL: an approved teacher should see their school''s 2 students, saw %', v_n; end if;
  v_passed := v_passed + 1;
  if public.school_join_code() is not null then
    raise exception 'FAIL: a teacher must not be able to read the join code';
  end if;
  begin
    perform join_code from public.schools;
    raise exception 'FAIL: the join_code column must not be readable directly';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 2;
  delete from public.fees;
  delete from public.students;
  update public.profiles set role = 'admin' where id = v_teacher;
  v_scores := public.save_scores('act1', '{"stu1": 15}'::jsonb, '{}'::text[]);
  begin
    perform public.save_scores('act1', '{"stu2": 25}'::jsonb, '{}'::text[]);
    raise exception 'FAIL: a mark above the assessment total must be refused';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 1;
  begin
    insert into public.attendance (student_id, date, status) values ('stu2', '24/11/2026', 'Present');
    raise exception 'FAIL: a date not in YYYY-MM-DD format must be refused';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 1;
  begin
    perform public.clear_student_records();
    raise exception 'FAIL: a teacher must not be able to clear student records';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 1;
  begin
    perform public.save_school_settings('{"caSplit": 10, "examSplit": 90}'::jsonb);
    raise exception 'FAIL: a teacher must not be able to change grading rules';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 1;
  execute 'reset role';
  if (select count(*) from public.fees where school_id = v_school1) <> 1
     or (select count(*) from public.students where school_id = v_school1) <> 2 then
    raise exception 'FAIL: a teacher must not be able to delete fees or students';
  end if;
  if (select role from public.profiles where id = v_teacher) <> 'teacher' then
    raise exception 'FAIL: a teacher must not be able to promote themselves';
  end if;
  v_passed := v_passed + 2;

  -- 8. Two people saving marks for the same assessment keep both ----------
  perform set_config('request.jwt.claim.sub', v_admin1::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_scores := public.save_scores('act1', '{"stu2": 12}'::jsonb, '{}'::text[]);
  if v_scores <> '{"stu1": 15, "stu2": 12}'::jsonb then
    raise exception 'FAIL: saving marks must keep marks entered by someone else, got %', v_scores;
  end if;
  v_scores := public.save_scores('act1', '{}'::jsonb, array['stu2']);
  if v_scores <> '{"stu1": 15}'::jsonb then
    raise exception 'FAIL: clearing one mark must remove only that mark, got %', v_scores;
  end if;
  v_passed := v_passed + 2;

  -- 9. Students with payment history cannot be deleted --------------------
  begin
    perform public.delete_student('stu1');
    raise exception 'FAIL: a student with fee payments must not be deletable';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  perform public.delete_student('stu2');
  select count(*) into v_n from public.students;
  if v_n <> 1 then raise exception 'FAIL: a student without payments should be deletable'; end if;
  v_passed := v_passed + 2;

  -- 10. Clearing student records keeps the school's setup -----------------
  perform public.clear_student_records();
  if (select count(*) from public.students) <> 0 or (select count(*) from public.payments) <> 0 then
    raise exception 'FAIL: clearing student records should remove students and payments';
  end if;
  if (select count(*) from public.fees) <> 1 or (select count(*) from public.programmes) <> 1 then
    raise exception 'FAIL: clearing student records must keep fees and programmes';
  end if;
  v_passed := v_passed + 2;

  -- 10b. Grading rules are saved in one all-or-nothing step -------------------
  begin
    perform public.save_school_settings('{"caSplit": 50, "examSplit": 60}'::jsonb);
    raise exception 'FAIL: CA and exam weights that do not add up to 100 must be refused';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  perform public.save_school_settings('{"caSplit": 30, "examSplit": 70, "passMark": 40, "attendanceWarning": 80}'::jsonb);
  if (select (settings ->> 'caSplit')::numeric from public.schools where id = v_school1) <> 30
     or (select ca_split from public.periods where id = 'p1') <> 30
     or (select exam_split from public.periods where id = 'p1') <> 70 then
    raise exception 'FAIL: saving grading rules should update the school and its standard terms together';
  end if;
  v_passed := v_passed + 2;

  -- 11. A school always keeps an admin -------------------------------------
  begin
    perform public.remove_staff(v_admin1);
    raise exception 'FAIL: an admin must not be able to remove themselves';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 1;
  begin
    perform public.platform_overview();
    raise exception 'FAIL: a school admin must not see the platform overview';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 1;
  execute 'reset role';

  -- 12. Outsiders: wrong codes are refused ---------------------------------
  perform set_config('request.jwt.claim.sub', v_outsider::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_outsider, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  if public.join_school('ZZZ-0000') is not null then
    raise exception 'FAIL: an unknown join code must not join any school';
  end if;
  if (select school_id from public.profiles where id = v_outsider) is not null then
    raise exception 'FAIL: a wrong join code must leave the account without a school';
  end if;
  select count(*) into v_n from public.schools;
  if v_n <> 0 then raise exception 'FAIL: someone outside every school must not see any school'; end if;
  -- After 10 wrong codes in an hour, further attempts are refused, even with a correct code.
  for i in 2..10 loop
    perform public.join_school('ZZZ-' || lpad(i::text, 4, '0'));
  end loop;
  begin
    perform public.join_school(v_code1);
    raise exception 'FAIL: guessing join codes must be limited to 10 wrong attempts an hour';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  begin
    perform 1 from public.join_attempts;
    raise exception 'FAIL: the join attempts record must not be readable directly';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 5;
  execute 'reset role';

  -- 13. Platform owner: overview, then suspend and delete a school ---------
  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.platform_overview() o where o.id in (v_school1, v_school2) and o.staff_count >= 1;
  if v_n <> 2 then raise exception 'FAIL: the platform overview should list both test schools with their staff'; end if;
  v_passed := v_passed + 1;
  begin
    perform public.delete_school(v_school2);
    raise exception 'FAIL: an active school must not be deletable';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  update public.schools set status = 'suspended' where id = v_school2;
  perform public.delete_school(v_school2);
  execute 'reset role';
  if exists (select 1 from public.schools where id = v_school2)
     or exists (select 1 from public.students where school_id = v_school2)
     or exists (select 1 from public.payments where school_id = v_school2) then
    raise exception 'FAIL: deleting a school should remove it and all of its data';
  end if;
  if (select school_id from public.profiles where id = v_admin2) is not null then
    raise exception 'FAIL: staff of a deleted school should be left with no school';
  end if;
  if not exists (select 1 from public.platform_events where school_id = v_school2 and action = 'deleted school') then
    raise exception 'FAIL: deleting a school should be recorded in platform_events';
  end if;
  v_passed := v_passed + 4;

  -- 14. Visitors who are not signed in see nothing -------------------------
  execute 'set local role anon';
  begin
    perform count(*) from public.students;
    raise exception 'FAIL: signed-out visitors must not be able to read students';
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  v_passed := v_passed + 1;
  execute 'reset role';

  -- Undo everything by ending with an error that reports the result.
  raise exception 'PASS: all % permission checks passed (test data removed)', v_passed;
end;
$test$;
