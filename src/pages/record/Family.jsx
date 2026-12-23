import { useRef } from 'react';
import { useRecord } from './Record';
import { uid } from '../../data/Store';
import { useActions } from '../../data/actions';
import { useAuth } from '../../auth/AuthProvider';
import { MAX_FILE, openDocument, removeDocument, uploadDocument } from '../../lib/files';
import { Card, Empty, Pill, Table, useUI } from '../../components/ui';
import { TODAY, dm } from '../../lib/dates';

const ACCESS = [['schedule', 'Schedule & join links'], ['summaries', 'Goals, homework & shared summaries'], ['assessments', 'Assessment results']];

export default function Family() {
  const c = useRecord();
  const act = useActions();
  const { user } = useAuth();
  const ui = useUI();
  const file = useRef(null);
  const first = c.name.split(' ')[0];
  const edit = (fn) => act.editClient(c.id, fn);

  const link = () => ui.form({
    title: 'Link a guardian', submit: 'Link guardian', sub: 'Access starts switched off',
    fields: [{ name: 'name', label: 'Full name', required: true }, { name: 'relation', label: 'Relation', type: 'select', options: ['Mother', 'Father', 'Grandparent', 'Legal guardian'] }, { name: 'phone', label: 'Phone', type: 'tel' }],
    onSubmit: (v) => { edit((x) => x.guardians.push({ id: uid(), ...v, role: x.guardians.length ? 'guardian' : 'primary guardian', verified: false, access: { schedule: false, messages: false, summaries: false, assessments: false } })); }
  });
  const consent = () => ui.form({
    title: 'Request new consent', submit: 'Record request', fields: [{ name: 'title', label: 'Consent for', required: true }, { name: 'by', label: 'From', type: 'select', options: [...c.guardians.map((g) => g.name), c.name] }],
    onSubmit: (v) => { edit((x) => x.consents.push({ id: uid(), ...v, date: '—', status: 'Requested' })); ui.toast('Request recorded. Email delivery is not connected yet.'); }
  });
  const setConsent = (k) => ui.form({
    title: k.title, sub: `${k.by} · ${k.status}`, fields: [{ name: 'by', label: 'Given by', value: k.by === '—' ? '' : k.by, required: true }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Recorded', 'Requested', 'Not given', 'Withdrawn'], value: k.status }],
    onSubmit: (v) => edit((x) => { Object.assign(x.consents.find((y) => y.id === k.id), v, { date: dm(TODAY) }); })
  });
  const observe = () => ui.form({ title: 'Add parent observation', fields: [{ name: 'by', label: 'From', type: 'select', options: [...c.guardians.map((g) => g.name), 'Other'] }, { name: 'text', label: 'Observation', type: 'textarea', required: true }], onSubmit: (v) => { edit((x) => x.observations.unshift({ id: uid(), meta: `${dm(TODAY)} · ${v.by}`, text: v.text })); } });
  const upload = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > MAX_FILE) { ui.toast('Choose a file up to 10 MB.'); return; }
    ui.toast('Uploading…');
    try {
      const path = await uploadDocument(user.id, c.id, f);
      edit((x) => x.documents.push({ id: uid(), name: f.name, when: dm(TODAY), path }));
      ui.toast('Document uploaded');
    } catch (err) { ui.toast(`Upload failed. ${err.message}`); }
  };

  return (
    <>
      <div className="cols stretch">
        {c.guardians.length === 0 && <Card className="c1"><Empty>No guardians linked.</Empty></Card>}
        {c.guardians.map((g) => (
          <Card key={g.id} className="c1" title={<>{g.name}<div className="sub">{[g.relation, g.role, g.phone].filter(Boolean).join(' · ')}</div></>} action={<Pill tone={g.verified ? 'good' : 'warn'}>{g.verified ? 'ID verified' : 'Not verified'}</Pill>}>
            <div><div className="lbl">What they can see</div>{ACCESS.map(([k, l]) => <label key={k} className="srow sm">{l}<input type="checkbox" checked={g.access[k]} onChange={(e) => edit((x) => { x.guardians.find((y) => y.id === g.id).access[k] = e.target.checked; })} /></label>)}<div className="srow sm muted">{first}'s session notes<b className="small">Never shared</b></div></div>
          </Card>
        ))}
      </div>
      <div className="wrap10"><button className="btn" onClick={link}>+ Link another guardian</button><span className="small muted">Review guardian access when {first} turns 18.</span></div>
      <div className="cols">
        <Card className="c2w" title="Consent records" flush action={<button className="btn" onClick={consent}>Request new consent</button>}>
          {c.consents.length === 0 ? <Empty>No consents recorded.</Empty> : <Table head={['Consent', 'Given by', 'Date', 'Status', ['Actions', 'vh']]} min={560}>{c.consents.map((k) => <tr key={k.id}><td>{k.title}</td><td>{k.by}</td><td>{k.date}</td><td className={['Active', 'Recorded'].includes(k.status) ? 'ok' : k.status === 'Requested' ? 'wt' : 'muted'}>{k.status}</td><td><button className="lk" onClick={() => setConsent(k)}>Update</button></td></tr>)}</Table>}
          <div className="foot">Guardians can withdraw consent at any time. Record it here and switch off the matching access.</div>
        </Card>
        <aside className="c1 stack20">
          <Card title="Parent observations" action={<button className="lk" onClick={observe}>+ Add</button>}>{c.observations.length === 0 && <Empty>None yet.</Empty>}{c.observations.map((o) => <div key={o.id} className="f14 lh"><div className="tiny muted">{o.meta}</div>{o.text}</div>)}</Card>
          <Card title="Documents">
            {c.documents.length === 0 && <Empty>None yet.</Empty>}
            {c.documents.map((d) => <div key={d.id} className="kv2 bare dark"><button className="lk" onClick={() => openDocument(d.path, d.name).catch((err) => ui.toast(err.message))}>{d.name}</button><span className="wrap8"><span className="muted">{d.when}</span><button className="lk" aria-label={`Remove ${d.name}`} onClick={() => { edit((x) => { x.documents = x.documents.filter((y) => y.id !== d.id); }); removeDocument(d.path); }}>Remove</button></span></div>)}
            <input ref={file} type="file" hidden onChange={upload} /><button className="btn" onClick={() => file.current.click()}>Upload document</button>
          </Card>
        </aside>
      </div>
    </>
  );
}
