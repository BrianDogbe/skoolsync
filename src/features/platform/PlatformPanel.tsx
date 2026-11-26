import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { SchoolStatus } from '../../context/AuthContext';
import { ConfirmDialog } from '../../components/layout/ConfirmDialog';
import { supabase } from '../../lib/supabase';

interface SchoolRow {
  id: string;
  name: string;
  status: SchoolStatus;
  joinCode: string;
  createdAt: string;
  staff: number;
  pending: number;
  admins: string;
}

const STATUS_STYLES: Record<SchoolStatus, string> = {
  pending: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
  active: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200',
  suspended: 'bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-200',
};

const STATUS_LABELS: Record<SchoolStatus, string> = {
  pending: 'Awaiting approval',
  active: 'Active',
  suspended: 'Suspended',
};

/** For SkoolSync platform owners: approve, suspend and reactivate schools. */
export function PlatformPanel() {
  const [schools, setSchools] = useState<SchoolRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmSuspend, setConfirmSuspend] = useState<SchoolRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SchoolRow | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    // One database function returns every school with its staff numbers, so no one's
    // personal details are sent to the browser and the counts are always complete.
    const { data, error: loadError } = await supabase.rpc('platform_overview');
    if (loadError) {
      setError(loadError.message);
      return;
    }
    setSchools(
      ((data ?? []) as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        name: String(r.name),
        status: r.status as SchoolStatus,
        joinCode: String(r.join_code ?? ''),
        createdAt: String(r.created_at).slice(0, 10),
        staff: Number(r.staff_count ?? 0),
        pending: Number(r.pending_count ?? 0),
        admins: String(r.admin_names ?? ''),
      }))
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (school: SchoolRow, status: SchoolStatus) => {
    if (!supabase) return;
    setBusyId(school.id);
    const { data, error: updateError } = await supabase
      .from('schools')
      .update({ status })
      .eq('id', school.id)
      .select('id');
    setBusyId(null);
    if (updateError) setError(updateError.message);
    else if (!data || data.length === 0) setError(`${school.name} was not changed. The list has been reloaded.`);
    await load();
  };

  const deleteSchool = async (school: SchoolRow) => {
    if (!supabase) return;
    setBusyId(school.id);
    const { error: deleteError } = await supabase.rpc('delete_school', { p_id: school.id });
    setBusyId(null);
    if (deleteError) setError(deleteError.message);
    await load();
  };

  const pending = schools?.filter((s) => s.status === 'pending').length ?? 0;

  return (
    <section aria-labelledby="platform-heading" className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="platform-heading" className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
            SkoolSync Schools
          </h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            You run this SkoolSync platform. Approve new schools before their staff can use them.
          </p>
          {pending > 0 ? (
            <p className="mt-2 text-sm font-medium text-amber-700 dark:text-amber-400">
              {pending} {pending === 1 ? 'school is' : 'schools are'} waiting for approval.
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Reload schools"
          title="Reload schools"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
          {error}
        </p>
      ) : null}

      {schools === null ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading schools…</p>
      ) : schools.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">No schools have registered yet.</p>
      ) : (
        <ul className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {schools.map((school) => (
            <li key={school.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-zinc-950 dark:text-zinc-100">
                  {school.name}
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[school.status]}`}>
                    {STATUS_LABELS[school.status]}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Registered {school.createdAt} · {school.staff} staff
                  {school.pending > 0 ? ` (+${school.pending} waiting)` : ''} · Admin: {school.admins || '—'} ·{' '}
                  <span className="whitespace-nowrap font-mono">{school.joinCode}</span>
                </p>
              </div>
              <div className="flex gap-2">
                {school.status === 'suspended' ? (
                  <button
                    type="button"
                    disabled={busyId === school.id}
                    onClick={() => setConfirmDelete(school)}
                    className="min-h-9 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/50"
                  >
                    Delete school
                  </button>
                ) : null}
                {school.status !== 'active' ? (
                  <button
                    type="button"
                    disabled={busyId === school.id}
                    onClick={() => void setStatus(school, 'active')}
                    className="min-h-9 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
                  >
                    {school.status === 'pending' ? 'Approve' : 'Reactivate'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === school.id}
                    onClick={() => setConfirmSuspend(school)}
                    className="min-h-9 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Suspend
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Permanently delete ${confirmDelete?.name ?? 'this school'}?`}
        message={
          confirmDelete
            ? `All of ${confirmDelete.name}'s students, scores, attendance, payments, fees, timetable and settings will be erased for good. This cannot be undone. Its ${confirmDelete.staff} staff keep their accounts but will no longer belong to any school.`
            : ''
        }
        confirmLabel="Delete school permanently"
        requireTypedText={confirmDelete?.name}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) void deleteSchool(confirmDelete);
          setConfirmDelete(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmSuspend)}
        title="Suspend this school?"
        message={
          confirmSuspend
            ? `All ${confirmSuspend.staff} staff at ${confirmSuspend.name} will immediately lose access. Their data is kept: you can reactivate the school at any time, or delete it permanently.`
            : ''
        }
        confirmLabel="Suspend school"
        onCancel={() => setConfirmSuspend(null)}
        onConfirm={() => {
          if (confirmSuspend) void setStatus(confirmSuspend, 'suspended');
          setConfirmSuspend(null);
        }}
      />
    </section>
  );
}
