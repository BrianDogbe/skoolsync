import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  joinCode: string;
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
          joinCode: String(school.join_code ?? ''),
        }
      : null,
  };
}

/** Turns database errors raised by our SQL functions into the plain message inside. */
export function cleanDbMessage(message: string): string {
  return message.replace(/^.*?ERROR:\s*/i, '').trim();
}

function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'Email or password is incorrect.';
  if (m.includes('email not confirmed')) {
    return 'This account has not been confirmed. Ask your admin to confirm it in Supabase (Authentication → Users).';
  }
  if (m.includes('already registered')) return 'An account with this email already exists. Sign in instead.';
  if (m.includes('rate limit') || m.includes('too many')) {
    return 'Too many attempts recently. Please wait a few minutes and try again.';
  }
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [loading, setLoading] = useState(Boolean(supabase));
  // Which user the current `profile` was looked up for (undefined = not looked up yet).
  const [profileFor, setProfileFor] = useState<string | null | undefined>(undefined);

  const fetchProfile = useCallback(async (userId: string | undefined) => {
    if (!supabase || !userId) {
      setProfile(null);
      setIsPlatformAdmin(false);
      setProfileFor(null);
      return;
    }
    const [{ data }, platform] = await Promise.all([
      supabase
        .from('profiles')
        .select('*, school:schools(id, name, status, join_code)')
        .eq('id', userId)
        .maybeSingle(),
      supabase.rpc('is_platform_admin'),
    ]);
    setProfile(data ? toProfile(data) : null);
    setIsPlatformAdmin(platform.data === true);
    setProfileFor(userId);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await fetchProfile(data.session?.user.id);
      if (active) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      // Token refreshes don't change who is signed in; skip the extra lookups.
      if (event === 'TOKEN_REFRESHED') return;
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
    return error ? friendlyAuthError(error.message) : null;
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    if (!supabase) return { error: null, needsConfirmation: false };
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) return { error: friendlyAuthError(error.message), needsConfirmation: false };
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
      const { error } = await supabase.rpc('join_school', { p_code: code });
      if (error) return cleanDbMessage(error.message);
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
