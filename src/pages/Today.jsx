import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../data/Store';
import { useActions } from '../data/actions';
import { Card, Empty, Icon, Pill } from '../components/ui';
import { PackageActions, RequestActions } from '../components/shared';
import { TODAY, addDays, dm, longDate, mondayOf, wdm } from '../lib/dates';
import { shortName } from '../data/seed';
import { byTime, clientOf, live, noteFor, openNotes, progressText, rupees, sessionLabel, todoCount } from '../data/selectors';

const Stat = ({ label, value, sub, good }) => <div className="card stat"><span>{label}</span><b>{value}</b><small className={good ? 'ok' : ''}>{sub}</small></div>;

export default function Today() {
  const { state } = useStore();
  const act = useActions();
  const navigate = useNavigate();
  const { stats } = state;
  const today = state.sessions.filter((s) => s.date === TODAY && live(s)).sort(byTime);
  const next = today.find((s) => s.status === 'scheduled');
  const notes = openNotes(state).length;
  const alert = state.followups.find((f) => f.safety && !f.done);
  const monday = mondayOf(TODAY);
  const week = state.sessions.filter((s) => live(s) && s.date >= monday && s.date <= addDays(monday, 6)).length;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <header className="page-hd">
        <div><h1>{greeting}, {shortName(state.profile.name)}</h1><span className="sub15">{longDate(TODAY)} · {today.length} sessions today · {notes} notes to finish</span></div>
        <button className="btn" onClick={() => act.newAppointment()}>+ New appointment</button>
        {next && <Link className="btn pri" to={`/session/${next.id}`}><Icon name="video" size={16} />Join {next.time} · {clientOf(state, next.clientId).name}</Link>}
      </header>

      {alert && (
        <section aria-label="Safety alert" className="alert">
          <Icon name="alert" size={20} />
          <div><strong>Safety follow-up due today</strong> for {alert.clientId}. Acknowledge before your next session.</div>
          <button className="btn danger" onClick={() => navigate(`/clients/${alert.clientId}/risk`)}>Review</button>
        </section>
      )}

      <section aria-label="Practice overview" className="stack10">
        <div className="hd"><h2>Your practice · December</h2><span className="small muted">Month to date</span></div>
        <div className="stats">
          <Stat label="Sessions done" value={stats.doneBefore + today.filter((s) => s.status === 'done').length} sub={stats.vsLast} good />
          <Stat label="Booked this week" value={week} sub={`${week} of ${stats.slots} slots · ${Math.round((week / stats.slots) * 100)}% full`} />
          <Stat label="New clients" value={stats.newClients} sub={`${stats.newSessions} sessions with them`} />
          <Stat label="Active clients" value={state.clients.filter((c) => c.status === 'active').length} sub={`${stats.finishing} finishing packages`} />
          <Stat label="Attendance" value={stats.attendance} sub={stats.attendanceSub} />
          <Stat label="Packages renewed" value={stats.renewed} sub={`of ${stats.renewedOf} that ended`} />
        </div>
      </section>

      <div className="cols">
        <Card className="c3 sessions" title="Today's sessions" action={<Link to="/calendar" className="strong">Calendar</Link>}>
          {today.length === 0 && <Empty>No sessions today.</Empty>}
          {today.map((s) => {
            const c = clientOf(state, s.clientId);
            const over = s.status !== 'scheduled';
            const written = noteFor(state, s.id);
            return (
              <div key={s.id} className={`ses ${over ? 'past' : ''} ${s === next ? 'next' : ''}`}>
                <span className="ses-t">{s.time}</span>
                <div className="grow">
                  <Link to={`/clients/${c.id}`} className="name">{sessionLabel(state, s)}</Link> {c.isNew && <Pill tone="info">New</Pill>}
                  <div className="sub">{s.kind === 'joint' ? 'Joint child-parent' : s.kind === 'parent' ? `Parent counselling · for ${c.id}` : c.service} · {progressText(state, s)}{s.waiting && !over && <> · <span className="wait">in waiting room</span></>}</div>
                </div>
                {over
                  ? <><span className={s.status === 'done' ? 'ok small' : 'wt small'}>{s.status === 'done' ? 'Done' : 'No-show'}</span>{s.status === 'done' && <button className="btn w116" onClick={() => act.writeNote(s)}>{written ? 'Open note' : 'Write note'}</button>}</>
                  : <><Link className={s === next ? 'btn' : 'btn w116'} to={`/clients/${c.id}`}>Prepare</Link>{s === next && <Link className="btn pri w116" to={`/session/${s.id}`}>Join</Link>}</>}
              </div>
            );
          })}
        </Card>

        <div className="c2 stack22">
          <Card title={<>To-do <small className="muted">{todoCount(state)}</small></>}>
            <Link to="/todo" className="todo-row">Finish session notes<b>{notes}</b></Link>
            {state.requests.map((q) => {
              const s = state.sessions.find((x) => x.id === q.sessionId);
              return <div key={q.id} className="ruled stack10"><div>{sessionLabel(state, s)} asks to move {s.date === TODAY ? 'today' : wdm(s.date)} {s.time} → <strong>{wdm(q.toDate)}, {q.toTime}</strong></div><RequestActions q={q} /></div>;
            })}
          </Card>

          {state.drafts.map((p) => {
            const moved = p.slots.filter((s) => s.moved);
            return (
              <Card key={p.id} className="hi">
                <div><span className="over">New package</span> <span className="tiny muted">· bought {p.bought}</span></div>
                <div className="lh"><strong>{clientOf(state, p.clientId).name}</strong> bought {p.slots.length + 1} sessions. A weekly schedule has been drafted: <strong>Mondays {p.slots[0].time}</strong>, {dm(TODAY)} – {dm(p.slots[p.slots.length - 1].date)}.</div>
                <div className="small muted2">Checked against your availability and calendar.{moved.length > 0 && ` ${moved.length} changed: ${moved.map((s) => `${wdm(s.date)} (${s.moved})`).join(', ')}.`}</div>
                <PackageActions p={p} />
              </Card>
            );
          })}

          <Link to="/earnings" className="earned"><span>Earned this month</span><b>{rupees(state.earnings['2026-12'].earned)}</b></Link>
        </div>
      </div>
    </>
  );
}
