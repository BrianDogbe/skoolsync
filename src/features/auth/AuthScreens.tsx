import { useRef, useState, type ReactNode } from 'react';
import { BarChart3, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { buildBlankDatabase, buildSeedDatabase } from '../../lib/seed';
import { isValidSchoolDatabase } from '../../lib/storage';
import type { SchoolDatabase } from '../../types/school';

const inputClass =
  'mt-1 w-full min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400';
const primaryButton =
  'inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500';
const secondaryButton =
  'inline-flex min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800';

/** Centered card used by every screen shown before the workspace opens. */
function Card({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-10 dark:bg-zinc-950">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <BarChart3 className="h-6 w-6 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <span className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            SkoolSync
          </span>
        </div>
        <main className="rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <h1 className="font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            {title}
          </h1>
          {subtitle ? <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">{subtitle}</p> : null}
          {children ? <div className="mt-6">{children}</div> : null}
        </main>
      </div>
    </div>
  );
}

function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
    >
      {message}
    </p>
  );
}

export function LoadingScreen({ message = 'Loading SkoolSync…' }: { message?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-zinc-950">
      <p role="status" className="flex items-center gap-2.5 text-sm text-zinc-600 dark:text-zinc-400">
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        {message}
      </p>
    </div>
  );
}

export function ErrorScreen({
  message,
  onRetry,
  title = "Couldn't load school data",
}: {
  message: string;
  onRetry: () => void;
  title?: string;
}) {
  const { signOut } = useAuth();
  return (
    <Card title={title} subtitle={message}>
      <div className="flex gap-3">
        <button type="button" onClick={onRetry} className={primaryButton}>
          Try again
        </button>
        <button type="button" onClick={() => void signOut()} className={secondaryButton}>
          Sign out
        </button>
      </div>
    </Card>
  );
}

export function SignInScreen() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (mode === 'signup' && !fullName.trim()) {
      setError('Enter your full name.');
      return;
    }
    if (password.length < (mode === 'signup' ? 8 : 1)) {
      setError(mode === 'signup' ? 'Use a password of at least 8 characters.' : 'Enter your password.');
      return;
    }
    setBusy(true);
    if (mode === 'signin') {
      const message = await signIn(cleanEmail, password);
      if (message) setError(message);
    } else {
      const result = await signUp(cleanEmail, password, fullName.trim());
      if (result.error) {
        setError(result.error);
      } else if (result.needsConfirmation) {
        // Only happens if "Confirm email" is still switched on in Supabase.
        setNotice('Account created. Sign in to continue.');
        setMode('signin');
        setPassword('');
      }
      // Otherwise the new account is signed in straight away and the app moves on.
    }
    setBusy(false);
  };

  return (
    <Card
      title={mode === 'signin' ? 'Sign in' : 'Create a staff account'}
      subtitle={
        mode === 'signin'
          ? 'Use your school staff account.'
          : 'An admin will approve your account before you can see school data.'
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorNote message={error} />
        {notice ? (
          <p
            role="status"
            className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100"
          >
            {notice}
          </p>
        ) : null}

        {mode === 'signup' ? (
          <div>
            <label htmlFor="auth-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Full name
            </label>
            <input
              id="auth-name"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputClass}
            />
          </div>
        ) : null}

        <div>
          <label htmlFor="auth-email" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
          {mode === 'signup' ? (
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">At least 8 characters.</p>
          ) : null}
        </div>

        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
          {mode === 'signin' ? 'Sign in' : 'Create account'}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-zinc-600 dark:text-zinc-400">
        {mode === 'signin' ? 'New staff member? ' : 'Already have an account? '}
        <button
          type="button"
          onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
          className="inline-flex min-h-11 items-center px-1 font-medium text-blue-700 underline-offset-2 hover:underline dark:text-blue-400"
        >
          {mode === 'signin' ? 'Create an account' : 'Sign in'}
        </button>
      </p>
    </Card>
  );
}

export function PendingScreen() {
  const { profile, signOut, reloadProfile, cancelJoinRequest } = useAuth();
  const [checking, setChecking] = useState(false);
  const schoolName = profile?.school?.name ?? 'the school';
  return (
    <Card
      title="Waiting for approval"
      subtitle={`You've asked to join ${schoolName}. An admin at ${schoolName} needs to approve your account before you can see school data.`}
    >
      <div className="flex gap-3">
        <button
          type="button"
          disabled={checking}
          onClick={async () => {
            setChecking(true);
            await reloadProfile();
            setChecking(false);
          }}
          className={primaryButton}
        >
          {checking ? 'Checking…' : 'Check again'}
        </button>
        <button type="button" onClick={() => void signOut()} className={secondaryButton}>
          Sign out
        </button>
      </div>
      <p className="mt-5 text-sm text-zinc-600 dark:text-zinc-400">
        Wrong school?{' '}
        <button
          type="button"
          onClick={() => void cancelJoinRequest()}
          className="inline-flex min-h-11 items-center px-1 font-medium text-blue-700 underline-offset-2 hover:underline dark:text-blue-400"
        >
          Cancel this request
        </button>
      </p>
    </Card>
  );
}

/** Signed in, but not part of any school yet: create one or join one. */
export function OnboardingScreen({ platformPanel }: { platformPanel?: ReactNode }) {
  const { profile, createSchool, joinSchool, signOut } = useAuth();
  const [choice, setChoice] = useState<'join' | 'create'>('join');
  const [code, setCode] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (choice === 'join') {
      const clean = code.trim().toUpperCase();
      if (!/^[A-Z0-9]{3}-[A-Z0-9]{4,6}$/.test(clean)) {
        setError('Enter the join code exactly as your school admin gave it, e.g. ACA-7K2PQ9.');
        return;
      }
      setBusy(true);
      const message = await joinSchool(clean);
      setBusy(false);
      if (message) setError(message);
    } else {
      if (schoolName.trim().length < 3) {
        setError("Enter your school's full name.");
        return;
      }
      setBusy(true);
      const message = await createSchool(schoolName.trim());
      setBusy(false);
      if (message) setError(message);
    }
  };

  const tabClass = (active: boolean) =>
    `flex-1 min-h-10 rounded-md px-3 py-2 text-sm font-medium ${
      active
        ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-50'
        : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
    }`;

  return (
    <Card
      title={`Welcome${profile?.fullName ? `, ${profile.fullName.split(' ')[0]}` : ''}`}
      subtitle="Join your school with the code from your school admin, or register a new school."
    >
      <div role="tablist" aria-label="Join or create a school" className="mb-5 flex gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-950">
        <button type="button" role="tab" aria-selected={choice === 'join'} onClick={() => { setChoice('join'); setError(null); }} className={tabClass(choice === 'join')}>
          Join my school
        </button>
        <button type="button" role="tab" aria-selected={choice === 'create'} onClick={() => { setChoice('create'); setError(null); }} className={tabClass(choice === 'create')}>
          Register a new school
        </button>
      </div>

      <form onSubmit={submit} noValidate className="space-y-4">
        <ErrorNote message={error} />
        {choice === 'join' ? (
          <div>
            <label htmlFor="join-code" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              School join code
            </label>
            <input
              id="join-code"
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ACA-7K2PQ9"
              maxLength={10}
              className={`${inputClass} font-mono tracking-widest`}
            />
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Your school admin finds this under Settings → Staff Accounts.
            </p>
          </div>
        ) : (
          <div>
            <label htmlFor="new-school" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              School name
            </label>
            <input
              id="new-school"
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="e.g. Bright Future Senior High"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              You'll be this school's admin. New schools are reviewed before they can be used.
            </p>
          </div>
        )}
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
          {choice === 'join' ? 'Request to join' : 'Register school'}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-zinc-600 dark:text-zinc-400">
        Signed in as {profile?.email}.{' '}
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex min-h-11 items-center px-1 font-medium text-blue-700 underline-offset-2 hover:underline dark:text-blue-400"
        >
          Sign out
        </button>
      </p>
      {platformPanel ? <div className="mt-6 border-t border-zinc-200 pt-6 dark:border-zinc-800">{platformPanel}</div> : null}
    </Card>
  );
}

/** The school exists but is waiting for platform approval, or has been suspended. */
export function SchoolStatusScreen() {
  const { profile, signOut, reloadProfile } = useAuth();
  const [checking, setChecking] = useState(false);
  const school = profile?.school;
  const suspended = school?.status === 'suspended';
  return (
    <Card
      title={suspended ? 'School suspended' : 'School under review'}
      subtitle={
        suspended
          ? `${school?.name ?? 'This school'} has been suspended on SkoolSync. Contact SkoolSync support for help.`
          : `Thanks for registering ${school?.name ?? 'your school'}. SkoolSync will review it shortly; you'll be able to set it up as soon as it's approved.`
      }
    >
      <div className="flex gap-3">
        <button
          type="button"
          disabled={checking}
          onClick={async () => {
            setChecking(true);
            await reloadProfile();
            setChecking(false);
          }}
          className={primaryButton}
        >
          {checking ? 'Checking…' : 'Check again'}
        </button>
        <button type="button" onClick={() => void signOut()} className={secondaryButton}>
          Sign out
        </button>
      </div>
    </Card>
  );
}

export function MissingProfileScreen() {
  const { signOut, reloadProfile } = useAuth();
  return (
    <Card
      title="Account not found"
      subtitle="You're signed in, but SkoolSync has no staff record for this account. If the database was just set up, make sure the setup script (supabase/schema.sql) has been run, then try again."
    >
      <div className="flex gap-3">
        <button type="button" onClick={() => void reloadProfile()} className={primaryButton}>
          Try again
        </button>
        <button type="button" onClick={() => void signOut()} className={secondaryButton}>
          Sign out
        </button>
      </div>
    </Card>
  );
}

/** Shown when the shared database has no school yet. Only admins can set it up. */
export function SetupScreen({
  isAdmin,
  onSetup,
}: {
  isAdmin: boolean;
  onSetup: (db: SchoolDatabase) => Promise<void>;
}) {
  const { signOut, profile } = useAuth();
  const registeredName = profile?.school?.name ?? '';
  const [schoolName, setSchoolName] = useState(registeredName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!isAdmin) {
    return (
      <Card
        title="School not set up yet"
        subtitle="An admin needs to finish setting up SkoolSync before you can use it. Try again later."
      >
        <button type="button" onClick={() => void signOut()} className={secondaryButton}>
          Sign out
        </button>
      </Card>
    );
  }

  const run = async (db: SchoolDatabase) => {
    setBusy(true);
    setError(null);
    try {
      await onSetup(db);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
      setBusy(false);
    }
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isValidSchoolDatabase(parsed)) {
        setError('That file is not a SkoolSync backup.');
        return;
      }
      await run(parsed);
    } catch {
      setError('Could not read that file. Choose a JSON backup exported from SkoolSync.');
    }
  };

  return (
    <Card
      title="Set up your school"
      subtitle="Your school is approved. Choose how to start. You can change everything later in Settings."
    >
      <div className="space-y-5">
        <ErrorNote message={error} />

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(buildBlankDatabase(schoolName.trim() || 'My School'));
          }}
          className="space-y-3"
        >
          <div>
            <label htmlFor="setup-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              School name
            </label>
            <input
              id="setup-name"
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="e.g. Acacia Senior High"
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={busy} className={primaryButton}>
            Start with an empty school
          </button>
        </form>

        <div className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className={`${secondaryButton} w-full`}
          >
            Import a JSON backup
          </button>
          <input ref={fileRef} type="file" accept="application/json" onChange={handleImport} className="hidden" />
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const sample = buildSeedDatabase();
              if (registeredName) sample.school = { ...sample.school, name: registeredName };
              void run(sample);
            }}
            className={`${secondaryButton} w-full`}
          >
            Load sample students to explore
          </button>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Already used SkoolSync on this computer? Open the old version, go to Settings → Export JSON
            backup, then import that file here.
          </p>
        </div>
      </div>
    </Card>
  );
}
