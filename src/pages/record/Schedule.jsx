import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useRecord } from './Record';
import { useStore } from '../../data/Store';
import { useActions } from '../../data/actions';
import { Bar, Card, Empty, Pill, Table } from '../../components/ui';
import { TODAY, dayOrToday } from '../../lib/dates';
import { KIND, clientSessions, doneCount, noteFor, payText, rupees } from '../../data/selectors';
import { NOTE_STATUS } from './Notes';

const RECENT = 4;

export default function Schedule() {
  const c = useRecord();
  const { state } = useStore();
  const act = useActions();
  const [all, setAll] = useState(false);
  const list = clientSessions(state, c.id);
  const past = list.filter((s) => s.status !== 'scheduled' && s.date < TODAY);
  const hidden = all ? 0 : Math.max(0, past.length - RECENT);
  const rows = list.filter((s) => !past.slice(0, hidden).includes(s));
  const done = doneCount(state, c);
  const paid = (s) => { const k = s.n && state.packages.find((x) => x.id === s.pkgId); return k ? payText(k) : s.bookedBy === 'parent' ? 'Booked by parent' : 'Not in package'; };
  const status = (s) => ({ done: s.movedFrom ? `Attended · moved from ${s.movedFrom}` : 'Attended', noshow: 'No-show', cancelled: 'Cancelled' }[s.status] || (s.movedFrom ? `Moved from ${s.movedFrom}` : 'Scheduled'));

  return (
    <>
      <div className="cols stretch">
        {c.pkg ? <Card className="c2w" title={`Package · ${c.pkg.name}`} action={<div className="wrap8"><Pill tone={c.pkg.paid || c.pkg.reported ? 'good' : 'warn'}>{payText(c.pkg)}{c.pkg.amount ? ` · ${rupees(c.pkg.amount)}` : ''}</Pill>{done >= c.pkg.total && <button className="btn" onClick={() => act.assignPackage(c.id)}>Renew</button>}</div>}>
          <div className="nums4"><div><b>{c.pkg.total}</b>sessions in package</div><div><b>{done}</b>completed</div><div><b>{c.pkg.total - done}</b>remaining</div><div><b>{c.pkg.validUntil || '—'}</b>package valid until</div></div>
          <Bar pct={(done / c.pkg.total) * 100} />{c.pkg.summary && <div className="small muted2">{c.pkg.summary}</div>}
        </Card> : <Card className="c2w" title="Package" action={<button className="btn" onClick={() => act.assignPackage(c.id)}>Add package</button>}><Empty>No package. Sessions are booked one at a time.</Empty></Card>}
        <Card className="c1" title="Calendar">
          <div className="kv2 bare"><span>Google Calendar</span><b className={state.settings.gcal ? 'ok' : ''}>{state.settings.gcal ? 'On' : 'Off'}</b></div>
          <div className="quiet">Sessions you book here also appear in the parent's FirstSkill account. Send them the join link before each session.</div>
        </Card>
      </div>
      <Card title="All sessions" flush action={<div className="wrap8"><button className="btn" onClick={() => act.addSessions(c.id)}>Add sessions</button><button className="btn pri" onClick={() => act.newAppointment({ clientId: c.id })}>+ Book extra session</button></div>}>
        {rows.length === 0 ? <Empty>No sessions yet.</Empty> : <Table head={['#', 'Date & time', 'Type', 'Appointment', 'Note', 'Payment', ['Actions', 'vh']]} min={820}>
          {rows.map((s) => {
            const note = noteFor(state, s.id);
            const st = note && NOTE_STATUS[note.status];
            const upcoming = s.status === 'scheduled';
            return (
              <tr key={s.id} className={s.date === TODAY ? 'hl' : ''}>
                <td className="muted">{s.n || '—'}</td><td>{dayOrToday(s.date)} · {s.time}</td><td>{KIND[s.kind]}</td>
                <td className={s.status === 'done' ? 'ok' : s.status === 'scheduled' && !s.movedFrom ? '' : 'wt'}>{status(s)}</td>
                <td className={st ? (st[0] === 'good' ? 'ok' : 'wt') : 'muted'}>{st ? st[1] : s.status === 'done' ? 'Not started' : '—'}</td>
                <td className={['Paid', 'Payment received'].includes(paid(s)) ? 'ok' : 'muted'}>{paid(s)}</td>
                <td><div className="wrap12">
                  {s.status === 'done' && <button className="lk" onClick={() => act.writeNote(s)}>{!note ? 'Write note' : st[0] === 'good' ? 'View note' : 'Finish note'}</button>}
                  {upcoming && s.date === TODAY && <Link to={`/session/${s.id}`} className="strong">Join</Link>}
                  {upcoming && s.date <= TODAY && <button className="lk" onClick={() => act.closeSession(s)}>Mark attendance</button>}
                  {upcoming && <><button className="lk" onClick={() => act.copyJoinLink(s)}>Join link</button><button className="lk" onClick={() => act.moveSession(s)}>Move</button><button className="lk red-t" onClick={() => act.cancelSession(s)}>Cancel</button></>}
                </div></td>
              </tr>
            );
          })}
        </Table>}
        {past.length > RECENT && <div className="foot">{hidden > 0 ? `${hidden} earlier sessions · ` : ''}<button className="lk" onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'Show earlier'}</button></div>}
      </Card>
      <Card title="Change history">{c.changes.length === 0 ? <Empty>No changes yet.</Empty> : <ul className="hist">{c.changes.map((h, i) => <li key={i}><span>{h.date}</span><span>{h.text}</span></li>)}</ul>}</Card>
    </>
  );
}
