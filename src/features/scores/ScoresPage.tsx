import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import type { Activity } from '../../types/school';
import { ConfirmDialog } from '../../components/layout/ConfirmDialog';
import { ActivityFormModal } from './ActivityFormModal';
import { ScoreSheetModal } from './ScoreSheetModal';

export function ScoresPage() {
  const { db, deleteActivity, isAdmin } = useSchool();
  const [programme, setProgramme] = useState('All');
  const [subject, setSubject] = useState('All');
  const [category, setCategory] = useState('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [activeSheet, setActiveSheet] = useState<Activity | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Activity | null>(null);

  const allSubjects = useMemo(() => {
    const set = new Set<string>();
    db.programmes.forEach((p) => {
      if (programme === 'All' || p.name === programme) {
        p.subjects.forEach((s) => set.add(s));
      }
    });
    return [...set].sort();
  }, [db.programmes, programme]);

  const filtered = useMemo(
    () =>
      db.activities.filter((act) => {
        if (programme !== 'All' && act.programme !== programme) return false;
        if (subject !== 'All' && act.subject !== subject) return false;
        if (category === 'Exam' && !act.exam) return false;
        if (category === 'CA' && act.exam) return false;
        return true;
      }),
    [db.activities, programme, subject, category]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Scores & Assessments
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {filtered.length} activities · Split {db.settings.caSplit}% CA / {db.settings.examSplit}% Exam
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-blue-800 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>New Activity</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="scores-programme" className="sr-only">
          Filter by programme
        </label>
        <select
          id="scores-programme"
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

        <label htmlFor="scores-subject" className="sr-only">
          Filter by subject
        </label>
        <select
          id="scores-subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="All">All subjects</option>
          {allSubjects.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>

        <div
          role="group"
          aria-label="Assessment mode filter"
          className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
        >
          {(['All', 'CA', 'Exam'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setCategory(mode)}
              aria-pressed={category === mode}
              className={`min-h-8 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                category === mode
                  ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                  : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {mode === 'All' ? 'All tasks' : mode === 'CA' ? 'Continuous (CA)' : 'Final Exams'}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              No assessment activities found.
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Create an activity to begin entering student scores.
            </p>
          </div>
        ) : (
          <>
          {/* Phones: one card per assessment */}
          <ul className="divide-y divide-zinc-200 md:hidden dark:divide-zinc-800">
            {filtered.map((act) => {
              const vals = Object.values(act.scores);
              const avgPct =
                vals.length > 0 && act.total > 0
                  ? (vals.reduce((a, b) => a + b, 0) / vals.length / act.total) * 100
                  : null;
              return (
                <li key={act.id} className="space-y-3 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-950 dark:text-zinc-100">{act.title}</p>
                      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {act.subject} · {act.programme}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {act.exam ? 'Final Exam' : act.type} · {act.date}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                      <p className="text-sm text-zinc-950 dark:text-zinc-100">
                        {avgPct !== null ? `${avgPct.toFixed(1)}%` : '—'}
                      </p>
                      <p>
                        {vals.length} scored · /{act.total}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveSheet(act)}
                      aria-label={`Enter scores for ${act.title} (${act.subject})`}
                      className="min-h-11 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      Enter scores
                    </button>
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => setPendingDelete(act)}
                        aria-label={`Delete activity ${act.title} (${act.subject})`}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-300 text-zinc-500 hover:bg-zinc-100 hover:text-red-700 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Activity</th>
                  <th className="px-4 py-3 font-medium">Subject & Programme</th>
                  <th className="px-4 py-3 text-right font-medium">Max</th>
                  <th className="px-4 py-3 text-right font-medium">Scored</th>
                  <th className="px-4 py-3 text-right font-medium">Class Avg</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {filtered.map((act) => {
                  const vals = Object.values(act.scores);
                  const avgPct =
                    vals.length > 0 && act.total > 0
                      ? (vals.reduce((a, b) => a + b, 0) / vals.length / act.total) * 100
                      : null;

                  return (
                    <tr
                      key={act.id}
                      className="transition-colors duration-150 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-zinc-950 dark:text-zinc-100">
                          {act.title}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {act.exam ? 'Final Exam' : act.type} · {act.date}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-zinc-900 dark:text-zinc-100">{act.subject}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {act.programme}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {act.total}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {vals.length}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-950 dark:text-zinc-100">
                        {avgPct !== null ? `${avgPct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveSheet(act)}
                            aria-label={`Enter scores for ${act.title} (${act.subject})`}
                            className="min-h-9 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                          >
                            Enter scores
                          </button>
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={() => setPendingDelete(act)}
                              aria-label={`Delete activity ${act.title} (${act.subject})`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-red-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      <ActivityFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <ScoreSheetModal activity={activeSheet} onClose={() => setActiveSheet(null)} />
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete activity?"
        message={
          pendingDelete
            ? `"${pendingDelete.title}" (${pendingDelete.subject}) and its ${Object.keys(pendingDelete.scores).length} recorded scores will be removed. Grades that use it will be recalculated.`
            : ''
        }
        confirmLabel="Delete activity"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteActivity(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
