import { Link } from 'react-router-dom';
import { useRecord } from './Record';
import { uid } from '../../data/Store';
import { useActions } from '../../data/actions';
import { Bar, Card, Empty, KV, Pill, Table, useUI } from '../../components/ui';
import { TODAY, dm } from '../../lib/dates';

const lines = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);

export default function Plan() {
  const c = useRecord();
  const { plan } = c;
  const parent = c.guardians.find((g) => g.id === 'parent'); // the one who logs in to FirstSkill
  const act = useActions();
  const ui = useUI();
  const edit = (fn) => act.editClient(c.id, fn);

  const goalForm = (g) => ui.form({
    title: g ? 'Update goal' : 'Add goal', submit: g ? 'Save goal' : 'Add goal',
    fields: [
      { name: 'title', label: 'Goal', value: g?.title, required: true },
      { name: 'who', label: 'For', type: 'select', options: [['child', 'Client'], ['parent', 'Parent']], value: g?.who, half: true },
      { name: 'term', label: 'Term', type: 'select', options: ['Short-term', 'Long-term'], value: g?.term, half: true },
      { name: 'baseline', label: 'Baseline', value: g?.baseline, half: true }, { name: 'now', label: 'Now', value: g?.now, half: true },
      { name: 'target', label: 'Target', value: g?.target, half: true }, { name: 'by', label: 'Target by', value: g?.by, half: true },
      { name: 'pct', label: 'Progress %', type: 'number', min: 0, max: 100, value: g?.pct ?? 0, required: true, half: true },
      { name: 'state', label: 'Status', type: 'select', options: ['On track', 'Needs attention', 'Achieved'], value: g?.state, half: true },
      { name: 'measure', label: 'Measured by', value: g?.measure }
    ],
    onSubmit: (v) => { const next = { ...v, pct: Number(v.pct) }; edit((x) => { if (g) Object.assign(x.goals.find((y) => y.id === g.id), next); else x.goals.push({ id: uid(), ...next }); }); }
  });
  const activityForm = () => ui.form({
    title: 'Assign activity', submit: 'Assign',
    fields: [{ name: 'title', label: 'Activity', required: true }, { name: 'who', label: 'For', type: 'select', options: [c.name, ...c.guardians.map((g) => g.name)] }, { name: 'often', label: 'How often', type: 'select', options: ['Daily', 'Weekly', 'School days', 'Once'] }, { name: 'due', label: 'Due', type: 'date', min: TODAY, required: true }],
    onSubmit: (v) => { edit((x) => x.activities.push({ id: uid(), ...v, due: dm(v.due), done: 'Not started', tone: 'mute', feedback: '' })); }
  });
  const feedback = (a) => ui.form({
    title: a.title, sub: `For ${a.who}`, fields: [{ name: 'done', label: 'Progress', value: a.done, required: true }, { name: 'feedback', label: 'Feedback', type: 'textarea', value: a.feedback }],
    onSubmit: (v) => { edit((x) => { const y = x.activities.find((z) => z.id === a.id); if (v.done !== y.done) y.tone = 'good'; Object.assign(y, v); }); ui.toast('Feedback saved'); }
  });
  const revise = () => ui.form({
    title: 'Revise plan', sub: `Saves as version ${plan.version + 1} `, submit: 'Save new version',
    fields: [
      { name: 'formulation', label: 'Formulation', type: 'textarea', rows: 5, value: plan.formulation, required: true },
      { name: 'primary', label: 'Primary concern', value: plan.primary || c.concern }, { name: 'secondary', label: 'Secondary', value: plan.secondary },
      { name: 'approach', label: 'Approach (separate with commas)', value: plan.approach.join(', ') },
      { name: 'estimated', label: 'Estimated sessions', value: plan.estimated, half: true }, { name: 'frequency', label: 'Frequency', value: plan.frequency, half: true },
      { name: 'discharge', label: 'Discharge criteria (one per line)', type: 'textarea', value: plan.discharge.join('\n') }, { name: 'referral', label: 'Referral needs', value: plan.referral },
      { name: 'why', label: 'What changed', required: true }
    ],
    onSubmit: ({ why, approach, discharge, ...rest }) => { edit((x) => { Object.assign(x.plan, rest, { approach: approach.split(',').map((a) => a.trim()).filter(Boolean), discharge: lines(discharge), version: x.plan.version + 1, approved: `Saved ${dm(TODAY)} by ${act.me()}` }); x.plan.history.unshift([dm(TODAY), `Version ${x.plan.version}: ${why}`]); }); ui.toast('New version saved'); }
  });
  const history = () => ui.info({ title: 'Plan versions', body: plan.history.length ? <ul className="hist">{plan.history.map(([d, t], i) => <li key={i}><span>{d}</span><span>{t}</span></li>)}</ul> : <p>No earlier versions.</p> });
  const milestone = () => ui.form({ title: 'Add milestone', fields: [{ name: 'title', label: 'Milestone', required: true }, { name: 'when', label: 'When', placeholder: 'e.g. 4 Jan', required: true }], onSubmit: (v) => { edit((x) => x.plan.milestones.push({ id: uid(), ...v, done: false })); } });

  return (
    <>
      <div className="page-hd"><div><h2 className="f20">Treatment plan · version {plan.version}</h2><span className="small muted">{[plan.approved || 'Not written yet', plan.review && `next review ${plan.review}`].filter(Boolean).join(' · ')}</span></div><button className="btn" onClick={history}>Version history</button><button className="btn pri" onClick={revise}>Revise plan</button></div>
      {parent && <div className="small muted">{parent.access.summaries ? `${parent.name} sees these goals and activities on FirstSkill. Baselines, measures and feedback are not shown.` : `${parent.name} can't see these goals and activities on FirstSkill yet.`} <Link to="../family">{parent.access.summaries ? 'Change access' : 'Switch on sharing'}</Link></div>}
      <div className="cols">
        <div className="c2w stack20">
          <Card title="Goals" action={<button className="btn" onClick={() => goalForm(null)}>+ Add goal</button>}>
            {c.goals.length === 0 && <Empty>No goals yet.</Empty>}
            {c.goals.map((g) => (
              <div key={g.id} className="goal"><div className="hd"><b className="f15">{g.title}</b><div className="wrap8"><Pill tone={g.who === 'parent' ? 'lock' : 'mute'}>{g.term} · {g.who === 'parent' ? 'parent' : 'client'}</Pill><Pill tone={g.state === 'Needs attention' ? 'warn' : 'good'}>{g.state}</Pill><button className="lk" onClick={() => goalForm(g)}>Update</button></div></div>
                <div className="nums3"><span>Baseline<b>{g.baseline || '—'}</b></span><span>Now<b>{g.now || '—'}</b></span><span>Target{g.by && ` by ${g.by}`}<b>{g.target || '—'}</b></span></div><Bar pct={g.pct} tone={g.who === 'parent' ? 'purple' : ''} />{g.measure && <span className="sub">Measured by: {g.measure}</span>}</div>
            ))}
          </Card>
          <Card title="Activities & homework" flush action={<button className="btn" onClick={activityForm}>+ Assign activity</button>}>
            {c.activities.length === 0 ? <Empty>No activities yet.</Empty> : <Table head={['Activity', 'For', 'How often', 'Due', 'Done', ['Actions', 'vh']]}>{c.activities.map((a) => <tr key={a.id}><td>{a.title}{(a.feedback || a.sub) && <div className="tiny muted">{a.feedback || a.sub}</div>}</td><td>{a.who}</td><td>{a.often}</td><td>{a.due}</td><td className={{ good: 'ok', warn: 'wt' }[a.tone] || 'muted'}>{a.done}</td><td><button className="lk" onClick={() => feedback(a)}>Give feedback</button></td></tr>)}</Table>}
          </Card>
        </div>
        <aside className="c1 stack20">
          <Card title="Formulation"><p className="f14 lh">{plan.formulation || <span className="muted">Not written yet. Use Revise plan.</span>}</p><div className="kvs"><KV k="Primary concern">{plan.primary || c.concern}</KV><KV k="Secondary">{plan.secondary}</KV></div></Card>
          <Card title="Approach & sessions">{plan.approach.length > 0 && <div className="wrap8">{plan.approach.map((a) => <Pill key={a} tone="good">{a}</Pill>)}</div>}<div className="kvs"><KV k="Estimated sessions">{plan.estimated}</KV><KV k="Frequency">{plan.frequency}</KV>{plan.mix && <KV k="Mix">{plan.mix}</KV>}</div></Card>
          <Card title="Milestones" action={<button className="lk" onClick={milestone}>+ Add</button>}>
            {plan.milestones.length === 0 && <Empty>No milestones yet.</Empty>}
            {plan.milestones.map((m) => <label key={m.id} className="check"><input type="checkbox" checked={m.done} onChange={(e) => edit((x) => { x.plan.milestones.find((y) => y.id === m.id).done = e.target.checked; })} /><span>{m.title}<div className="tiny muted">{m.when}{m.done && ' · done'}</div></span></label>)}
          </Card>
          <Card title="Discharge criteria">{plan.discharge.length === 0 ? <Empty>Not set yet.</Empty> : <ul className="bul">{plan.discharge.map((d) => <li key={d}>{d}</li>)}</ul>}<div className="kvs"><KV k="Referral needs">{plan.referral}</KV></div></Card>
        </aside>
      </div>
    </>
  );
}
