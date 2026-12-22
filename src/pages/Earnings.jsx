import { useState } from 'react';
import { useStore } from '../data/Store';
import { Card, Empty, Table, download } from '../components/ui';
import { rupees } from '../data/selectors';

const TDS = 0.1;
const csv = (rows) => rows.map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\r\n');

export default function Earnings() {
  const { state } = useStore();
  const [month, setMonth] = useState('2026-12');
  const m = state.earnings[month];
  const statement = () => download(`earnings-${month}.csv`, `\uFEFF${csv([
    ['Earnings', m.label], ['Earned', m.earned], ['Awaiting payout', m.awaiting], [],
    ['Date', 'Session', 'Your share', 'TDS', 'Net', 'Status'],
    ...m.rows.map(([d, s, amt, status]) => [d, s, amt, amt * TDS, amt * (1 - TDS), status]), [],
    ['Payout date', 'Period', 'Paid'], ...m.payouts
  ])}`);
  return (
    <>
      <header className="page-hd">
        <div><h1>Earnings</h1><span className="muted">Read-only · rates and payouts are set by the platform</span></div>
        <select className="btn" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>{Object.entries(state.earnings).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
        <button className="btn pri" onClick={statement}>Download statement</button>
      </header>
      <section className="g3">
        <div className="card money"><span>{month === '2026-12' ? 'Earned this month' : 'Earned'}</span><b>{rupees(m.earned)}</b><span>{m.sessions} sessions</span></div>
        <div className="card money"><span>Awaiting payout</span><b>{rupees(m.awaiting)}</b><span>{m.awaitingSub}</span></div>
        <div className="card money"><span>Next payout</span><b>{m.next}</b><span>to HDFC ••••4417 · after TDS</span></div>
      </section>
      <Card title="Recent sessions" flush>
        {m.rows.length === 0 ? <Empty>No session detail for this month.</Empty> : (
          <Table head={['Date', 'Session', ['Your share', 'r'], ['TDS', 'r'], ['Net', 'r'], 'Status']} min={720}>
            {m.rows.map(([d, s, amt, status]) => <tr key={d + s}><td>{d}</td><td>{s}</td><td className="r">{rupees(amt)}</td><td className="r">{rupees(amt * TDS)}</td><td className="r strong">{rupees(amt * (1 - TDS))}</td><td className={status === 'Approved' ? 'ok' : 'wt'}>{status}</td></tr>)}
          </Table>
        )}
      </Card>
      <Card title="Payouts" flush>
        <Table head={['Date', 'Period', ['Paid', 'r'], 'Statement']} min={560}>
          {m.payouts.map(([d, p, amt]) => <tr key={d}><td>{d}</td><td>{p}</td><td className="r strong">{rupees(amt)}</td><td><button className="lk" onClick={() => download(`payout-${d.replaceAll(' ', '-')}.csv`, `\uFEFF${csv([['Payout date', 'Period', 'Paid'], [d, p, amt]])}`)}>Download</button></td></tr>)}
        </Table>
      </Card>
    </>
  );
}
