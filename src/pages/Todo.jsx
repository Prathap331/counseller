import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../data/Store';
import { useActions } from '../data/actions';
import { Card, Empty, Pill, useUI } from '../components/ui';
import { LONG_DAYS, TODAY, dm, wdm, weekday } from '../lib/dates';
import { clientOf, draftsOf, openNotes, sessionLabel } from '../data/selectors';

const TONE = { Overdue: 'bad', Today: 'warn', 'Co-sign': 'mute' };

export default function Todo() {
  const { state, update } = useStore();
  const act = useActions();
  const ui = useUI();
  const navigate = useNavigate();
  const notes = openNotes(state);
  const drafts = draftsOf(state);
  const follow = state.followups.filter((f) => !f.done);
  const finish = (id) => { update((d) => { d.followups.find((f) => f.id === id).done = true; }); ui.toast('Follow-up completed'); };

  return (
    <div className="narrow">
      <div><h1>To-do</h1><span className="muted">Created automatically from your sessions, requests and packages</span></div>
      <Card title={<>Session notes to finish <span className="red-t">{notes.length}</span></>} action={<span className="small muted">Due within 24 h of the session</span>}>
        {notes.length === 0 && <Empty>All notes are finished.</Empty>}
        {notes.map((o) => (
          <div key={o.id} className="item">
            <Pill tone={TONE[o.tag]}>{o.tag}</Pill>
            <div className="grow">{o.session ? sessionLabel(state, o.session) : o.client.name} · {o.title}{o.tag === 'Co-sign' && ' note returned by supervisor'}
              <div className="sub">{o.tag === 'Co-sign' ? '1 comment to address' : `${o.date === TODAY ? 'Today' : dm(o.date)}${o.time ? ` ${o.time}` : ''} · ${o.note ? 'draft started' : 'not started'}`}</div></div>
            {o.note
              ? <button className={o.tag === 'Co-sign' ? 'btn' : 'btn pri'} onClick={() => act.openNote(o.note)}>{o.tag === 'Co-sign' ? 'Open note' : 'Continue draft'}</button>
              : <button className="btn pri" onClick={() => act.writeNote(o.session)}>Write note</button>}
          </div>
        ))}
      </Card>
      <Card title="Requests">
        {state.requests.length === 0 && <Empty>No open requests.</Empty>}
        {state.requests.map((q) => {
          const s = state.sessions.find((x) => x.id === q.sessionId);
          return <div key={q.id} className="item"><div className="grow">{sessionLabel(state, s)} asks to move {wdm(s.date)}, {s.time} → {wdm(q.toDate)}, {q.toTime}<div className="sub">Reason: {q.reason}</div></div><button className="btn pri" onClick={() => act.approveRequest(q)}>Approve</button><button className="btn" onClick={() => act.declineRequest(q)}>Decline</button></div>;
        })}
      </Card>
      <Card title="Package schedules to confirm">
        {drafts.length === 0 && <Empty>Nothing to confirm.</Empty>}
        {drafts.map((p) => <div key={p.id} className="item"><div className="grow">{clientOf(state, p.clientId).name} · {p.slots.length} sessions, {LONG_DAYS[weekday(p.slots[0].date)]}s {p.slots[0].time}<div className="sub">Auto-drafted from the package · {p.slots.filter((s) => s.moved).length} changed</div></div><Link to="/calendar" className="btn pri">Review &amp; confirm</Link></div>)}
      </Card>
      <Card title="Follow-ups">
        {follow.length === 0 && <Empty>No follow-ups.</Empty>}
        {follow.map((f) => <div key={f.id} className="item"><div className="grow">{f.title}<div className="sub">{f.due}</div></div><button className="btn" onClick={() => navigate(`/clients/${f.clientId}/${f.tab}`)}>{f.action === 'Remind' ? 'Open' : f.action}</button>{!f.safety && <button className="btn" onClick={() => finish(f.id)}>Done</button>}</div>)}
      </Card>
    </div>
  );
}
