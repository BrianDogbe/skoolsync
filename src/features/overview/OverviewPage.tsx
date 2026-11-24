import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { calcStudentOverall, gradeScore, rankStudents } from '../../lib/grading';
import {
  getAtRiskAttendanceStudents,
  getLatestAttendanceDate,
  summarizeAttendanceForDate,
} from '../../lib/attendance';
import { formatMoney, summarizeSchoolFinances } from '../../lib/finance';

export function OverviewPage() {
  const { db, setActiveNav } = useSchool();
  const [periodId, setPeriodId] = useState<string>(db.periods[0]?.id ?? '');
  const [programme, setProgramme] = useState<string>('All');

  const scopedStudents = useMemo(
    () =>
      db.students.filter((s) => {
        if (periodId && s.periodId !== periodId) return false;
        if (programme !== 'All' && s.programme !== programme) return false;
        return true;
      }),
    [db.students, periodId, programme]
  );

  const averages = useMemo(
    () =>
      scopedStudents
        .map((s) => calcStudentOverall(db, s))
        .filter((v): v is number => v !== null),
    [db, scopedStudents]
  );

  const schoolAvg = averages.length
    ? averages.reduce((sum, val) => sum + val, 0) / averages.length
    : null;

  const belowPassCount = averages.filter((v) => v < db.settings.passMark).length;
  const activeCount = scopedStudents.filter((s) => s.status === 'Active').length;

  const latestDate = useMemo(() => getLatestAttendanceDate(db.attendance), [db.attendance]);
  const scopedIds = useMemo(() => new Set(scopedStudents.map((s) => s.id)), [scopedStudents]);
  const latestAtt = useMemo(
    () => summarizeAttendanceForDate(db.attendance, latestDate, scopedIds),
    [db.attendance, latestDate, scopedIds]
  );

  const atRiskAttendance = useMemo(() => getAtRiskAttendanceStudents(db), [db]);
  const financeSummary = useMemo(() => summarizeSchoolFinances(db), [db]);

  const programmeBreakdown = useMemo(
    () =>
      db.programmes.map((prog) => {
        const members = scopedStudents.filter((s) => s.programme === prog.name);
        const vals = members
          .map((s) => calcStudentOverall(db, s))
          .filter((v): v is number => v !== null);
        const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
        return {
          name: prog.name,
          code: prog.code,
          count: members.length,
          avg,
        };
      }),
    [db, scopedStudents]
  );

  const topFive = useMemo(
    () => rankStudents(db, { periodId, programme }).slice(0, 5),
    [db, periodId, programme]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            School Overview
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {db.school.motto} · Academic Year {db.school.year}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="overview-period-filter">
            Academic period
          </label>
          <select
            id="overview-period-filter"
            value={periodId}
            onChange={(e) => setPeriodId(e.target.value)}
            className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="">All periods</option>
            {db.periods.map((period) => (
              <option key={period.id} value={period.id}>
                {period.name}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="overview-programme-filter">
            Programme
          </label>
          <select
            id="overview-programme-filter"
            value={programme}
            onChange={(e) => setProgramme(e.target.value)}
            className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="All">All programmes</option>
            {db.programmes.map((prog) => (
              <option key={prog.name} value={prog.name}>
                {prog.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4-Column KPI strip */}
      <section aria-label="Key school metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Enrolled Students
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
            {scopedStudents.length}
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {activeCount} active in current scope
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            School Average
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
            {schoolAvg !== null ? `${schoolAvg.toFixed(1)}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {schoolAvg !== null ? `Grade ${gradeScore(schoolAvg).code} · ${averages.length} graded` : 'Awaiting exam entries'}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Latest Attendance
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
            {latestAtt.total > 0 ? `${latestAtt.rate.toFixed(1)}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {latestDate} · {latestAtt.present + latestAtt.late}/{latestAtt.total} attended
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Fee Collection
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
            {formatMoney(financeSummary.totalCollected, db.school.currency)}
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            {financeSummary.clearedCount}/{db.students.length} accounts cleared
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Programme performance + Insights */}
        <section className="space-y-6 lg:col-span-7">
          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                  Performance by Programme
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Weighted {db.settings.caSplit}% CA / {db.settings.examSplit}% Exam across enrolled subjects
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('scores')}
                className="-my-2 inline-flex min-h-11 items-center gap-1 px-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
              >
                <span>Open scorebook</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {programmeBreakdown.map((item) => {
                const width = item.avg ? Math.min(100, Math.max(4, item.avg)) : 0;
                return (
                  <div key={item.name} className="py-4">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">
                        {item.name}
                      </span>
                      <span className="font-mono text-xs text-zinc-600 tabular-nums dark:text-zinc-400">
                        {item.count} students · {item.avg !== null ? `${item.avg.toFixed(1)}%` : 'N/A'}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-blue-700 dark:bg-blue-500"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Attention & Academic Alerts
            </h2>
            <dl className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-zinc-600 dark:text-zinc-400">
                  Students below pass mark ({db.settings.passMark}%)
                </dt>
                <dd
                  className={`font-mono font-medium tabular-nums ${
                    belowPassCount > 0
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {belowPassCount} {belowPassCount === 0 ? 'On track' : 'Needs review'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-zinc-600 dark:text-zinc-400">
                  Attendance below {db.settings.attendanceWarning}% warning threshold
                </dt>
                <dd
                  className={`font-mono font-medium tabular-nums ${
                    atRiskAttendance.length > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {atRiskAttendance.length} students
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-zinc-600 dark:text-zinc-400">
                  Outstanding tuition & levies
                </dt>
                <dd className="font-mono font-medium text-zinc-900 tabular-nums dark:text-zinc-100">
                  {formatMoney(financeSummary.totalOutstanding, db.school.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-zinc-600 dark:text-zinc-400">
                  Recorded assessment activities
                </dt>
                <dd className="font-mono font-medium text-zinc-900 tabular-nums dark:text-zinc-100">
                  {db.activities.length}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Top performers */}
        <section className="rounded-xl border border-zinc-200 bg-white p-6 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                Top Ranked Students
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Overall average across completed subjects
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('league')}
              className="-my-2 inline-flex min-h-11 items-center gap-1 px-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
            >
              <span>Full league</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {topFive.length === 0 ? (
            <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">
              No completed subject scores recorded for this filter yet.
            </p>
          ) : (
            <ol className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {topFive.map((entry) => (
                <li
                  key={entry.student.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-6 font-mono text-xs font-semibold text-zinc-500 tabular-nums dark:text-zinc-400">
                      #{entry.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-950 dark:text-zinc-100">
                        {entry.student.name}
                      </p>
                      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {entry.student.programme} · {entry.student.index}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                      {entry.score.toFixed(1)}%
                    </p>
                    <p className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
                      {entry.grade.code}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
