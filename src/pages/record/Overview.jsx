import { Link } from 'react-router-dom';
import { useRecord } from './Record';
import { useStore } from '../../data/Store';
import { useActions } from '../../data/actions';
import { Bar, Card, Empty, Pill, useUI } from '../../components/ui';
import { TODAY, dayOrToday, dm } from '../../lib/dates';
import { KIND, clientSessions, nextSession, progressText } from '../../data/selectors';

const LETTER = { child: 'C', parent: 'P', joint: 'J', individual: 'I', assessment: 'A' };

export default function Overview() {
  const c = useRecord();
  const { state } = useStore();
  const act = useActions();
  const ui = useUI();
  const next = nextSession(state, c.id);
  const sessions = clientSessions(state, c.id).filter((s) => s.status !== 'cancelled');
  const kinds = [...new Set(sessions.map((s) => s.kind))];

  const editPrep = () => ui.form({
    title: 'Session preparation', fields: [{ name: 'last', label: 'Last time', type: 'textarea', rows: 3, value: c.prep.last }, { name: 'aim', label: 'Next aim', type: 'textarea', rows: 3, value: c.prep.aim }],
    onSubmit: (v) => act.editClient(c.id, (x) => { x.prep.last = v.last; x.prep.aim = v.aim; })
  });
  const refer = () => ui.form({
    title: 'Refer or transfer', sub: c.name, submit: 'Record referral',
    fields: [{ name: 'type', label: 'Type', type: 'select', options: ['Referral to another professional', 'Transfer to another counsellor'] }, { name: 'to', label: 'To', required: true }, { name: 'why', label: 'Reason', type: 'textarea', required: true }],
    onSubmit: (v) => { act.editClient(c.id, (x) => { x.plan.referral = `${v.type}: ${v.to}. ${v.why}`; x.changes.unshift({ date: dm(TODAY), text: `${v.type}: ${v.to} (${v.why}).` }); }); ui.toast('Referral recorded in the plan'); }
  });
  const discharge = () => ui.form({
    title: `Discharge ${c.name}?`, sub: 'Upcoming sessions are cancelled and the record moves to Closed', submit: 'Discharge', danger: true,
    fields: [{ name: 'why', label: 'Reason and summary', type: 'textarea', required: true }],
    onSubmit: (v) => { act.editClient(c.id, (x, d) => { x.status = 'closed'; x.state = 'Closed'; x.changes.unshift({ date: dm(TODAY), text: `Discharged. ${v.why}` }); d.sessions.forEach((s) => { if (s.clientId === c.id && s.status === 'scheduled') s.status = 'cancelled'; }); d.requests = d.requests.filter((q) => d.sessions.find((s) => s.id === q.sessionId)?.status === 'scheduled'); d.packages.forEach((p) => { if (p.clientId === c.id && p.slots) { p.slots = null; p.status = 'scheduled'; } }); }); ui.toast('Client discharged'); }
  });
  const reopen = () => { act.editClient(c.id, (x) => { x.status = 'active'; x.state = 'Active'; x.changes.unshift({ date: dm(TODAY), text: 'Record reopened.' }); }); ui.toast('Record reopened'); };

  return (
    <div className="cols">
      <div className="c2w stack20">
        <Card className="hi" title={next?.date === TODAY ? "Before today's session" : 'Before the next session'} action={<span className="small muted">{next ? `${progressText(state, next)} · ${KIND[next.kind].toLowerCase()} · ${dayOrToday(next.date)} ${next.time}` : 'No session booked'}</span>}>
          <div className="g2 f14 lh"><div><div className="lbl">Last time</div>{c.prep.last || <span className="muted">Nothing recorded yet</span>}</div><div><div className="lbl">Next aim</div>{c.prep.aim || <span className="muted">Nothing recorded yet</span>}</div></div>
          <div className="wrap8">{c.prep.chips.map(([tone, t]) => <Pill key={t} tone={tone}>{t}</Pill>)}<button className="lk" onClick={editPrep}>Edit</button></div>
        </Card>
        <Card title={`Session plan${c.pkg ? ` · ${c.pkg.total}-session package` : ''}`} action={<Link to="schedule" className="strong f14">All sessions</Link>}>
          {c.pkg?.base > 0 && <span className="small muted">{c.pkg.base} earlier session{c.pkg.base > 1 ? 's' : ''} completed</span>}
          {sessions.length === 0 && <Empty>No sessions yet.</Empty>}
          <div className="plan-grid">{sessions.map((s) => <div key={s.id} className={s.status !== 'scheduled' ? 'done' : s.id === next?.id ? 'cur' : ''}><b>{s.n ? `${s.n} · ` : ''}{LETTER[s.kind]}</b>{s.date === TODAY ? 'Today' : dm(s.date)}{s.status === 'done' ? ' ✓' : s.status === 'noshow' ? ' no-show' : ''}</div>)}</div>
          <div className="hd small muted2"><span>{kinds.map((k) => `${LETTER[k]} ${KIND[k].toLowerCase()}`).join(' · ')}{c.pkg && (c.pkg.paid ? ' · paid in full' : ' · payment pending')}</span><div className="wrap8"><button className="btn" onClick={() => act.pickAndMove(c.id)}>Move a session</button><button className="btn" onClick={() => act.addSessions(c.id)}>Add sessions</button></div></div>
        </Card>
        <Card title="Goals" action={<Link to="plan" className="strong f14">Plan &amp; goals</Link>}>
          {c.goals.length === 0 && <Empty>No goals yet.</Empty>}
          {c.goals.map((g) => <div key={g.id} className="stack6"><div className="kv2 bare dark"><span>{g.who === 'parent' ? 'Parent: ' : ''}{g.title}</span><b>{g.pct}%</b></div><Bar pct={g.pct} tone={g.who === 'parent' ? 'purple' : ''} /></div>)}
        </Card>
      </div>
      <aside className="c1 stack20">
        {(c.guardians.length > 0 || c.age < 18) && <Card title="Guardians">
          {c.guardians.length === 0 && <Empty>No guardian linked. <Link to="family">Link one</Link></Empty>}
          {c.guardians.map((g) => <div key={g.id} className="f14"><strong>{g.name}</strong> · {g.relation.toLowerCase()}{g.verified ? ' · verified' : ' · not verified'}<div className="sub">Sees {[g.access.schedule && 'schedule', g.access.summaries && 'shared summaries', g.access.assessments && 'assessment results'].filter(Boolean).join(' and ') || 'nothing yet'}</div></div>)}
          <div className="quiet">{c.name.split(' ')[0]}'s session notes stay private from guardians.</div>
        </Card>}
        <Card title="Risk" action={<Pill tone={{ Low: 'good', Medium: 'warn', High: 'bad' }[c.risk.level] || 'mute'}>{c.risk.level}</Pill>}>
          <div className="kv2 bare"><span>Last reviewed</span><span>{c.risk.reviewed || 'Never'}</span></div><div className="kv2 bare"><span>Emergency contact</span><span>{c.guardians[0]?.name || 'Not recorded'}</span></div>
          <button className="btn red" onClick={() => act.raiseConcern(c.id)}>Raise a concern</button>
        </Card>
        <Card title="Case actions">{c.status === 'active' ? <><button className="lk tall" onClick={refer}>Refer or transfer</button><button className="lk tall" onClick={discharge}>Discharge</button></> : <button className="lk tall" onClick={reopen}>Reopen record</button>}</Card>
      </aside>
    </div>
  );
}
