import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

// Read before createClient runs, because the client cleans the URL.
const params = [window.location.search, window.location.hash.slice(1)].map((s) => new URLSearchParams(s));
export const urlAuthError = params.map((p) => p.get('error_description') || p.get('error')).find(Boolean) || '';

export const configured = Boolean(url && key);
export const supabase = configured
  ? createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } })
  : null;
