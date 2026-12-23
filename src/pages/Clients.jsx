import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../data/Store';
import { Bar, Empty, Icon, Pill, Table } from '../components/ui';
import { Tabs } from '../components/shared';
import { dayOrToday } from '../lib/dates';
import { clientFlag, doneCount, hasMoveRequest, nextSession, openNotes } from '../data/selectors';

const AGES = { all: ['All ages', 0, 200], child: ['Child up to 12', 0, 12], teen: ['Adolescent 13–17', 13, 17], adult: ['Young adult 18–25', 18, 25] };
const groupName = (a) => (a <= 12 ? 'child' : a <= 17 ? 'adolescent' : 'young adult');

export default function Clients() {
  const { state } = useStore();
  const [tab, setTab] = useState('active');
  const [q, setQ] = useState('');
  const [age, setAge] = useState('all');
  const withNotes = new Set(openNotes(state).map((n) => n.client?.id));
  const match = {
    active: (c) => c.status === 'active',
    new: (c) => c.status === 'active' && c.isNew,
    follow: (c) => c.status === 'active' && (c.safety || withNotes.has(c.id)),
    closed: (c) => c.status === 'closed'
  };
  const count = (k) => state.clients.filter(match[k]).length;
  const inTab = state.clients.filter(match[tab]);
  const [, lo, hi] = AGES[age];
  const term = q.trim().toLowerCase();
  const rows = inTab.filter((c) => (age === 'all' || (c.age !== null && c.age >= lo && c.age <= hi)) && `${c.name} ${c.code}`.toLowerCase().includes(term));

  return (
    <>
      <div><h1>Clients</h1><span className="muted">Everyone who has booked a session with you</span></div>
      <div className="wrap10">
        <Tabs label="Status" value={tab} onChange={setTab} items={[['active', `Active · ${count('active')}`], ['new', `New · ${count('new')}`], ['follow', `Needs follow-up · ${count('follow')}`], ['closed', `Closed · ${count('closed')}`]]} />
        <label className="search"><Icon name="search" size={16} /><input placeholder="Name or client ID" aria-label="Search clients" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select className="in auto" aria-label="Age group" value={age} onChange={(e) => setAge(e.target.value)}>{Object.entries(AGES).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      <section className="card flush">
        <Table head={['Client', 'Concern', 'Package', 'Next session', 'Flag']} min={860}>
          {rows.map((c) => {
            const next = nextSession(state, c.id);
            const flag = clientFlag(state, c);
            const done = doneCount(state, c);
            return (
              <tr key={c.id}>
                <th scope="row"><Link to={`/clients/${c.id}`} className="name">{c.name}</Link><div className="sub">{c.code}{c.age ? ` · ${c.age} · ${groupName(c.age)}` : ''}{c.guardians.length > 0 && ` + ${c.guardians.length} guardian${c.guardians.length > 1 ? 's' : ''}`}</div></th>
                <td>{c.concern || <span className="muted">Not yet recorded</span>}</td>
                <td>{c.pkg ? <>{done} of {c.pkg.total}<div className="w120"><Bar pct={(done / c.pkg.total) * 100} /></div></> : <span className="muted">No package</span>}</td>
                <td>{next ? (hasMoveRequest(state, next.id) ? 'Move requested' : `${dayOrToday(next.date)} · ${next.time}`) : <span className="muted">None booked</span>}</td>
                <td>{flag ? <Pill tone={flag[0]}>{flag[1]}</Pill> : <span className="muted">—</span>}</td>
              </tr>
            );
          })}
        </Table>
        {rows.length === 0 && <Empty>{state.clients.length ? 'No clients match.' : 'No clients yet. They appear here after their first booking.'}</Empty>}
      </section>
      <span className="small muted">Showing {rows.length} of {inTab.length} · Select a client to open their record</span>
    </>
  );
}
