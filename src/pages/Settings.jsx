import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useStore } from '../data/Store';
import ProfileForm from '../components/ProfileForm';
import { Card, useUI } from '../components/ui';
import { TODAY, dm } from '../lib/dates';
import { MAX_FILE, openDocument, removeDocument, uploadDocument } from '../lib/files';
import { busyTimes, connect, disconnect } from '../lib/gcal';

const SECTIONS = [['profile', 'Profile'], ['calendar', 'Calendar & hours'], ['notify', 'Notifications'], ['security', 'Password & security'], ['payout', 'Payout details']];

const Row = ({ title, sub, children, first }) => <div className={first ? 'srow first' : 'srow'}><div>{title}{sub && <div className="sub">{sub}</div>}</div>{children}</div>;
const Toggle = ({ title, sub, checked, onChange, disabled, first }) => <label className={first ? 'srow first' : 'srow'}><div>{title}{sub && <div className="sub">{sub}</div>}</div><input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} /></label>;

function PasswordForm({ hasPassword }) {
  const { user, signIn, setPassword } = useAuth();
  const ui = useUI();
  const [v, setV] = useState({ now: '', a: '', b: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (k, label, auto, min) => <label className="fl">{label}<input className="in" type="password" required minLength={min} autoComplete={auto} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>;
  const submit = async (e) => {
    e.preventDefault();
    if (v.a !== v.b) { setError("The two new passwords don't match."); return; }
    setBusy(true);
    setError('');
    try {
      if (hasPassword) {
        const check = await signIn(user.email, v.now);
        if (check.error) { setError(check.error.code === 'invalid_credentials' ? 'Your current password is not right.' : check.error.message); return; }
      }
      const { error: failed } = await setPassword(v.a);
      if (failed) { setError(failed.message); return; }
      setV({ now: '', a: '', b: '' });
      ui.toast('Password changed');
    } catch { setError("Couldn't reach the server. Try again."); } finally { setBusy(false); }
  };
  return (
    <form className="stack14" onSubmit={submit}>
      <div className="g2">
        {hasPassword ? <>{field('now', 'Current password', 'current-password')}<span /></> : <div className="sub span">You log in with Google. Add a password if you also want to log in with your email.</div>}
        {field('a', 'New password (at least 10 characters)', 'new-password', 10)}{field('b', 'Confirm new password', 'new-password', 10)}
      </div>
      {error && <div className="note bad" role="alert">{error}</div>}
      <div className="end"><button className="btn pri" disabled={busy}>{busy ? 'Saving…' : hasPassword ? 'Change password' : 'Set password'}</button></div>
    </form>
  );
}

export default function Settings() {
  const { state, update, flush } = useStore();
  const { user, signOut, signOutOthers } = useAuth();
  const ui = useUI();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { settings, profile } = state;
  const regFile = useRef(null);
  const [busy, setBusy] = useState('');
  const active = hash.slice(1) || 'profile';
  const set = (fn) => update((d) => fn(d.settings));
  const hasPassword = (user.app_metadata?.providers || [user.app_metadata?.provider]).includes('email');

  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);

  const editHours = () => ui.form({
    title: 'Working hours', submit: 'Save hours',
    fields: [['ws', 'Mon–Fri from', settings.week[0]], ['we', 'Mon–Fri to', settings.week[1]], ['ss', 'Saturday from', settings.sat[0]], ['se', 'Saturday to', settings.sat[1]]].map(([name, label, value]) => ({ name, label, value, type: 'time', required: true, half: true })),
    onSubmit: (v) => {
      if (v.ws >= v.we || v.ss >= v.se) return 'The end time must be after the start time.';
      set((s) => { s.week = [v.ws, v.we]; s.sat = [v.ss, v.se]; });
      return null;
    }
  });
  const addLeave = () => ui.form({
    title: 'Add leave', submit: 'Add leave', fields: [{ name: 'date', label: 'Date', type: 'date', value: TODAY, min: TODAY, required: true }],
    onSubmit: (v) => {
      const n = state.sessions.filter((s) => s.date === v.date && s.status === 'scheduled').length;
      if (n) return `You have ${n} session${n > 1 ? 's' : ''} on ${dm(v.date)}. Move ${n > 1 ? 'them' : 'it'} first.`;
      set((s) => { s.leave = [...new Set([...s.leave, v.date])].sort(); });
      return null;
    }
  });
  // Clears the "return to this page" state, so the next login starts on Today.
  const logOut = async () => {
    if (await flush() && !window.confirm("Some changes couldn't be saved. Log out and lose them?")) return;
    await signOut(); navigate('/login', { replace: true, state: null });
  };
  const register = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > MAX_FILE) { ui.toast('Choose a file up to 10 MB.'); return; }
    setBusy('reg');
    try {
      const path = await uploadDocument(user.id, 'registration', f);
      const old = settings.registration?.path;
      set((s) => { s.registration = { name: f.name, path, when: dm(TODAY) }; });
      if (old) removeDocument(old);
      ui.toast('Registration uploaded');
    } catch (err) { ui.toast(`Upload failed. ${err.message}`); } finally { setBusy(''); }
  };
  const view = () => openDocument(settings.registration.path, settings.registration.name).catch((err) => ui.toast(err.message));
  const calendar = async () => {
    if (settings.gcal) { disconnect(); update((d) => { d.settings.gcal = false; d.busy = []; }); return; }
    setBusy('cal');
    try {
      await connect(user.id);
      const times = await busyTimes(user.id);
      update((d) => { d.settings.gcal = Boolean(times); d.busy = times || []; });
    } catch (err) { ui.toast(err.message); } finally { setBusy(''); }
  };
  const notify = (key) => (v) => { set((s) => { s.notify[key] = v; }); if (v && window.Notification?.permission === 'default') Notification.requestPermission(); };
  const others = async () => { const { error } = await signOutOthers(); ui.toast(error ? error.message : 'Signed out everywhere else'); };

  return (
    <>
      <h1>Settings</h1>
      <div className="set">
        <nav aria-label="Settings" className="set-nav">
          {SECTIONS.map(([id, label]) => <Link key={id} to={`#${id}`} className={id === active ? 'on' : ''}>{label}</Link>)}
          <button className="out-btn" onClick={logOut}>Log out</button>
        </nav>
        <div className="set-main">
          <Card id="profile">
            <ProfileForm />
            <Row title="Professional registration" sub={settings.registration ? <><button className="lk" onClick={view}>{settings.registration.name}</button> · uploaded {settings.registration.when}</> : 'Not uploaded yet'}>
              <input ref={regFile} type="file" hidden accept=".pdf,image/*" onChange={register} />
              <button className="btn" disabled={busy === 'reg'} onClick={() => regFile.current.click()}>{busy === 'reg' ? 'Uploading…' : settings.registration ? 'Replace' : 'Upload'}</button>
            </Row>
            <Row title="Digital signature" sub={<>Used when you finalize notes: <span className="sig">{profile.signature || profile.name}</span></>}>
              <button className="btn" onClick={() => ui.form({ title: 'Update signature', fields: [{ name: 'sig', label: 'Type your name as you sign it', value: profile.signature || profile.name, required: true }], onSubmit: (v) => { update((d) => { d.profile.signature = v.sig; }); } })}>Update</button>
            </Row>
          </Card>

          <Card id="calendar" title="Calendar & hours">
            <Row first title="Google Calendar" sub={settings.gcal ? <><b className="ok">On</b> · your busy times are shown and checked. Google asks again after an hour.</> : 'Off · busy times are not checked'}><button className="btn" disabled={busy === 'cal'} onClick={calendar}>{settings.gcal ? 'Turn off' : 'Turn on'}</button></Row>
            <Row title="Working hours" sub={`Mon–Fri ${settings.week.join('–')} · Sat ${settings.sat.join('–')}`}><button className="btn" onClick={editHours}>Edit</button></Row>
            <Row title="Leave & holidays" sub={settings.leave.length ? <span className="wrap8">{settings.leave.map((d) => <span key={d} className="pill mute">{dm(d)} <button className="x" aria-label={`Remove leave on ${dm(d)}`} onClick={() => set((s) => { s.leave = s.leave.filter((x) => x !== d); })}>×</button></span>)}</span> : 'None planned'}><button className="btn" onClick={addLeave}>Add leave</button></Row>
            <Toggle title="Ask me before booking a new package's schedule" checked={settings.askPackage} onChange={(v) => set((s) => { s.askPackage = v; })} />
          </Card>

          <Card id="notify" title="Notifications">
            <Toggle first title="Session reminders" sub="15 minutes before each session, while this website is open" checked={settings.notify.reminders} onChange={notify('reminders')} />
            <Toggle title="New bookings and requests" checked={settings.notify.requests} onChange={notify('requests')} />
            <Toggle title="New messages" sub="While this website is open" checked={settings.notify.messages} onChange={notify('messages')} />
            <Toggle title="Safety alerts" sub="Always on" checked disabled />
          </Card>

          <Card id="security" title="Password & security">
            <PasswordForm hasPassword={hasPassword} />
            <Row title="Two-step verification" sub="Not available yet" />
            <Row title="Signed-in devices" sub="This browser (now)"><button className="btn" onClick={others}>Sign out others</button></Row>
            <div className="sub">You're signed out automatically after 7 days without activity.</div>
          </Card>

          <Card id="payout" title="Payout details">
            <Row first title="Bank account" sub={settings.payoutRequest ? `Request saved: ${settings.payoutRequest}` : 'Held by the platform, not on this website'}><button className="btn" onClick={() => ui.form({ title: 'Request a bank account change', submit: 'Save request', fields: [{ name: 'why', label: 'What should change?', type: 'textarea', required: true, placeholder: "Don't include full account numbers" }], onSubmit: (v) => { update((d) => { d.settings.payoutRequest = v.why; }); ui.toast('Request saved'); } })}>Request change</button></Row>
          </Card>
        </div>
      </div>
    </>
  );
}
