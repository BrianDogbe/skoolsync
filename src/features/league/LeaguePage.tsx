import { useMemo, useState } from 'react';
import { useSchool } from '../../context/SchoolContext';
import { rankStudents } from '../../lib/grading';

export function LeaguePage() {
  const { db } = useSchool();
  const [periodId, setPeriodId] = useState<string>(db.periods[0]?.id ?? '');
  const [programme, setProgramme] = useState<string>('All');
  const [subject, setSubject] = useState<string>('All');

  const subjects = useMemo(() => {
    const set = new Set<string>();
    db.programmes.forEach((p) => {
      if (programme === 'All' || p.name === programme) {
        p.subjects.forEach((s) => set.add(s));
      }
    });
    return [...set].sort();
  }, [db.programmes, programme]);

  const ranked = useMemo(
    () => rankStudents(db, { periodId, programme, subject }),
    [db, periodId, programme, subject]
  );

  const podium = ranked.slice(0, 3);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Academic League Table
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Rank students by period, programme, or individual subject.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="league-period" className="sr-only">
          Period
        </label>
        <select
          id="league-period"
          value={periodId}
          onChange={(e) => setPeriodId(e.target.value)}
          className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="">All periods</option>
          {db.periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <label htmlFor="league-programme" className="sr-only">
          Programme
        </label>
        <select
          id="league-programme"
          value={programme}
          onChange={(e) => {
            setProgramme(e.target.value);
            setSubject('All');
          }}
          className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="All">All programmes</option>
          {db.programmes.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>

        <label htmlFor="league-subject" className="sr-only">
          Subject
        </label>
        <select
          id="league-subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="All">All subjects (Overall)</option>
          {subjects.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>
      </div>

      {/* Top 3 strip */}
      {podium.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {podium.map((entry) => (
            <div
              key={entry.student.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <p className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                Rank #{entry.rank}
              </p>
              <p className="mt-1.5 font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                {entry.student.name}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {entry.student.programme} · {entry.student.index}
              </p>
              <p className="mt-3 font-mono text-xl font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                {entry.score.toFixed(2)}%{' '}
                <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  {entry.grade.code}
                </span>
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {/* Full standings */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {ranked.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No completed scores available for this ranking filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-3 py-3 sm:px-4 font-medium">Rank</th>
                  <th className="px-3 py-3 sm:px-4 font-medium">Student</th>
                  <th className="hidden px-3 py-3 sm:px-4 font-medium sm:table-cell">Programme</th>
                  <th className="px-3 py-3 sm:px-4 text-right font-medium">Score</th>
                  <th className="px-3 py-3 sm:px-4 text-right font-medium">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {ranked.map((row) => (
                  <tr key={row.student.id}>
                    <td className="px-3 py-3 sm:px-4 font-mono font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
                      #{row.rank}
                    </td>
                    <td className="px-3 py-3 sm:px-4">
                      <p className="font-medium text-zinc-950 dark:text-zinc-100">
                        {row.student.name}
                      </p>
                      <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        {row.student.index}
                      </p>
                    </td>
                    <td className="hidden px-3 py-3 sm:px-4 text-zinc-700 sm:table-cell dark:text-zinc-300">
                      {row.student.programme}
                    </td>
                    <td className="px-3 py-3 sm:px-4 text-right font-mono font-medium tabular-nums text-zinc-950 dark:text-zinc-50">
                      {row.score.toFixed(2)}%
                    </td>
                    <td className="px-3 py-3 sm:px-4 text-right font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {row.grade.code}<span className="hidden sm:inline"> · {row.grade.remark}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
