import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export const ACTIVE_KEY = 'counsellor-erp:last-active';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) return undefined;
    let alive = true;
    supabase.auth.getSession()
      .then(({ data }) => { if (alive) setSession(data.session); })
      .finally(() => { if (alive) setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, []);

  const value = useMemo(() => ({
    session,
    loading,
    user: session?.user ?? null,
    signIn: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signUp: (name, email, password) => supabase.auth.signUp({
      email,
      password,
      options: { data: { signup_source: "counsellor",full_name: name }, emailRedirectTo: `${window.location.origin}/auth/callback` }
    }),
    signInWithGoogle: () => supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` }
    }),
    sendReset: (email) => supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` }),
    setPassword: (password) => supabase.auth.updateUser({ password }),
    signOutOthers: () => supabase.auth.signOut({ scope: 'others' }),
    signOut: () => {
      localStorage.removeItem(ACTIVE_KEY);
      return supabase.auth.signOut({ scope: 'local' });
    }
  }), [session, loading]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
