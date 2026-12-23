import { useEffect, useRef, useState } from 'react';
import { useProfile } from '../data/Profile';
import { useStore } from '../data/Store';
import { useAuth } from '../auth/AuthProvider';
import { initials } from '../data/people';
import { makeSlots, slotHours, slotList } from '../data/slots';
import { Avatar, useUI } from './ui';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PHOTO_MAX = 1000;

const object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const num = (v) => (v === '' ? null : Number(v));
const split = (text, by) => text.split(by).map((x) => x.trim()).filter(Boolean);

const toForm = (r) => {
  const m = object(r.metrics);
  const a = slotHours(r.Availability);
  return {
    name: r.name || '', qualification: r.qualification || '', bio: r.bio || '',
    years: m.years_experience ?? '', cases: m.cases_handled ?? '', parents: m.parents_counselled ?? '', age: m.age_group || '',
    programs: (r.specialist_programs || []).join(', '), training: (r.qualifications_training || []).join('\n'), languages: (r.languages || []).join(', '),
    price: r.Price ?? '', ...a
  };
};
const hoursChanged = (f, r) => { const a = slotHours(r.Availability); return f.from !== a.from || f.to !== a.to || [...f.days].sort().join() !== [...a.days].sort().join(); };
// Unknown keys already in metrics are kept.
const toRow = (f, r) => ({
  name: f.name.trim(), qualification: f.qualification.trim() || null, bio: f.bio.trim() || null,
  metrics: { ...object(r.metrics), years_experience: num(f.years), cases_handled: num(f.cases), parents_counselled: num(f.parents), age_group: f.age.trim() || null },
  specialist_programs: split(f.programs, ','), qualifications_training: split(f.training, '\n'), languages: split(f.languages, ','),
  Price: num(f.price),
  // Saved as one-hour slots. Left alone unless the days or hours were changed here.
  Availability: hoursChanged(f, r) ? (f.days.length && f.from ? makeSlots(f.days, f.from, f.to) : null) : slotList(r.Availability).length ? r.Availability : null
});

async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, PHOTO_MAX / Math.max(img.width, img.height));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((ok, no) => { canvas.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/jpeg', 0.88); });
  } finally { URL.revokeObjectURL(url); }
}

function Editor({ row, save, onSaved, submit, children }) {
  const ui = useUI();
  const { state, update } = useStore();
  const { user } = useAuth();
  // Practice name and mobile are private, so they are kept in counsellor_settings.
  const [f, setF] = useState(() => ({ ...toForm(row), practice: state.profile.practice || 'My practice', mobile: state.profile.mobile || '' }));
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef(null);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (k, v) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const text = (k, label, props) => <label className="fl">{label}<input className="in" value={f[k]} onChange={set(k)} {...props} /></label>;
  const count = (k, label) => text(k, label, { type: 'number', min: 0, max: 1000000, step: 1 });
  const checks = (k, label, items) => <fieldset className="inline"><legend className="small">{label}</legend>{items.map((d) => <label key={d} className="check"><input type="checkbox" checked={f[k].includes(d)} onChange={() => toggle(k, d)} />{d}</label>)}</fieldset>;

  const pick = async (e) => {
    const chosen = e.target.files[0];
    e.target.value = '';
    if (!chosen) return;
    try { const blob = await shrink(chosen); setPhoto({ blob, url: URL.createObjectURL(blob) }); } catch { ui.toast("That file isn't an image we can read."); }
  };
  const send = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) { setError('Enter your name.'); return; }
    if (Boolean(f.from) !== Boolean(f.to) || (f.from && f.from >= f.to)) { setError('Set both times, with the end after the start.'); return; }
    if (Boolean(f.from) !== f.days.length > 0) { setError(f.from ? 'Choose the days you are available.' : 'Set the hours for your available days.'); return; }
    if (f.from && !makeSlots(f.days, f.from, f.to).length) { setError('Available hours must be at least one hour.'); return; }
    setBusy(true);
    setError('');
    const problem = await save(toRow(f, row), photo?.blob);
    setBusy(false);
    if (problem) { setError(problem); return; }
    update((d) => { d.profile.practice = f.practice.trim(); d.profile.mobile = f.mobile.trim(); });
    setPhoto(null);
    ui.toast('Profile saved');
    onSaved?.();
  };

  return (
    <form className="stack14" onSubmit={send}>
      <div className="wrap10">
        <Avatar name={initials(f.name || row.name || user.email)} photo={photo?.url || row.image_url} size={64} />
        <div className="grow"><h2>Profile</h2><div className="sub">{photo ? 'Your new photo uploads when you save' : 'Clients see your photo, name, languages and specializations'}</div></div>
        <input ref={file} type="file" accept="image/*" hidden onChange={pick} />
        <button type="button" className="btn" onClick={() => file.current.click()}>Change photo</button>
      </div>
      <div className="g2">
        {text('name', 'Full name', { required: true })}{text('qualification', 'Title & qualification')}
        {text('practice', 'Practice name', { required: true })}{text('mobile', 'Mobile', { type: 'tel' })}
        {text('languages', 'Languages')}{text('programs', 'Specializations')}
        {count('years', 'Years of experience')}{count('cases', 'Cases handled')}
        {count('parents', 'Parents counselled')}{text('age', 'Main age group', { placeholder: '10–18' })}
        {count('price', 'Price per session (₹)')}
        <label className="fl">Email<input className="in" value={user.email} readOnly /></label>
        {text('from', 'Available from', { type: 'time' })}{text('to', 'Available until', { type: 'time' })}
      </div>
      {checks('days', 'Available days', DAYS)}
      <label className="fl">Qualifications &amp; training (one per line)<textarea className="in" rows={3} value={f.training} onChange={set('training')} /></label>
      <label className="fl">Short bio<textarea className="in" rows={3} value={f.bio} onChange={set('bio')} /></label>
      {error && <div className="note bad" role="alert">{error}</div>}
      <div className="end">{children}<button className="btn pri" disabled={busy}>{busy ? 'Saving…' : submit}</button></div>
    </form>
  );
}

export default function ProfileForm({ onSaved, submit = 'Save profile', children }) {
  const { row, error, save, retry } = useProfile();
  if (error) return <div className="stack14"><div className="note bad" role="alert">{error}</div><div className="end">{children}<button className="btn" onClick={retry}>Try again</button></div></div>;
  if (!row) return <p className="empty" role="status">Loading your profile…</p>;
  return <Editor key={row.user_id} row={row} save={save} onSaved={onSaved} submit={submit}>{children}</Editor>;
}
