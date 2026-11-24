import { useEffect, useMemo, useState } from 'react';
import { CheckCheck, Save } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import {
  calcStudentAttendanceRate,
  getAtRiskAttendanceStudents,
  getLatestAttendanceDate,
} from '../../lib/attendance';
import type { AttendanceRecord, AttendanceStatus } from '../../types/school';

const STATUSES: readonly AttendanceStatus[] = ['Present', 'Late', 'Excused', 'Absent'];

export function AttendancePage() {
  const { db, saveDailyAttendance } = useSchool();
  const [date, setDate] = useState<string>(() => getLatestAttendanceDate(db.attendance));
  const [programme, setProgramme] = useState<string>('All');
  const [drafts, setDrafts] = useState<Record<string, AttendanceStatus>>({});

  const visibleStudents = useMemo(
    () =>
      db.students
        .filter((s) => s.status === 'Active' && (programme === 'All' || s.programme === programme))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [db.students, programme]
  );

  useEffect(() => {
    const map: Record<string, AttendanceStatus> = {};
    for (const student of visibleStudents) {
      const existing = db.attendance.find(
        (r) => r.date === date && r.studentId === student.id
      );
      map[student.id] = existing?.status ?? 'Present';
    }
    setDrafts(map);
  }, [date, visibleStudents, db.attendance]);

  const counts = useMemo(() => {
    let present = 0;
    let late = 0;
    let excused = 0;
    let absent = 0;
    for (const s of visibleStudents) {
      const st = drafts[s.id] ?? 'Present';
      if (st === 'Present') present += 1;
      else if (st === 'Late') late += 1;
      else if (st === 'Excused') excused += 1;
      else absent += 1;
    }
    const total = visibleStudents.length;
    const rate = total > 0 ? ((present + late) / total) * 100 : 0;
    return { present, late, excused, absent, total, rate };
  }, [visibleStudents, drafts]);

  const atRisk = useMemo(() => getAtRiskAttendanceStudents(db), [db]);

  const handleMarkAllPresent = () => {
    const next: Record<string, AttendanceStatus> = {};
    visibleStudents.forEach((s) => {
      next[s.id] = 'Present';
    });
    setDrafts(next);
  };

  const handleSave = () => {
    const records: AttendanceRecord[] = visibleStudents.map((s) => ({
      studentId: s.id,
      date,
      status: drafts[s.id] ?? 'Present',
    }));
    saveDailyAttendance(date, records);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Attendance Register
          </h1>
          <p className="mt-1 font-mono text-xs text-zinc-600 tabular-nums dark:text-zinc-400">
            {date} · {counts.rate.toFixed(1)}% attending ({counts.present} Present · {counts.late} Late · {counts.excused} Excused · {counts.absent} Absent)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleMarkAllPresent}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <CheckCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Mark all present</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Save register</span>
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <label htmlFor="att-date-picker" className="sr-only">
            Register date
          </label>
          <input
            id="att-date-picker"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>

        <div>
          <label htmlFor="att-programme-filter" className="sr-only">
            Programme filter
          </label>
          <select
            id="att-programme-filter"
            value={programme}
            onChange={(e) => setProgramme(e.target.value)}
            className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="All">All programmes</option>
            {db.programmes.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white lg:col-span-8 dark:border-zinc-800 dark:bg-zinc-900">
          {/* Phones: one card per student with large status buttons */}
          <ul className="divide-y divide-zinc-200 md:hidden dark:divide-zinc-800">
            {visibleStudents.map((student) => {
              const selected = drafts[student.id] ?? 'Present';
              const overall = calcStudentAttendanceRate(db.attendance, student.id);
              return (
                <li key={student.id} className="space-y-2.5 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-950 dark:text-zinc-100">{student.name}</p>
                      <p className="truncate font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">{student.index}</p>
                    </div>
                    <p className="shrink-0 text-right font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                      Term {overall.rate !== null ? `${overall.rate.toFixed(0)}%` : '—'}
                    </p>
                  </div>
                  <div
                    role="group"
                    aria-label={`Attendance status for ${student.name}`}
                    className="grid grid-cols-4 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
                  >
                    {STATUSES.map((st) => {
                      const active = selected === st;
                      const activeStyle =
                        st === 'Present'
                          ? 'bg-emerald-700 text-white'
                          : st === 'Late'
                            ? 'bg-amber-600 text-white'
                            : st === 'Excused'
                              ? 'bg-zinc-700 text-white'
                              : 'bg-red-700 text-white';
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setDrafts((prev) => ({ ...prev, [student.id]: st }))}
                          aria-pressed={active}
                          className={`min-h-10 rounded-md px-1 text-xs font-medium transition-colors ${
                            active ? activeStyle : 'text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 text-right font-medium">Term Rate</th>
                  <th className="px-4 py-3 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {visibleStudents.map((student) => {
                  const selected = drafts[student.id] ?? 'Present';
                  const overall = calcStudentAttendanceRate(db.attendance, student.id);
                  return (
                    <tr key={student.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-zinc-950 dark:text-zinc-100">
                          {student.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {student.index} · {student.programme}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                        {overall.rate !== null ? `${overall.rate.toFixed(0)}%` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div
                          role="group"
                          aria-label={`Attendance status for ${student.name}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
                        >
                          {STATUSES.map((st) => {
                            const active = selected === st;
                            const activeStyle =
                              st === 'Present'
                                ? 'bg-emerald-700 text-white'
                                : st === 'Late'
                                  ? 'bg-amber-600 text-white'
                                  : st === 'Excused'
                                    ? 'bg-zinc-700 text-white'
                                    : 'bg-red-700 text-white';
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() =>
                                  setDrafts((prev) => ({ ...prev, [student.id]: st }))
                                }
                                aria-pressed={active}
                                className={`min-h-8 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                  active
                                    ? activeStyle
                                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                                }`}
                              >
                                {st}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="rounded-xl border border-zinc-200 bg-white p-6 lg:col-span-4 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
            Below {db.settings.attendanceWarning}% Warning
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Active students requiring guardian follow-up.
          </p>

          {atRisk.length === 0 ? (
            <p className="mt-5 text-sm text-emerald-700 dark:text-emerald-400">
              All active students meet the attendance threshold.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {atRisk.map(({ student, rate, total }) => (
                <li key={student.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-950 dark:text-zinc-100">
                      {student.name}
                    </p>
                    <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {student.programme} · {total} days logged
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-red-700 tabular-nums dark:text-red-400">
                    {rate.toFixed(0)}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
