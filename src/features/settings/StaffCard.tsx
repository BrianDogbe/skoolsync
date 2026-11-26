import { useCallback, useEffect, useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { ConfirmDialog } from '../../components/layout/ConfirmDialog';
import { cleanDbMessage, toProfile, useAuth, type StaffProfile, type StaffRole } from '../../context/AuthContext';
import { useSchool } from '../../context/SchoolContext';
import { supabase } from '../../lib/supabase';

const ROLE_LABELS: Record<StaffRole, string> = {
  admin: 'Admin',
  teacher: 'Teacher',
  pending: 'Pending approval',
};

const REMOVE = 'remove';

/** School admins: share the join code, approve new staff, set roles, remove people. */
export function StaffCard() {
  const { profile: me } = useAuth();
  const { notify } = useSchool();
  const [staff, setStaff] = useState<StaffProfile[] | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<StaffProfile | null>(null);
  const [confirmNewCode, setConfirmNewCode] = useState(false);
  const [joinCode, setJoinCode] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase || !me?.schoolId) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('school_id', me.schoolId)
      .order('created_at', { ascending: true });
    if (error) {
      notify(`Loading staff: ${error.message}`, 'error');
      return;
    }
    const people = (data ?? []).map(toProfile);
    // People waiting for approval first.
    people.sort((a, b) => Number(b.role === 'pending') - Number(a.role === 'pending'));
    setStaff(people);
  }, [notify, me?.schoolId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Only school admins can read the join code; it comes from an admin-only database function.
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.rpc('school_join_code').then(({ data, error }) => {
      if (!active) return;
      if (error) notify(`Loading join code: ${cleanDbMessage(error.message)}`, 'error');
      else setJoinCode(typeof data === 'string' ? data : null);
    });
    return () => {
      active = false;
    };
  }, [notify]);

  const name = (p: StaffProfile) => p.fullName || p.email;

  const changeRole = async (person: StaffProfile, role: StaffRole) => {
    if (!supabase) return;
    setSavingId(person.id);
    const { data, error } = await supabase.from('profiles').update({ role }).eq('id', person.id).select('id');
    setSavingId(null);
    if (error) {
      notify(cleanDbMessage(error.message), 'error');
    } else if (!data || data.length === 0) {
      // The database allowed the request but changed nothing (e.g. the person left the school
      // or your admin access changed), so don't claim success.
      notify(`${name(person)}'s role was not changed. The staff list has been reloaded.`, 'error');
    } else {
      notify(`${name(person)} is now ${ROLE_LABELS[role].toLowerCase()}.`);
    }
    await load();
  };

  const removePerson = async (person: StaffProfile) => {
    if (!supabase) return;
    setSavingId(person.id);
    const { error } = await supabase.rpc('remove_staff', { p_user: person.id });
    setSavingId(null);
    if (error) notify(cleanDbMessage(error.message), 'error');
    else notify(`${name(person)} was removed from the school.`, 'info');
    await load();
  };

  const newCode = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc('regenerate_join_code');
    if (error) {
      notify(cleanDbMessage(error.message), 'error');
      return;
    }
    setJoinCode(typeof data === 'string' ? data : null);
    notify('New join code created. The old code no longer works.');
  };

  const copyCode = async () => {
    if (!joinCode) return;
    try {
      await navigator.clipboard.writeText(joinCode);
      notify('Join code copied.');
    } catch {
      notify(`Join code: ${joinCode}`, 'info');
    }
  };

  const pendingCount = staff?.filter((p) => p.role === 'pending').length ?? 0;

  return (
    <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <div>
        <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">Staff Accounts</h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Staff create an account, then enter your school's join code. They appear here for approval.
          Teachers manage students, scores and attendance; admins can also change fees, the timetable and settings.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950">
        <div>
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">School join code</p>
          <p className="font-mono text-lg font-semibold tracking-widest text-zinc-950 dark:text-zinc-50">
            {joinCode ?? '…'}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void copyCode()}
            disabled={!joinCode}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copy
          </button>
          <button
            type="button"
            onClick={() => setConfirmNewCode(true)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            New code
          </button>
        </div>
      </div>

      {pendingCount > 0 ? (
        <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
          {pendingCount} {pendingCount === 1 ? 'person is' : 'people are'} waiting for approval.
        </p>
      ) : null}

      {staff === null ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading staff…</p>
      ) : (
        <ul className="divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {staff.map((person) => {
            const isMe = person.id === me?.id;
            return (
              <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-950 dark:text-zinc-100">
                    {name(person)}
                    {isMe ? <span className="text-zinc-500 dark:text-zinc-400"> (you)</span> : null}
                  </p>
                  <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{person.email}</p>
                </div>
                <div>
                  <label htmlFor={`role-${person.id}`} className="sr-only">
                    Role for {name(person)}
                  </label>
                  <select
                    id={`role-${person.id}`}
                    value={person.role ?? 'pending'}
                    disabled={isMe || savingId === person.id}
                    title={isMe ? "You can't change your own role" : undefined}
                    onChange={(e) => {
                      if (e.target.value === REMOVE) setConfirmRemove(person);
                      else void changeRole(person, e.target.value as StaffRole);
                    }}
                    className="min-h-9 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="pending">{ROLE_LABELS.pending}</option>
                    <option value="teacher">{ROLE_LABELS.teacher}</option>
                    <option value="admin">{ROLE_LABELS.admin}</option>
                    <option value={REMOVE}>{person.role === 'pending' ? 'Decline request' : 'Remove from school'}</option>
                  </select>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title={confirmRemove?.role === 'pending' ? 'Decline this request?' : 'Remove from school?'}
        message={
          confirmRemove
            ? `${name(confirmRemove)} will no longer have access to this school's data. Their account still exists, and they could ask to join again with the join code.`
            : ''
        }
        confirmLabel={confirmRemove?.role === 'pending' ? 'Decline request' : 'Remove from school'}
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          if (confirmRemove) void removePerson(confirmRemove);
          setConfirmRemove(null);
        }}
      />

      <ConfirmDialog
        open={confirmNewCode}
        title="Create a new join code?"
        message="The current code will stop working straight away. Staff already in the school are not affected; anyone who hasn't joined yet will need the new code."
        confirmLabel="Create new code"
        onCancel={() => setConfirmNewCode(false)}
        onConfirm={() => {
          setConfirmNewCode(false);
          void newCode();
        }}
      />
    </section>
  );
}
