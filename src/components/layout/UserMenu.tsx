import { LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSchool } from '../../context/SchoolContext';

/** Signed-in staff member, a refresh button and sign-out, shown in the header. */
export function UserMenu() {
  const { profile, signOut } = useAuth();
  const { refresh, refreshing } = useSchool();
  if (!profile) return null;

  const name = profile.fullName || profile.email;
  const role = profile.role === 'admin' ? 'Admin' : 'Teacher';

  return (
    <div className="flex items-center gap-2">
      <div className="hidden min-w-0 text-right md:block">
        <p className="max-w-[12rem] truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">{name}</p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{role}</p>
      </div>
      <button
        type="button"
        onClick={() => void refresh()}
        disabled={refreshing}
        aria-label="Load latest data"
        title="Load latest data"
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
      >
        <RefreshCw
          className={`h-4 w-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        onClick={() => void signOut()}
        aria-label="Sign out"
        title="Sign out"
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
