import { useMemo, useState } from 'react';
import { Printer, Search } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { calcStudentOverall, calcStudentSubject, gradeScore, subjectsOfStudent } from '../../lib/grading';
import { calcStudentAttendanceRate } from '../../lib/attendance';
import { formatMinutes12h } from '../../lib/finance';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

export function ReportsPage() {
  const { db } = useSchool();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(db.students[0]?.id ?? '');
  const [docType, setDocType] = useState<'report' | 'registration'>('report');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.students.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.index.toLowerCase().includes(q) ||
        s.programme.toLowerCase().includes(q)
    );
  }, [db.students, query]);

  const student =
    db.students.find((s) => s.id === selectedId) ?? filtered[0] ?? db.students[0] ?? null;

  const period = student
    ? db.periods.find((p) => p.id === student.periodId)
    : undefined;

  const subjectRows = student
    ? subjectsOfStudent(db, student).map((sub) => calcStudentSubject(db, student, sub))
    : [];

  const overall = student ? calcStudentOverall(db, student) : null;
  const att = student ? calcStudentAttendanceRate(db.attendance, student.id) : null;
  const schedule = student
    ? db.timetable
        .filter((t) => t.programme === student.programme || t.programme === 'All')
        .sort((a, b) => a.day - b.day || a.startMinutes - b.startMinutes)
    : [];

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Reports & Registration Slips
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Preview official terminal reports and print-ready course registration slips.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Document type"
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
          >
            <button
              type="button"
              onClick={() => setDocType('report')}
              aria-pressed={docType === 'report'}
              className={`min-h-8 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
                docType === 'report'
                  ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Report Card
            </button>
            <button
              type="button"
              onClick={() => setDocType('registration')}
              aria-pressed={docType === 'registration'}
              className={`min-h-8 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
                docType === 'registration'
                  ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Registration Slip
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Print document</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Student selector */}
        <aside className="no-print rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <label htmlFor="reports-search" className="sr-only">
              Find student for report
            </label>
            <input
              id="reports-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find student..."
              className="min-h-10 w-full rounded-lg border border-zinc-300 bg-white py-2 pr-3 pl-9 text-sm text-zinc-950 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <ul className="mt-3 max-h-[520px] divide-y divide-zinc-200 overflow-y-auto dark:divide-zinc-800">
            {filtered.map((item) => {
              const active = student?.id === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-100'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{item.name}</p>
                      <p className="truncate font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        {item.index} · {item.programme}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Printable document preview */}
        <section className="print-sheet rounded-xl border border-zinc-200 bg-white p-3 sm:p-8 lg:p-6 xl:p-8 lg:col-span-8 dark:border-zinc-800 dark:bg-zinc-900">
          {!student ? (
            <p className="text-sm text-zinc-500">Select a student to preview their document.</p>
          ) : (
            <div className="space-y-6">
              <div className="border-b border-zinc-300 pb-5 dark:border-zinc-700">
                <p className="font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                  {db.school.name}
                </p>
                <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                  {db.school.motto} · {db.school.contact} · {db.school.phone}
                </p>
                <p className="mt-3 font-display text-sm font-semibold text-blue-800 dark:text-blue-400">
                  {docType === 'report'
                    ? 'Official Terminal Academic Report'
                    : 'Course Registration & Timetable Slip'}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Student Name</dt>
                  <dd className="mt-0.5 font-medium text-zinc-950 dark:text-zinc-100">
                    {student.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Index Number</dt>
                  <dd className="mt-0.5 font-mono text-zinc-950 tabular-nums dark:text-zinc-100">
                    {student.index}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Programme</dt>
                  <dd className="mt-0.5 text-zinc-950 dark:text-zinc-100">
                    {student.programme} (Year {student.year})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Academic Period</dt>
                  <dd className="mt-0.5 text-zinc-950 dark:text-zinc-100">
                    {period?.name ?? 'Current Term'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Attendance</dt>
                  <dd className="mt-0.5 font-mono text-zinc-950 tabular-nums dark:text-zinc-100">
                    {att?.rate !== null && att ? `${att.rate.toFixed(0)}% (${att.attended}/${att.total})` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Overall Average</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-zinc-950 tabular-nums dark:text-zinc-100">
                    {overall !== null
                      ? `${overall.toFixed(2)}% (${gradeScore(overall).code})`
                      : 'Incomplete'}
                  </dd>
                </div>
              </dl>

              {docType === 'report' ? (
                <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                      <tr>
                        <th className="px-1 py-2.5 sm:px-3.5 font-medium">Subject</th>
                        <th className="px-1 py-2.5 sm:px-3.5 text-right font-medium">
                          CA<span className="hidden sm:inline"> ({period?.caSplit ?? db.settings.caSplit}%)</span>
                        </th>
                        <th className="px-1 py-2.5 sm:px-3.5 text-right font-medium">
                          Exam<span className="hidden sm:inline"> ({period?.examSplit ?? db.settings.examSplit}%)</span>
                        </th>
                        <th className="px-1 py-2.5 sm:px-3.5 text-right font-medium">Final</th>
                        <th className="px-1 py-2.5 sm:px-3.5 text-right font-medium">Grade</th>
                        <th className="hidden px-1 py-2.5 sm:px-3.5 font-medium xl:table-cell print:table-cell">Remark</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {subjectRows.map((row) => (
                        <tr key={row.subject}>
                          <td className="px-1 py-2.5 sm:px-3.5 font-medium text-zinc-950 dark:text-zinc-100">
                            {row.subject}
                          </td>
                          <td className="px-1 py-2.5 sm:px-3.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                            {row.ca !== null ? `${row.ca.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-1 py-2.5 sm:px-3.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                            {row.examPct !== null ? `${row.examPct.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-1 py-2.5 sm:px-3.5 text-right font-mono font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                            {row.final !== null ? `${row.final.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-1 py-2.5 sm:px-3.5 text-right font-mono font-medium text-zinc-900 dark:text-zinc-100">
                            {row.grade ? row.grade.code : '—'}
                          </td>
                          <td className="hidden xl:table-cell print:table-cell px-1 py-2.5 sm:px-3.5 text-zinc-700 dark:text-zinc-300">
                            {row.grade ? row.grade.remark : 'Pending exam'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="space-y-4">
                  <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    Registered Subjects & Weekly Schedule
                  </h3>
                  <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                        <tr>
                          <th className="px-3.5 py-2.5 font-medium">Day</th>
                          <th className="px-3.5 py-2.5 font-medium">Time</th>
                          <th className="px-3.5 py-2.5 font-medium">Subject</th>
                          <th className="px-3.5 py-2.5 font-medium">Teacher & Room</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                        {schedule.map((slot) => (
                          <tr key={slot.id}>
                            <td className="px-3.5 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                              {WEEKDAYS[slot.day]}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                              {formatMinutes12h(slot.startMinutes)} – {formatMinutes12h(slot.endMinutes)}
                            </td>
                            <td className="px-3.5 py-2.5 text-zinc-900 dark:text-zinc-100">
                              {slot.subject}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                              {slot.teacher} · {slot.room}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-end justify-between gap-6 border-t border-zinc-200 pt-6 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                <div>
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">
                    {db.school.principal}
                  </p>
                  <p>{db.school.title}</p>
                </div>
                <p className="font-mono">
                  Issued {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
