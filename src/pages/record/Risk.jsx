import { useAccessLog, useRecord } from './Record';
import { showAccessLog } from './Background';
import { useStore, uid } from '../../data/Store';
import { useActions } from '../../data/actions';
import { Card, Empty, Icon, KV, Table, useUI } from '../../components/ui';
import { TODAY, dm } from '../../lib/dates';
import { SUPERVISOR } from '../../data/seed';

const PLAN = [['signs', 'Warning signs'], ['coping', 'Coping steps'], ['people', 'People to contact'], ['numbers', 'Emergency numbers']];

export default function Risk() {
  const c = useRecord();
  const { risk } = c;
  const { state, update } = useStore();
  const act = useActions();
  const ui = useUI();
  useAccessLog(c, 'Risk & safety');
  const edit = (fn) => act.editClient(c.id, fn);
  const due = state.followups.filter((f) => f.clientId === c.id && f.safety && !f.done);

  const assess = () => ui.form({
    title: 'Risk assessment', sub: c.name, submit: 'Save assessment',
    fields: [{ name: 'type', label: 'Type', type: 'select', options: ['Scheduled review', 'New concern', 'Intake screening'] }, { name: 'level', label: 'Risk level, in your judgment', type: 'select', options: ['Low', 'Medium', 'High'], value: ['Low', 'Medium', 'High'].includes(risk.level) ? risk.level : 'Low' }, { name: 'text', label: 'Summary', type: 'textarea', required: true }],
    onSubmit: (v) => { edit((x) => { x.risk.level = v.level; x.risk.reviewed = dm(TODAY); x.risk.by = act.me(); x.risk.history.unshift({ id: uid(), date: dm(TODAY), ...v }); x.safety = v.level !== 'Low'; }); ui.toast('Assessment saved'); }
  });
  const escalate = (type) => ui.form({
    title: type, sub: `Recorded for ${SUPERVISOR}. This does not alert anyone yet, so phone them if it is urgent.`, submit: 'Record', danger: type === 'Urgent review',
    fields: [{ name: 'text', label: 'What do they need to know?', type: 'textarea', required: true }],
    onSubmit: (v) => { edit((x) => { x.risk.escalations.unshift({ id: uid(), date: dm(TODAY), type, text: v.text }); if (type === 'Urgent review') x.safety = true; }); ui.toast(`Recorded. Contact ${SUPERVISOR} directly.`); }
  });
  const incident = () => ui.form({ title: 'Incident report', submit: 'Save report', danger: true, fields: [{ name: 'type', label: 'Type', type: 'select', options: ['Incident', 'Mandatory report', 'Emergency referral'] }, { name: 'text', label: 'What happened, and what did you do?', type: 'textarea', rows: 6, required: true }], onSubmit: (v) => { edit((x) => x.risk.incidents.unshift({ id: uid(), date: dm(TODAY), ...v })); } });
  const safetyPlan = () => ui.form({ title: risk.safetyPlan ? 'Edit safety plan' : 'Create safety plan', fields: PLAN.map(([k, label]) => ({ name: k, label, type: 'textarea', rows: 2, value: risk.safetyPlan?.[k] || (k === 'numbers' ? '112' : ''), required: true })), onSubmit: (v) => { edit((x) => { x.risk.safetyPlan = v; }); } });
  const factor = (key, title) => ui.form({ title, fields: [{ name: 't', label: 'Factor', required: true }], onSubmit: (v) => { edit((x) => x.risk[key].push(v.t)); } });
  const acknowledge = () => { const ids = due.map((f) => f.id); update((d) => { d.followups.forEach((f) => { if (ids.includes(f.id)) f.done = true; }); }); ui.toast('Safety follow-up acknowledged'); };
  const show = (r) => ui.info({ title: r.type, sub: r.level ? `${r.date} · ${r.level}` : r.date, body: <p className="lh">{r.text}</p> });
  const count = (type) => risk.incidents.filter((i) => i.type === type).length || 'None';
  const log = [...risk.escalations, ...risk.incidents];

  return (
    <>
      <div className="note lock row-c gap10"><Icon name="lock" size={16} /><span>Restricted record for you and your supervisor. Every view is logged. <button className="lk" onClick={() => showAccessLog(ui, state, c)}>View log</button></span></div>
      {due.length > 0 && <section className="alert"><Icon name="alert" size={20} /><div><strong>Safety follow-up due today.</strong> Review this page, then acknowledge.</div><button className="btn danger" onClick={acknowledge}>Acknowledge</button></section>}
      <Card><div className="hd"><div><span className="small muted">Current risk level · set by clinician</span><div className="wrap10"><b className={`lvl ${risk.level}`}>{risk.level}</b><span className="small muted2">{risk.reviewed ? `Last assessed ${risk.reviewed} by ${risk.by}` : 'No assessment recorded'}</span></div></div>
        <div className="wrap8"><button className="btn pri" onClick={assess}>Start risk assessment</button><button className="btn" onClick={() => escalate('Escalation to supervisor')}>Escalate to supervisor</button><button className="btn red" onClick={() => escalate('Urgent review')}>Request urgent review</button></div></div></Card>
      <div className="cols">
        <div className="c2w stack20">
          <Card title="Risk assessment history" flush>{risk.history.length === 0 ? <Empty>No assessments yet.</Empty> : <Table head={['Date', 'Type', 'Level', 'Summary', ['Actions', 'vh']]}>{risk.history.map((r) => <tr key={r.id}><td className="nw">{r.date}</td><td>{r.type}</td><td className={r.level === 'Low' ? 'ok' : 'red-t'}>{r.level}</td><td>{r.text}</td><td><button className="lk" onClick={() => show(r)}>Open</button></td></tr>)}</Table>}</Card>
          <div className="g2 g20">{[['factors', 'Risk factors'], ['protective', 'Protective factors']].map(([k, t]) => <Card key={k} title={t} action={<button className="lk" onClick={() => factor(k, `Add ${t.toLowerCase().replace(/s$/, '')}`)}>+ Add</button>}>{risk[k].length === 0 ? <Empty>None recorded.</Empty> : <ul className="lines">{risk[k].map((f) => <li key={f}>{f}</li>)}</ul>}</Card>)}</div>
          <Card title="Safety plan" action={<button className="btn" onClick={safetyPlan}>{risk.safetyPlan ? 'Edit safety plan' : 'Create safety plan'}</button>}>{risk.safetyPlan ? <div className="kvs">{PLAN.map(([k, l]) => <KV key={k} k={l}>{risk.safetyPlan[k]}</KV>)}</div> : <span className="f14 muted2">No safety plan yet. It covers warning signs, coping steps, people to contact and emergency numbers.</span>}</Card>
        </div>
        <aside className="c1 stack20">
          <Card title="Emergency contacts">{c.guardians.length === 0 && <Empty>None recorded.</Empty>}{c.guardians.map((g) => <div key={g.id} className="kv2 bare dark"><span>{g.name} · {g.relation.toLowerCase()}</span><span className="muted">{g.phone || 'No number'}</span></div>)}<div className="kv2 bare dark"><span>Usual location</span><span className="muted">{c.background.personal?.City || 'Not recorded'}</span></div><span className="tiny muted">Confirm location at the start of a session if you are concerned.</span></Card>
          <Card title="Escalations & reports">
            <div className="kv2 bare dark"><span>Supervisor escalations</span><span>{risk.escalations.length || 'None'}</span></div>{[['Incident reports', 'Incident'], ['Mandatory reporting', 'Mandatory report'], ['Emergency referrals', 'Emergency referral']].map(([l, t]) => <div key={t} className="kv2 bare dark"><span>{l}</span><span>{count(t)}</span></div>)}
            {log.length > 0 && <ul className="hist">{log.map((r) => <li key={r.id}><span>{r.date}</span><button className="lk" onClick={() => show(r)}>{r.type}</button></li>)}</ul>}
            <button className="btn red" onClick={incident}>Create incident report</button>
          </Card>
        </aside>
      </div>
    </>
  );
}
