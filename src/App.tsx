import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { UserMenu } from './components/layout/UserMenu';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SchoolProvider, useSchool } from './context/SchoolContext';
import { AttendancePage } from './features/attendance/AttendancePage';
import {
  ErrorScreen,
  LoadingScreen,
  MissingProfileScreen,
  OnboardingScreen,
  PendingScreen,
  SchoolStatusScreen,
  SetupScreen,
  SignInScreen,
} from './features/auth/AuthScreens';
import { PlatformPanel } from './features/platform/PlatformPanel';
import { FinancePage } from './features/finance/FinancePage';
import { LeaguePage } from './features/league/LeaguePage';
import { OverviewPage } from './features/overview/OverviewPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { ScoresPage } from './features/scores/ScoresPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { StudentsPage } from './features/students/StudentsPage';
import { TimetablePage } from './features/timetable/TimetablePage';
import { createRemoteApi, loadRemoteDatabase } from './lib/remote';
import { loadDatabase } from './lib/storage';
import { supabase } from './lib/supabase';
import type { SchoolDatabase } from './types/school';

function WorkspaceRouter() {
  const { activeNav } = useSchool();

  switch (activeNav) {
    case 'students':
      return <StudentsPage />;
    case 'scores':
      return <ScoresPage />;
    case 'attendance':
      return <AttendancePage />;
    case 'reports':
      return <ReportsPage />;
    case 'league':
      return <LeaguePage />;
    case 'finance':
      return <FinancePage />;
    case 'timetable':
      return <TimetablePage />;
    case 'settings':
      return <SettingsPage />;
    case 'overview':
    default:
      return <OverviewPage />;
  }
}

function Workspace({
  initialDb,
  remote,
  schoolId,
  isAdmin,
}: {
  initialDb: SchoolDatabase;
  remote: boolean;
  schoolId?: string;
  isAdmin: boolean;
}) {
  return (
    <SchoolProvider initialDb={initialDb} remote={remote} schoolId={schoolId} isAdmin={isAdmin}>
      <AppShell headerAction={remote ? <UserMenu /> : undefined}>
        <WorkspaceRouter />
      </AppShell>
    </SchoolProvider>
  );
}

/** No Supabase configured: data lives in this browser, as before. */
function LocalWorkspace() {
  const [initialDb] = useState(loadDatabase);
  return <Workspace initialDb={initialDb} remote={false} isAdmin />;
}

/** Shared mode: load one school from Supabase for a signed-in staff member. */
function RemoteWorkspace({ schoolId, isAdmin }: { schoolId: string; isAdmin: boolean }) {
  const [state, setState] = useState<
    { status: 'loading' } | { status: 'error'; message: string } | { status: 'empty' } | { status: 'ready'; db: SchoolDatabase }
  >({ status: 'loading' });

  const load = useCallback(async () => {
    if (!supabase) return;
    setState({ status: 'loading' });
    try {
      const db = await loadRemoteDatabase(supabase, schoolId);
      setState(db ? { status: 'ready', db } : { status: 'empty' });
    } catch (err) {
      setState({ status: 'error', message: err instanceof Error ? err.message : 'Unknown error' });
    }
  }, [schoolId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (state.status === 'loading') return <LoadingScreen message="Loading school data…" />;
  if (state.status === 'error') return <ErrorScreen message={state.message} onRetry={() => void load()} />;
  if (state.status === 'empty') {
    return (
      <SetupScreen
        isAdmin={isAdmin}
        onSetup={async (db) => {
          if (!supabase) return;
          await createRemoteApi(supabase, schoolId).replaceAll(db);
          await load();
        }}
      />
    );
  }
  return <Workspace initialDb={state.db} remote schoolId={schoolId} isAdmin={isAdmin} />;
}

function Root() {
  const { mode, loading, session, profile, profileLoading, profileError, reloadProfile, isAdmin, isPlatformAdmin } =
    useAuth();

  if (mode === 'local') return <LocalWorkspace />;
  if (loading) return <LoadingScreen />;
  if (!session) return <SignInScreen />;
  if (profileLoading) return <LoadingScreen message="Checking your account…" />;
  if (profileError) {
    return (
      <ErrorScreen title="Couldn't check your account" message={profileError} onRetry={() => void reloadProfile()} />
    );
  }
  if (!profile) return <MissingProfileScreen />;
  if (!profile.schoolId || !profile.school) {
    return <OnboardingScreen platformPanel={isPlatformAdmin ? <PlatformPanel /> : undefined} />;
  }
  if (profile.school.status !== 'active') return <SchoolStatusScreen />;
  if (profile.role === 'pending') return <PendingScreen />;
  // Re-mount when a different person signs in or their school/role changes, so no data carries over.
  return (
    <RemoteWorkspace
      key={`${profile.id}:${profile.schoolId}:${profile.role}`}
      schoolId={profile.schoolId}
      isAdmin={isAdmin}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Root />
    </AuthProvider>
  );
}
