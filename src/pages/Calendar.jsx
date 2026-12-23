import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../data/Store';
import { useActions } from '../data/actions';
import { Card, Dialog, Empty, Pill } from '../components/ui';
import { PackageActions, RequestActions, Segments } from '../components/shared';
import { LONG_MONTHS, TODAY, addDays, longDate, mins, mondayOf, parse, wd, wdm } from '../lib/dates';
import { KIND, clientOf, draftsOf, endTime, hasMoveRequest, hoursOn, live, progressText, sessionLabel } from '../data/selectors';

const HOUR = 56;

function rangeLabel(a, b) {
  const [x, y] = [parse(a), parse(b)];
  const end = `${y.getDate()} ${LONG_MONTHS[y.getMonth()]} ${y.getFullYear()}`;
  if (x.getMonth() === y.getMonth()) return `${x.getDate()} – ${end}`;
  return `${x.getDate()} ${LONG_MONTHS[x.getMonth()]}${x.getFullYear() !== y.getFullYear() ? ` ${x.getFullYear()}` : ''} – ${end}`;
}

function SessionDialog({ s, onClose }) {
  const { state } = useStore();
  const act = useActions();
  const c = clientOf(state, s.clientId);
  const then = (fn) => () => { onClose(); fn(); };
  return (
    <Dialog title={sessionLabel(state, s)} sub={`${wdm(s.date)}, ${s.time}–${endTime(s)} · ${KIND[s.kind]} · ${progressText(state, s)}`} onClose={onClose}>
      <div className="wrap8">
        <Link className="btn" to={`/clients/${c.id}`}>Open record</Link>
        {s.status === 'scheduled' && s.date <= TODAY && <button className="btn" onClick={then(() => act.closeSession(s))}>Mark attendance</button>}
        {s.status === 'scheduled' && <><button className="btn" onClick={() => act.copyJoinLink(s)}>Copy join link</button><button className="btn" onClick={then(() => act.moveSession(s))}>Move</button><button className="btn red" onClick={then(() => act.cancelSession(s))}>Cancel session</button></>}
        {s.status === 'done' && <button className="btn pri" onClick={() => act.writeNote(s)}>Session note</button>}
      </div>
      <div className="dlg-act"><button className="btn" onClick={onClose}>Close</button>{s.status === 'scheduled' && s.date === TODAY && <Link className="btn pri" to={`/session/${s.id}`}>Join</Link>}</div>
    </Dialog>
  );
}

export default function Calendar() {
  const { state } = useStore();
  const act = useActions();
  const [cursor, setCursor] = useState(TODAY);
  const [view, setView] = useState('week');
  const [picked, setPicked] = useState(null);
  const monday = mondayOf(cursor);
  const onDay = (d) => state.sessions.filter((s) => s.date === d && live(s));
  // Sunday, and hours before 08:00 or after 19:00, appear only when something is booked then.
  const days = view === 'day' ? [cursor] : Array.from({ length: onDay(addDays(monday, 6)).length ? 7 : 6 }, (_, i) => addDays(monday, i));
  const shown = days.flatMap(onDay);
  const START = Math.min(8, ...shown.map((s) => Math.floor(mins(s.time) / 60)));
  const END = Math.max(19, ...shown.map((s) => Math.ceil((mins(s.time) + s.dur) / 60)));
  const HOURS = Array.from({ length: END - START }, (_, i) => START + i);
  const DAY_END = END * 60;
  const top = (t) => ((mins(t) - START * 60) / 60) * HOUR + 2;
  const step = view === 'day' ? 1 : 7;
  const next = state.sessions.filter((s) => s.date === TODAY && s.status === 'scheduled').sort((a, b) => a.time.localeCompare(b.time))[0];
  const grid = { gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` };

  const status = (s) => {
    if (s.status === 'done') return `${progressText(state, s)} · Done`;
    if (s.status === 'noshow') return 'No-show';
    if (hasMoveRequest(state, s.id)) return 'Move requested';
    if (s.urgent) return 'Urgent review';
    return `${KIND[s.kind]} · ${s.dur === 50 ? progressText(state, s).replace('Session ', '').replace(' of ', '/') : `${s.dur} min`}`;
  };
  const tone = (s) => (hasMoveRequest(state, s.id) ? 'assessment asked' : s.urgent ? 'urgent' : s === next ? 'now' : s.kind);

  return (
    <>
      <header className="page-hd">
        <h1>Calendar</h1>
        <span className="sync"><span className={state.settings.gcal ? 'dot on' : 'dot'} />Google Calendar {state.settings.gcal ? 'on' : 'off'} · <Link to="/settings#calendar" className="strong">Manage</Link></span>
        <Link to="/settings#calendar" className="btn">Availability</Link>
        <button className="btn pri" onClick={() => act.newAppointment({ date: cursor < TODAY ? TODAY : cursor })}>+ New appointment</button>
      </header>
      <div className="wrap10">
        <button className="btn sq" aria-label={`Previous ${view}`} onClick={() => setCursor(addDays(cursor, -step))}>‹</button>
        <button className="btn" onClick={() => setCursor(TODAY)}>Today</button>
        <button className="btn sq" aria-label={`Next ${view}`} onClick={() => setCursor(addDays(cursor, step))}>›</button>
        <span className="range">{view === 'day' ? longDate(cursor) : rangeLabel(days[0], days.at(-1))}</span>
        <Segments label="View" items={[['day', 'Day'], ['week', 'Week']]} value={view} onChange={setView} />
      </div>

      <div className="cols">
        <section aria-label={view === 'day' ? 'Day view' : 'Week view'} className="cal c3">
          <div className="scroll">
            <div style={{ minWidth: view === 'day' ? 0 : 720 }}>
              <div className="cal-hd" style={grid}><span />
                {days.map((d) => <button key={d} className={d === TODAY ? 'today' : ''} onClick={() => { setCursor(d); setView('day'); }}>{wd(d)}{state.settings.leave.includes(d) ? ' · Leave' : ''}</button>)}
              </div>
              <div className="cal-body" style={grid}>
                <div className="hrs">{HOURS.map((h) => <span key={h}>{String(h).padStart(2, '0')}:00</span>)}</div>
                {days.map((d) => {
                  const hours = hoursOn(state, d);
                  const off = state.settings.leave.includes(d) || !hours;
                  return (
                    <div key={d} className={off ? 'day off' : 'day'}>
                      {!off && mins(hours[1]) < DAY_END && <div className="ev gb" style={{ top: top(hours[1]), height: ((DAY_END - mins(hours[1])) / 60) * HOUR - 2 }}>Outside hours</div>}
                      {state.settings.gcal && state.busy.filter((b) => b.date === d && mins(b.time) + b.dur > START * 60 && mins(b.time) < DAY_END).map((b) => ({ ...b, from: Math.max(mins(b.time), START * 60), to: Math.min(mins(b.time) + b.dur, DAY_END) })).map((b) => <div key={b.time} className="ev gb" style={{ top: ((b.from - START * 60) / 60) * HOUR + 2, height: ((b.to - b.from) / 60) * HOUR - 2 }}>{b.label}</div>)}
                      {onDay(d).map((s) => (
                        <button key={s.id} className={`ev ${tone(s)}`} style={{ top: top(s.time), height: (s.dur / 60) * HOUR + 1 }} onClick={() => setPicked(s)}>
                          <b>{s.time} {sessionLabel(state, s)}</b><br />{status(s)}
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="legend">
            {Object.entries(KIND).map(([k, label]) => <span key={k}><i className={k} />{label}</span>)}
            <span><i className="gb" />Busy in Google Calendar</span>
          </div>
        </section>

        <aside className="c1 stack18">
          {draftsOf(state).map((p) => (
            <Card key={p.id} className="hi" title="Package schedule to confirm" action={<Pill tone="good">Auto-drafted</Pill>}>
              <div><strong>{clientOf(state, p.clientId).name}</strong> · {p.slots.length} sessions · weekly<br /><span className="muted2">{p.name}</span></div>
              <div className="slots">
                {p.slots.map((s) => <div key={s.n} className={s.moved ? 'wt' : ''}><span>{s.n} · {wdm(s.date)}</span><span>{s.time}{s.moved && ` · ${s.moved}`}</span></div>)}
              </div>
              <div className="quiet">On confirm, the sessions are added to your calendar and shown to the parent.</div>
              <PackageActions p={p} />
            </Card>
          ))}
          <Card title="Requests">
            {state.requests.length === 0 && <Empty>No open requests.</Empty>}
            {state.requests.map((q) => {
              const s = state.sessions.find((x) => x.id === q.sessionId);
              return <div key={q.id} className="stack10"><div><strong>{sessionLabel(state, s)}</strong> · move {wdm(s.date)}, {s.time} → {wdm(q.toDate)}, {q.toTime}<div className="sub">Reason: {q.reason}</div></div><RequestActions q={q} /></div>;
            })}
          </Card>
        </aside>
      </div>
      {picked && <SessionDialog s={picked} onClose={() => setPicked(null)} />}
    </>
  );
}
