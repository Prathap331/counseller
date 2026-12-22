import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../data/Store';
import { stamp, useActions } from '../data/actions';
import { Card, useUI } from '../components/ui';
import { NARRATIVE_FORMS, TEMPLATES, noteIsEmpty, switchTemplate } from '../data/noteTemplates';
import { SUPERVISOR } from '../data/seed';
import { clock, wdm } from '../lib/dates';
import { KIND, clientOf, noteTitle } from '../data/selectors';

const Radios = ({ name, items, value, onChange }) => items.map(([v, l]) => <label key={v} className="check"><input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />{l}</label>);
const STATUSES = ['Improving', 'Stable', 'Deteriorating', 'Not assessed'];

export default function NoteEditor() {
  const { clientId, noteId } = useParams();
  const { state, update } = useStore();
  const act = useActions();
  const ui = useUI();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const note = state.notes.find((n) => n.id === noteId && n.clientId === clientId);
  if (!note) return <Navigate to={`/clients/${clientId}/notes`} replace />;
  if (note.status !== 'draft' && note.status !== 'returned') return <Navigate to={`/clients/${clientId}/notes?note=${note.id}`} replace />;

  const client = clientOf(state, clientId);
  const session = state.sessions.find((s) => s.id === note.sessionId);
  const title = noteTitle(state, note);
  const tpl = TEMPLATES[note.tpl];
  // Every edit goes straight to the store, which saves it, so there is no unsaved state.
  const edit = (fn) => update((d) => { const n = d.notes.find((x) => x.id === noteId); fn(n, d); n.savedAt = clock(); });
  const setField = (k, v) => edit((n) => { n.fields[k] = v; });

  const saveDraft = () => { edit((n) => { n.versions.unshift({ at: stamp(), by: act.me(), text: 'Draft saved' }); }); ui.toast('Draft saved. It stays in your To-do.'); };

  const finalize = () => {
    if (noteIsEmpty(note)) { setError('Write something in the note before you sign it.'); return; }
    setError('');
    ui.form({
      title: `Sign and finalize ${title} note?`, sub: `${client.name} · ${wdm(note.date)} · ${tpl.name}`, submit: 'Sign & finalize', cancel: 'Back to editing',
      body: <><p className="lh">Once signed, the note is locked. Any later change is added as a dated addendum, and the original stays as it is.</p><div className="sigbox"><span className="sig big">{state.profile.signature}</span><br /><span className="sub">Saved signature · {stamp()}</span></div><div className="note warn">Co-signature required. The note will wait for {SUPERVISOR} (supervisor).</div></>,
      fields: [{ name: 'ok', type: 'check', label: 'I confirm this note is accurate and complete' }],
      onSubmit: (v) => {
        if (!v.ok) return 'Tick the box to confirm before signing.';
        edit((n, d) => {
          n.status = 'awaiting'; n.signedAt = stamp(); n.signedBy = act.me(); n.comment = ''; delete n.prev;
          n.versions.unshift({ at: stamp(), by: act.me(), text: 'Signed and finalized' });
          if (n.safety === 'none') clientOf(d, clientId).risk.lastCheck = `${wdm(n.date)}: no concerns`;
        });
        ui.toast('Note signed and locked');
        navigate(`/clients/${clientId}/notes?note=${noteId}`);
        return null;
      }
    });
  };

  const addIntervention = () => ui.form({ title: 'Add intervention', submit: 'Add', fields: [{ name: 'name', label: 'Intervention', required: true }], onSubmit: (v) => edit((n) => { if (!n.interventions.includes(v.name.trim())) n.interventions.push(v.name.trim()); }) });

  return (
    <>
      <div className="crumb"><Link to={`/clients/${clientId}`}>{client.name}</Link> / <Link to={`/clients/${clientId}/notes`}>Notes</Link> / {title}</div>
      <header className="page-hd">
        <div><h1 className="h26">{title} · {client.name}</h1><span className="sub14">{wdm(note.date)} · {KIND[note.kind].toLowerCase()}{session?.minutes ? ` · ${session.minutes} min` : ''} · <b className="wt">Draft{note.savedAt && `, autosaved ${note.savedAt}`}</b></span></div>
        <button className="btn" onClick={saveDraft}>Save draft</button><button className="btn pri" onClick={finalize}>Finalize &amp; sign</button>
      </header>
      {error && <div className="note bad" role="alert">{error}</div>}
      {note.comment && <div className="note warn"><b>Comment from {SUPERVISOR}:</b> {note.comment}</div>}

      <div className="cols">
        <div className="c2w stack20">
          <section className="card flush">
            <div role="group" aria-label="Note template" className="tpls">
              {Object.entries(TEMPLATES).map(([id, t]) => <button key={id} aria-pressed={id === note.tpl} className={id === note.tpl ? 'on' : ''} onClick={() => edit((n) => switchTemplate(n, id))}><b>{t.name}</b><small>{t.sub}</small></button>)}
            </div>
            <div className="tpl-body">
              {note.tpl === 'girp' && <fieldset className="opts"><legend>G · Goals addressed <span className="hint">From {client.name.split(' ')[0]}'s treatment plan</span></legend>
                {client.goals.length === 0 && <span className="sub">No goals in the plan yet. <Link to={`/clients/${clientId}/plan`}>Add goals</Link></span>}
                {client.goals.map((g) => <label key={g.id} className="opt"><input type="checkbox" checked={note.goals.includes(g.id)} onChange={(e) => edit((n) => { n.goals = e.target.checked ? [...n.goals, g.id] : n.goals.filter((x) => x !== g.id); })} />{g.title}</label>)}</fieldset>}
              {tpl.sections.map(([k, label, hint]) => <label key={k} className="fld">{k} · {label} <span className="hint">{hint}</span><textarea className="in ta" rows={k === 'D' ? 5 : 3} value={note.fields[k] || ''} onChange={(e) => setField(k, e.target.value)} /></label>)}
              {note.tpl === 'narr' && <>
                <label className="fld">Form<select className="in" value={note.fields.form || NARRATIVE_FORMS[0]} onChange={(e) => setField('form', e.target.value)}>{NARRATIVE_FORMS.map((f) => <option key={f}>{f}</option>)}</select></label>
                <label className="fld">Note <span className="hint">Write in your own words. Headings are optional.</span><textarea className="in ta" rows={12} value={note.fields.text || ''} onChange={(e) => setField('text', e.target.value)} /></label></>}
              <div className="tiny muted">Switching template keeps what you've written. Text moves into the matching sections.</div>
            </div>
          </section>

          <Card>
            <div className="wrap8"><b className="f14">Interventions used</b>{note.interventions.map((i) => <span key={i} className="chip">{i}<button className="x" aria-label={`Remove ${i}`} onClick={() => edit((n) => { n.interventions = n.interventions.filter((x) => x !== i); })}>×</button></span>)}<button className="chip add" onClick={addIntervention}>+ Add</button></div>
            <fieldset className="inline"><legend>Clinical status</legend><Radios name="clin" items={STATUSES.map((s) => [s, s])} value={note.clinical} onChange={(v) => edit((n) => { n.clinical = v; })} /></fieldset>
            <fieldset className="inline boxed"><legend>Safety check</legend><Radios name="risk" items={[['none', 'No concerns'], ['concern', 'Concern']]} value={note.safety} onChange={(v) => edit((n) => { n.safety = v; })} />{note.safety === 'concern' && <button className="btn red" onClick={() => act.raiseConcern(clientId)}>Open risk form</button>}</fieldset>
          </Card>
          <Card className="dashed"><label className="fld">Private notes <span className="hint">Only you and your supervisor can see these</span><textarea className="in ta" rows={2} placeholder="Hypotheses, questions for supervision" value={note.privateText} onChange={(e) => edit((n) => { n.privateText = e.target.value; })} /></label></Card>
        </div>

        <aside className="c1 stack20">
          <section className="card tint"><span className="over">{tpl.name}</span><span className="lh f14">{tpl.when}</span></section>
          <Card title="Sign-off"><div className="kv2 bare"><span>Your signature</span><span>Pending</span></div><div className="kv2 bare"><span>Supervisor co-sign</span><b className="wt">Needed</b></div><div className="quiet">Finalized notes are locked. Later changes are added as dated addenda. <button className="lk" onClick={() => showVersions(ui, note, title)}>Version history</button></div></Card>
          <Card title="Share with guardians"><label className="srow first">Parent homework &amp; tips<input type="checkbox" checked={note.share} onChange={(e) => edit((n) => { n.share = e.target.checked; })} /></label><span className="sub">The clinical note itself is never shared.</span></Card>
        </aside>
      </div>
    </>
  );
}

export const showVersions = (ui, note, title) => ui.info({
  title: 'Version history', sub: title,
  body: note.versions.length ? <ul className="hist">{note.versions.map((v, i) => <li key={i}><span>{v.at}</span><span>{v.text} · {v.by}</span></li>)}</ul> : <p>No earlier versions recorded.</p>
});
