import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { configured, urlAuthError } from '../lib/supabase';
import { ACTIVE_KEY, useAuth } from './AuthProvider';
import { Logo } from '../components/ui';

const MIN_PASSWORD = 10;

function AuthShell({ title, sub, children, footer }) {
  return (
    <div className="auth">
      <div className="auth-brand">
        <div className="row-c gap10"><Logo /><b>Counsellor workspace</b></div>
        <div className="auth-pitch">
          <h2>Everything about a client lives in their record.</h2>
          <p>Sessions, notes, plans, family and safety, in one calm place.</p>
        </div>
      </div>
      <main className="auth-main">
        <div className="auth-box">
          <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
          {!configured && (
            <div className="note warn" role="alert">
              Supabase isn't connected yet. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env.local</code>, then restart <code>npm run dev</code>.
            </div>
          )}
          {children}
          {footer && <p className="auth-foot">{footer}</p>}
        </div>
      </main>
    </div>
  );
}

const Alert = ({ error, ok }) => (
  <>
    {error && <div className="note bad" role="alert">{error}</div>}
    {ok && <div className="note good" role="status">{ok}</div>}
  </>
);

function GoogleButton({ onError }) {
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const { error } = await signInWithGoogle();
    if (error) { onError(error.message); setBusy(false); }
  };
  return (
    <>
      <button type="button" className="btn big" onClick={go} disabled={!configured || busy}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3A12 12 0 1 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 1 0 44 24c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8A12 12 0 0 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 0 0 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        {busy ? 'Opening Google…' : 'Continue with Google'}
      </button>
      <div className="or"><span>or</span></div>
    </>
  );
}

// Runs an auth call, tracking busy/error state. Network failures reject, so catch those too.
function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      const res = await fn();
      if (res.error) { setError(res.error.message); return null; }
      return res.data ?? {};
    } catch {
      setError("Couldn't reach the server. Check your connection and Supabase URL.");
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

const Password = ({ label, value, onChange, auto, min }) => {
  const [show, setShow] = useState(false);
  return (
    <label className="fl">{label}
      <span className="pw">
        <input className="in" type={show ? 'text' : 'password'} required minLength={min} autoComplete={auto} value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
      </span>
    </label>
  );
};

export function Login() {
  const { signIn } = useAuth();
  const { state } = useLocation();
  const { busy, error, setError, run } = useSubmit();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <AuthShell title="Log in" sub="Welcome back." footer={<>New here? <Link to="/signup" state={state}>Create an account</Link></>}>
      <Alert error={error || state?.error} ok={!error && !state?.error && state?.notice} />
      <GoogleButton onError={setError} />
      <form onSubmit={(e) => { e.preventDefault(); run(() => signIn(email.trim(), password)); }}>
        <label className="fl">Email<input className="in" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <Password label="Password" value={password} onChange={setPassword} auto="current-password" />
        <Link to="/forgot-password" className="small strong">Forgot password?</Link>
        <button className="btn pri big" disabled={!configured || busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
    </AuthShell>
  );
}

export function Signup() {
  const { signUp } = useAuth();
  const { busy, error, setError, run } = useSubmit();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sentTo, setSentTo] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const data = await run(() => signUp(name.trim(), email.trim(), password));
    if (!data || data.session) return;
    // Supabase answers a duplicate sign-up with a user that has no identities.
    if (data.user?.identities?.length === 0) setError('An account with this email already exists. Log in instead.');
    else setSentTo(email.trim());
  };

  if (sentTo) {
    return (
      <AuthShell title="Check your email" footer={<Link to="/login">Back to log in</Link>}>
        <div className="note good" role="status">We sent a confirmation link to <b>{sentTo}</b>. Open it to finish creating your account.</div>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Create your account" sub="Set up your counsellor workspace." footer={<>Already have an account? <Link to="/login">Log in</Link></>}>
      <Alert error={error} />
      <GoogleButton onError={setError} />
      <form onSubmit={submit}>
        <label className="fl">Full name<input className="in" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="fl">Email<input className="in" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <Password label={`Password (at least ${MIN_PASSWORD} characters)`} value={password} onChange={setPassword} auto="new-password" min={MIN_PASSWORD} />
        <button className="btn pri big" disabled={!configured || busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const { sendReset } = useAuth();
  const { busy, error, run } = useSubmit();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const submit = async (e) => { e.preventDefault(); if (await run(() => sendReset(email.trim()))) setSent(true); };
  return (
    <AuthShell title="Reset your password" sub="We'll email you a link to choose a new one." footer={<Link to="/login">Back to log in</Link>}>
      <Alert error={error} ok={sent && 'If that email has an account, a reset link is on its way. Open it in this browser.'} />
      <form onSubmit={submit}>
        <label className="fl">Email<input className="in" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <button className="btn pri big" disabled={!configured || busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
      </form>
    </AuthShell>
  );
}

export function ResetPassword() {
  const { session, loading, setPassword: save } = useAuth();
  const { busy, error, setError, run } = useSubmit();
  const navigate = useNavigate();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  if (loading) return <div className="loading">Loading…</div>;
  if (!session) {
    return (
      <AuthShell title="This link has expired" footer={<Link to="/forgot-password">Send a new link</Link>}>
        <Alert error={urlAuthError || 'Reset links work once, and only in the browser where you asked for them.'} />
      </AuthShell>
    );
  }
  const submit = async (e) => {
    e.preventDefault();
    if (a !== b) { setError("The two passwords don't match."); return; }
    if (await run(() => save(a))) { localStorage.removeItem(ACTIVE_KEY); navigate('/', { replace: true }); }
  };
  return (
    <AuthShell title="Choose a new password">
      <Alert error={error} />
      <form onSubmit={submit}>
        <Password label={`New password (at least ${MIN_PASSWORD} characters)`} value={a} onChange={setA} auto="new-password" min={MIN_PASSWORD} />
        <Password label="Confirm new password" value={b} onChange={setB} auto="new-password" min={MIN_PASSWORD} />
        <button className="btn pri big" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      </form>
    </AuthShell>
  );
}

// Google and email-confirmation links land here.
export function AuthCallback() {
  const { session, loading } = useAuth();
  if (loading) return <div className="loading">Signing you in…</div>;
  if (session) return <Navigate to="/" replace />;
  return <Navigate to="/login" replace state={urlAuthError ? { error: urlAuthError } : { notice: 'Please log in to continue.' }} />;
}

export function PublicOnly({ children }) {
  const { session, loading } = useAuth();
  const { state } = useLocation();
  if (loading) return <div className="loading">Loading…</div>;
  return session ? <Navigate to={state?.from || '/'} replace /> : children;
}
