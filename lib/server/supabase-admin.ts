import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Server-only Supabase admin client using SECRET_KEYS_SUPABASE (bypasses RLS securely
 * behind proxy.ts session authentication). Falls back to anon key only if secret is missing.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SECRET_KEYS_SUPABASE || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
