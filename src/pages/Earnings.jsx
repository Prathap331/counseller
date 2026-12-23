import { useState } from 'react';
import { useStore } from '../data/Store';
import { useProfile } from '../data/Profile';
import { Card, Empty, Table, download } from '../components/ui';
import { earningsOf, rupees } from '../data/selectors';
import { TODAY, dm, monthOf } from '../lib/dates';

const TDS = 0.1;
const csv = (rows) => rows.map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\r\n');
const period = (p) => `${dm(p.period_start)} – ${dm(p.period_end)}`;
const paidOn = (p) => `${dm(p.paid_on)} ${p.paid_on.slice(0, 4)}`;

export default function Earnings() {
  const { state } = useStore();
  const { row } = useProfile();
  const months = earningsOf(state, row?.Price);
  const [month, setMonth] = useState(monthOf(TODAY));
  const m = months.find((x) => x.id === month) || months[0];
  const last = state.payouts[0];
  const statement = () => download(`earnings-${m.id}.csv`, `\uFEFF${csv([
    ['Earnings', m.label], ['Earned', m.earned], ['Awaiting payout', m.awaiting], [],
    ['Date', 'Session', 'Your share', 'TDS', 'Net', 'Status'],
    ...m.rows.map((r) => [r.date, r.what, r.amount, r.amount * TDS, r.amount * (1 - TDS), r.paid ? 'Paid' : 'Pending']), [],
    ['Payout date', 'Period', 'Paid'], ...m.payouts.map((p) => [paidOn(p), period(p), p.amount])
  ])}`);
  return (
    <>
      <header className="page-hd">
        <div><h1>Earnings</h1><span className="muted">Completed sessions at your price per session · payouts are made by the platform</span></div>
        <select className="btn" aria-label="Month" value={m.id} onChange={(e) => setMonth(e.target.value)}>{months.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        <button className="btn pri" onClick={statement}>Download statement</button>
      </header>
      <section className="g3">
        <div className="card money"><span>{m.id === monthOf(TODAY) ? 'Earned this month' : 'Earned'}</span><b>{rupees(m.earned)}</b><span>{m.rows.length} session{m.rows.length === 1 ? '' : 's'}</span></div>
        <div className="card money"><span>Awaiting payout</span><b>{rupees(m.awaiting)}</b><span>{m.awaiting ? 'Before TDS' : 'Nothing waiting for this month'}</span></div>
        <div className="card money"><span>Last payout</span><b>{last ? rupees(last.amount) : '—'}</b><span>{last ? paidOn(last) : 'No payouts yet'}</span></div>
      </section>
      <Card title="Recent sessions" flush>
        {m.rows.length === 0 ? <Empty>No completed sessions this month.</Empty> : (
          <Table head={['Date', 'Session', ['Your share', 'r'], ['TDS', 'r'], ['Net', 'r'], 'Status']} min={720}>
            {m.rows.map((r) => <tr key={r.id}><td>{r.date}</td><td>{r.what}</td><td className="r">{rupees(r.amount)}</td><td className="r">{rupees(r.amount * TDS)}</td><td className="r strong">{rupees(r.amount * (1 - TDS))}</td><td className={r.paid ? 'ok' : 'wt'}>{r.paid ? 'Paid' : 'Pending'}</td></tr>)}
          </Table>
        )}
      </Card>
      <Card title="Payouts" flush>
        {m.payouts.length === 0 ? <Empty>No payouts this month.</Empty> : <Table head={['Date', 'Period', ['Paid', 'r'], 'Statement']} min={560}>
          {m.payouts.map((p) => <tr key={p.id}><td>{paidOn(p)}</td><td>{period(p)}</td><td className="r strong">{rupees(p.amount)}</td><td><button className="lk" onClick={() => download(`payout-${p.paid_on}.csv`, `\uFEFF${csv([['Payout date', 'Period', 'Paid'], [paidOn(p), period(p), p.amount]])}`)}>Download</button></td></tr>)}
        </Table>}
      </Card>
    </>
  );
}
