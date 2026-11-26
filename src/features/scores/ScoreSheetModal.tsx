import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../../components/layout/Modal';
import { useSchool } from '../../context/SchoolContext';
import { clampScore, gradeScore } from '../../lib/grading';
import type { Activity } from '../../types/school';

interface ScoreSheetModalProps {
  activity: Activity | null;
  onClose: () => void;
}

export function ScoreSheetModal({ activity, onClose }: ScoreSheetModalProps) {
  const { db, saveActivityScores } = useSchool();
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const eligibleStudents = useMemo(() => {
    if (!activity) return [];
    return db.students
      .filter(
        (student) =>
          student.programme === activity.programme &&
          student.periodId === activity.periodId
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [db.students, activity]);

  useEffect(() => {
    if (!activity) return;
    const initial: Record<string, string> = {};
    for (const student of eligibleStudents) {
      const val = activity.scores[student.id];
      initial[student.id] = typeof val === 'number' ? String(val) : '';
    }
    setDrafts(initial);
  }, [activity, eligibleStudents]);

  if (!activity) return null;

  const handleSave = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Start from the saved marks, so students not listed on this sheet (e.g. someone who has
    // since moved programme) keep theirs. Then apply what was entered for the listed students:
    // a number sets the mark, a blank box clears it.
    const current = db.activities.find((act) => act.id === activity.id)?.scores ?? activity.scores;
    const nextScores: Record<string, number> = { ...current };
    for (const student of eligibleStudents) {
      delete nextScores[student.id];
      const raw = drafts[student.id]?.trim();
      if (!raw) continue;
      const num = Number(raw);
      if (Number.isFinite(num)) {
        nextScores[student.id] = clampScore(num, activity.total);
      }
    }
    saveActivityScores(activity.id, nextScores);
    onClose();
  };

  return (
    <Modal
      open={Boolean(activity)}
      onClose={onClose}
      title={`Score Sheet · ${activity.title}`}
      description={`${activity.subject} · ${activity.programme} · Out of ${activity.total} marks`}
      size="xl"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Student</th>
                <th className="px-4 py-2.5 font-medium">Index</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  Score (0–{activity.total})
                </th>
                <th className="px-4 py-2.5 text-right font-medium">Percentage</th>
                <th className="px-4 py-2.5 text-right font-medium">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {eligibleStudents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-zinc-600 dark:text-zinc-400">
                    No students are enrolled in {activity.programme} for this academic period yet.
                  </td>
                </tr>
              ) : null}
              {eligibleStudents.map((student) => {
                const rawStr = drafts[student.id] ?? '';
                const parsed = rawStr.trim() === '' ? null : Number(rawStr);
                const validNum =
                  parsed !== null && Number.isFinite(parsed)
                    ? clampScore(parsed, activity.total)
                    : null;
                const pct = validNum !== null ? (validNum / activity.total) * 100 : null;
                const grade = pct !== null ? gradeScore(pct) : null;

                return (
                  <tr key={student.id}>
                    <td className="px-4 py-2.5 font-medium text-zinc-950 dark:text-zinc-100">
                      {student.name}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-zinc-600 tabular-nums dark:text-zinc-400">
                      {student.index}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <label htmlFor={`score-${student.id}`} className="sr-only">
                        Score for {student.name}
                      </label>
                      <input
                        id={`score-${student.id}`}
                        type="number"
                        min={0}
                        max={activity.total}
                        step="0.5"
                        value={rawStr}
                        onChange={(e) =>
                          setDrafts((prev) => ({ ...prev, [student.id]: e.target.value }))
                        }
                        placeholder="—"
                        className="w-24 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-right font-mono text-sm tabular-nums text-zinc-950 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      />
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {pct !== null ? `${pct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {grade ? `${grade.code} · ${grade.remark}` : 'Absent'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-10 rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Save scores
          </button>
        </div>
      </form>
    </Modal>
  );
}
