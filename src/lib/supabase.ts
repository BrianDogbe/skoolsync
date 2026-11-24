import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

/**
 * Development only: open http://localhost:3000/?localmode to try the app with sample
 * data kept in this browser, without touching the shared database. `import.meta.env.DEV`
 * is false in production builds, so this switch does not exist on the live site.
 */
const forceLocal =
  import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('localmode');

/**
 * The Supabase client, or null when no connection details are configured.
 * Without them SkoolSync runs in local mode and keeps data in this browser only.
 */
export const supabase: SupabaseClient | null =
  url && key && !forceLocal
    ? createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true },
      })
    : null;

export const isRemoteMode = supabase !== null;
