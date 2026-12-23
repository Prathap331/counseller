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
      .then(({ data, error }) => {
        // No connection while renewing the login, e.g. just after the computer wakes. The login is still saved and
        // Supabase keeps trying, so wait for its next event rather than showing the login page.
        if (!alive || error?.name === 'AuthRetryableFetchError') return;
        setSession(data.session);
        setLoading(false);
      }, () => { if (alive) setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'INITIAL_SESSION') return; // getSession() above answers this, and says why there is none
      if (event === 'SIGNED_OUT') localStorage.removeItem(ACTIVE_KEY); // or the next login would count as idle
      setSession(next);
      setLoading(false);
    });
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
