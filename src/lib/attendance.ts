import type { AttendanceRecord, AttendanceStatus, SchoolDatabase, Student } from '../types/school';

export interface AttendanceSummary {
  present: number;
  late: number;
  excused: number;
  absent: number;
  total: number;
  rate: number;
}

export function isAttendedStatus(status: AttendanceStatus): boolean {
  return status === 'Present' || status === 'Late';
}

export function calcStudentAttendanceRate(
  records: readonly AttendanceRecord[],
  studentId: string
): { rate: number | null; attended: number; total: number } {
  const mine = records.filter((r) => r.studentId === studentId);
  if (mine.length === 0) {
    return { rate: null, attended: 0, total: 0 };
  }
  const attended = mine.filter((r) => isAttendedStatus(r.status)).length;
  return {
    rate: (attended / mine.length) * 100,
    attended,
    total: mine.length,
  };
}

export function summarizeAttendanceForDate(
  records: readonly AttendanceRecord[],
  date: string,
  studentIds?: ReadonlySet<string>
): AttendanceSummary {
  const matching = records.filter(
    (r) => r.date === date && (!studentIds || studentIds.has(r.studentId))
  );
  let present = 0;
  let late = 0;
  let excused = 0;
  let absent = 0;

  for (const record of matching) {
    if (record.status === 'Present') present += 1;
    else if (record.status === 'Late') late += 1;
    else if (record.status === 'Excused') excused += 1;
    else absent += 1;
  }

  const total = matching.length;
  const rate = total > 0 ? ((present + late) / total) * 100 : 0;
  return { present, late, excused, absent, total, rate };
}

export function getLatestAttendanceDate(records: readonly AttendanceRecord[]): string {
  if (records.length === 0) {
    return new Date().toISOString().slice(0, 10);
  }
  let latest = records[0].date;
  for (const rec of records) {
    if (rec.date > latest) latest = rec.date;
  }
  return latest;
}

export function getAtRiskAttendanceStudents(
  db: SchoolDatabase
): Array<{ student: Student; rate: number; total: number }> {
  const threshold = db.settings.attendanceWarning;
  const results: Array<{ student: Student; rate: number; total: number }> = [];

  for (const student of db.students) {
    if (student.status !== 'Active') continue;
    const stats = calcStudentAttendanceRate(db.attendance, student.id);
    if (stats.rate !== null && stats.rate < threshold) {
      results.push({ student, rate: stats.rate, total: stats.total });
    }
  }

  return results.sort((a, b) => a.rate - b.rate);
}
