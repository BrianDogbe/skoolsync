import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcStudentOverall,
  calcStudentSubject,
  clampScore,
  generateStudentIndex,
  gradeScore,
  rankStudents,
  subjectKey,
} from './grading';
import { calcStudentAttendanceRate, getAtRiskAttendanceStudents } from './attendance';
import { calcStudentFeeAccount, formatMinutes12h, summarizeSchoolFinances } from './finance';
import { buildSeedDatabase } from './seed';
import { isValidSchoolDatabase, serializeStudentsCsv } from './storage';

test('gradeScore maps all WASSCE grade boundaries accurately', () => {
  assert.equal(gradeScore(82).code, 'A1');
  assert.equal(gradeScore(75).code, 'A1');
  assert.equal(gradeScore(70).code, 'B2');
  assert.equal(gradeScore(65).code, 'B3');
  assert.equal(gradeScore(60).code, 'C4');
  assert.equal(gradeScore(55).code, 'C5');
  assert.equal(gradeScore(50).code, 'C6');
  assert.equal(gradeScore(45).code, 'D7');
  assert.equal(gradeScore(40).code, 'E8');
  assert.equal(gradeScore(39.9).code, 'F9');
});

test('subjectKey normalizes common Ghanaian SHS subject variants', () => {
  assert.equal(subjectKey('Core Math'), 'core mathematics');
  assert.equal(subjectKey('Core Mathematics'), 'core mathematics');
  assert.equal(subjectKey('English Language'), 'english');
  assert.equal(subjectKey('Financial Accounting'), 'accounting');
  assert.equal(subjectKey('Elective Maths'), 'additional mathematics');
});

test('calcStudentSubject computes weighted 40/60 CA + Exam score and handles missing exams', () => {
  const db = buildSeedDatabase();
  const ama = db.students[0];
  const res = calcStudentSubject(db, ama, 'Physics');
  assert.ok(res.ca !== null && res.ca >= 0 && res.ca <= 100);
  assert.ok(res.examPct !== null && res.examPct >= 0 && res.examPct <= 100);
  assert.ok(res.final !== null);
  const expected = res.ca! * 0.4 + res.examPct! * 0.6;
  assert.ok(Math.abs(res.final! - expected) < 0.001);
  assert.equal(res.grade?.code, gradeScore(res.final!).code);

  // Student stu-07 was absent for exams in seed data -> final must be null
  const absentStudent = db.students.find((s) => s.id === 'stu-07')!;
  const absentRes = calcStudentSubject(db, absentStudent, 'Physics');
  assert.equal(absentRes.examPct, null);
  assert.equal(absentRes.final, null);
  assert.equal(absentRes.grade, null);
});

test('rankStudents orders descending by overall or subject score', () => {
  const db = buildSeedDatabase();
  const overallRanks = rankStudents(db, { periodId: db.periods[0].id });
  assert.equal(overallRanks.length, 22); // 24 minus 2 exam-absent students
  for (let i = 1; i < overallRanks.length; i++) {
    assert.ok(overallRanks[i - 1].score >= overallRanks[i].score);
    assert.equal(overallRanks[i].rank, i + 1);
  }
  const topOverall = calcStudentOverall(db, overallRanks[0].student);
  assert.ok(topOverall !== null && Math.abs(topOverall - overallRanks[0].score) < 0.001);
});

test('attendance, finance, index generation, and CSV serialization helpers behave deterministically', () => {
  const db = buildSeedDatabase();
  assert.equal(isValidSchoolDatabase(db), true);
  assert.equal(isValidSchoolDatabase({}), false);

  const att = calcStudentAttendanceRate(db.attendance, db.students[0].id);
  assert.equal(att.total, 10);
  assert.ok(att.rate !== null && att.rate >= 0 && att.rate <= 100);

  const atRisk = getAtRiskAttendanceStudents(db);
  assert.ok(atRisk.every((entry) => entry.rate < db.settings.attendanceWarning));

  const financeSummary = summarizeSchoolFinances(db);
  assert.equal(financeSummary.accounts.length, 24);
  const firstAccount = calcStudentFeeAccount(db, db.students[0]);
  assert.equal(firstAccount.totalBilled, 1950); // 1200 + 250 + 180 + 320 (Science Lab)

  const gen = generateStudentIndex(db, 'General Science', '2026-09-18');
  assert.equal(gen.index, 'ACA-SCI-2609-013');
  assert.equal(clampScore(120, 100), 100);
  assert.equal(clampScore(-4, 50), 0);
  assert.equal(formatMinutes12h(480), '8:00 AM');
  assert.equal(formatMinutes12h(810), '1:30 PM');

  const csv = serializeStudentsCsv(db.students.slice(0, 2));
  assert.equal(csv.split('\n').length, 3);
  assert.ok(csv.includes('Ama Mensah'));
});

test('calcStudentSubject uses the most recent exam when a subject has more than one', () => {
  const db = buildSeedDatabase();
  const ama = db.students[0];
  const firstExam = db.activities.find(
    (act) => act.exam && act.subject === 'Physics' && act.programme === ama.programme
  )!;
  // A newer resit exam is stored at the front of the list, as the app does.
  db.activities.unshift({
    ...firstExam,
    id: 'act-resit',
    title: 'Physics Resit',
    date: '2026-11-30',
    total: 100,
    scores: { [ama.id]: 90 },
  });
  const res = calcStudentSubject(db, ama, 'Physics');
  assert.equal(res.examPct, 90);
});
