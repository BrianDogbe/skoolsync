import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export type StaffRole = 'admin' | 'teacher' | 'pending';
export type SchoolStatus = 'pending' | 'active' | 'suspended';

export interface SchoolSummary {
  id: string;
  name: string;
  status: SchoolStatus;
}

export interface StaffProfile {
  id: string;
  email: string;
  fullName: string;
  /** Null until the person creates or joins a school. */
  schoolId: string | null;
  role: StaffRole | null;
  school: SchoolSummary | null;
}

interface AuthContextValue {
  /** 'local' when no Supabase project is configured; everyone is treated as admin. */
  mode: 'local' | 'remote';
  loading: boolean;
  session: Session | null;
  profile: StaffProfile | null;
  /** True while the signed-in user's staff record is being looked up. */
  profileLoading: boolean;
  /** Set when the staff record could not be loaded (e.g. no connection). */
  profileError: string | null;
  /** Admin of their own (active) school. */
  isAdmin: boolean;
  /** Runs SkoolSync itself: approves and suspends schools. */
  isPlatformAdmin: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  createSchool: (name: string) => Promise<string | null>;
  joinSchool: (code: string) => Promise<string | null>;
  cancelJoinRequest: () => Promise<void>;
  signOut: () => Promise<void>;
  reloadProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function toProfile(row: Record<string, unknown>): StaffProfile {
  const school = row.school as Record<string, unknown> | null | undefined;
  return {
    id: String(row.id),
    email: String(row.email ?? ''),
    fullName: String(row.full_name ?? ''),
    schoolId: row.school_id ? String(row.school_id) : null,
    role: (row.role as StaffRole | null) ?? null,
    school: school
      ? {
          id: String(school.id),
          name: String(school.name ?? ''),
          status: (school.status as SchoolStatus) ?? 'pending',
        }
      : null,
  };
}

/** Turns database errors raised by our SQL functions into the plain message inside. */
export function cleanDbMessage(message: string): string {
  return message.replace(/^.*?ERROR:\s*/i, '').trim();
}

/**
 * Turn a Supabase sign-in error into plain words. Uses the stable error code where Supabase
 * provides one, and the message text only as a fallback for older error responses.
 */
function friendlyAuthError(error: { message: string; code?: string }): string {
  const code = error.code ?? '';
  const m = error.message.toLowerCase();
  if (code === 'invalid_credentials' || m.includes('invalid login')) {
    return 'Email or password is incorrect.';
  }
  if (code === 'email_not_confirmed' || m.includes('email not confirmed')) {
    return "Your email address hasn't been confirmed yet. Check your inbox for the confirmation link, or contact SkoolSync support.";
  }
  if (code === 'user_already_exists' || code === 'email_exists' || m.includes('already registered')) {
    return 'An account with this email already exists. Sign in instead.';
  }
  if (code === 'weak_password') {
    return 'That password is too weak. Use at least 8 characters, mixing letters and numbers.';
  }
  if (code.startsWith('over_') || m.includes('rate limit') || m.includes('too many')) {
    return 'Too many attempts recently. Please wait a few minutes and try again.';
  }
  return error.message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [loading, setLoading] = useState(Boolean(supabase));
  // Which user the current `profile` was looked up for (undefined = not looked up yet).
  const [profileFor, setProfileFor] = useState<string | null | undefined>(undefined);
  const [profileError, setProfileError] = useState<string | null>(null);
  // Each lookup gets a number; only the newest one may update the screen, so a slow
  // older response can never overwrite a newer one.
  const lookupSeq = useRef(0);
  // Who is signed in right now, to tell a new sign-in apart from a repeated event.
  const currentUserId = useRef<string | undefined>(undefined);

  const fetchProfile = useCallback(async (userId: string | undefined) => {
    const seq = ++lookupSeq.current;
    if (!supabase || !userId) {
      setProfile(null);
      setIsPlatformAdmin(false);
      setProfileError(null);
      setProfileFor(null);
      return;
    }
    let lastError = '';
    // A brief network problem shouldn't look like a missing account, so retry a few times.
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await new Promise((resolve) => window.setTimeout(resolve, 800 * attempt));
      if (seq !== lookupSeq.current) return;
      const [profileRes, platformRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('*, school:schools(id, name, status)')
          .eq('id', userId)
          .maybeSingle(),
        supabase.rpc('is_platform_admin'),
      ]);
      if (seq !== lookupSeq.current) return;
      if (!profileRes.error && !platformRes.error) {
        setProfile(profileRes.data ? toProfile(profileRes.data) : null);
        setIsPlatformAdmin(platformRes.data === true);
        setProfileError(null);
        setProfileFor(userId);
        return;
      }
      lastError = (profileRes.error ?? platformRes.error)!.message;
    }
    setProfileError(`Couldn't load your account: ${lastError}`);
    setProfileFor(userId);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      currentUserId.current = data.session?.user.id;
      await fetchProfile(data.session?.user.id);
      if (active) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      // Supabase repeats events for the same person (token refreshes, a tab regaining focus,
      // session recovery). Only look the account up again when a different person is signed in,
      // so open forms are never interrupted by a needless reload.
      const nextUserId = nextSession?.user.id;
      if (nextUserId === currentUserId.current) return;
      currentUserId.current = nextUserId;
      // Defer the profile query so it never runs inside the auth callback itself.
      window.setTimeout(() => {
        void fetchProfile(nextSession?.user.id);
      }, 0);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return null;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? friendlyAuthError(error) : null;
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    if (!supabase) return { error: null, needsConfirmation: false };
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) return { error: friendlyAuthError(error), needsConfirmation: false };
    return { error: null, needsConfirmation: !data.session };
  }, []);

  const userId = session?.user.id;

  const createSchool = useCallback(
    async (name: string) => {
      if (!supabase) return null;
      const { error } = await supabase.rpc('create_school', { p_name: name });
      if (error) return cleanDbMessage(error.message);
      await fetchProfile(userId);
      return null;
    },
    [fetchProfile, userId]
  );

  const joinSchool = useCallback(
    async (code: string) => {
      if (!supabase) return null;
      const { data, error } = await supabase.rpc('join_school', { p_code: code });
      if (error) return cleanDbMessage(error.message);
      // No school matched: the database records the wrong guess and returns nothing.
      if (!data) return 'No active school has that join code. Check it with your school admin.';
      await fetchProfile(userId);
      return null;
    },
    [fetchProfile, userId]
  );

  const cancelJoinRequest = useCallback(async () => {
    if (!supabase) return;
    await supabase.rpc('cancel_join_request');
    await fetchProfile(userId);
  }, [fetchProfile, userId]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
    setIsPlatformAdmin(false);
  }, []);

  const reloadProfile = useCallback(async () => {
    await fetchProfile(userId);
  }, [fetchProfile, userId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      mode: supabase ? 'remote' : 'local',
      loading,
      session,
      profile,
      profileLoading: Boolean(session) && profileFor !== session?.user.id,
      profileError,
      isAdmin: supabase ? profile?.role === 'admin' && profile.school?.status === 'active' : true,
      isPlatformAdmin,
      signIn,
      signUp,
      createSchool,
      joinSchool,
      cancelJoinRequest,
      signOut,
      reloadProfile,
    }),
    [
      loading,
      session,
      profile,
      profileFor,
      profileError,
      isPlatformAdmin,
      signIn,
      signUp,
      createSchool,
      joinSchool,
      cancelJoinRequest,
      signOut,
      reloadProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
