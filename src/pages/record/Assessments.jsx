import { useState } from 'react';
import { useRecord } from './Record';
import { uid } from '../../data/Store';
import { useActions } from '../../data/actions';
import { Card, Empty, Table, useUI } from '../../components/ui';
import { TODAY, addDays, dm } from '../../lib/dates';

const LIBRARY = [
  { name: 'Child anxiety self-report', max: 12, about: 'anxiety worry' },
  { name: 'Strengths & difficulties (parent)', max: 17, about: 'behaviour emotion' },
  { name: 'Attention rating scale (parent)', max: 17, about: 'attention focus' },
  { name: 'Low mood self-report', min: 13, about: 'mood depression' },
  { name: 'Anxiety self-report', min: 13, about: 'anxiety worry' }
];
const COLORS = ['#1E6B62', '#6A4BA3', '#B45309', '#2F5C9E'];

function ScoreChart({ series }) {
  const labels = [...new Set(series.flatMap((s) => s.points.map(([l]) => l)))];
  const top = Math.max(50, ...series.flatMap((s) => s.points.map(([, v]) => v)));
  const x = (l) => (labels.length === 1 ? 315 : 90 + (labels.indexOf(l) * 450) / (labels.length - 1));
  const y = (v) => 170 - (v / top) * 150;
  const ticks = [0, 0.4, 0.8].map((t) => Math.round(top * t));
  const summary = series.map((s) => `${s.name}: ${s.points.map(([l, v]) => `${v} in ${l}`).join(', ')}`).join('. ');
  return (
    <>
      <svg viewBox="0 0 600 200" width="100%" role="img" aria-label={summary}>
        {ticks.map((t) => <g key={t}><line x1="50" x2="580" y1={y(t)} y2={y(t)} stroke={t ? '#EEF0EE' : '#D5D9D4'} /><text x="40" y={y(t) + 4} fontSize="11" fill="#5B6763" textAnchor="end">{t}</text></g>)}
        {labels.map((l) => <text key={l} x={x(l)} y="192" fontSize="11" fill="#5B6763" textAnchor="middle">{l}</text>)}
        {series.map((s, i) => { const [ll, lv] = s.points.at(-1); const color = COLORS[i % COLORS.length]; return <g key={s.name} fill={color}><polyline points={s.points.map(([l, v]) => `${x(l)},${y(v)}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeDasharray={i % 2 ? '6 4' : undefined} />{s.points.map(([l, v]) => <circle key={l} cx={x(l)} cy={y(v)} r="4.5"><title>{`${s.name}, ${l}: ${v}`}</title></circle>)}<text x={x(ll) + 9} y={y(lv) + 4} fontSize="12" fontWeight="600">{lv}</text></g>; })}
      </svg>
      <div className="wrap12 small">{series.map((s, i) => <span key={s.name} className="row-c gap10"><i style={{ width: 16, borderTop: `3px ${i % 2 ? 'dashed' : 'solid'} ${COLORS[i % COLORS.length]}` }} />{s.name}</span>)}</div>
    </>
  );
}

export default function Assessments() {
  const c = useRecord();
  const act = useActions();
  const ui = useUI();
  const [q, setQ] = useState('');
  const fits = LIBRARY.filter((i) => !c.age || (c.age <= (i.max ?? 200) && c.age >= (i.min ?? 0)));
  const shown = fits.filter((i) => `${i.name} ${i.about}`.toLowerCase().includes(q.trim().toLowerCase()));
  const [pick, setPick] = useState(fits[0]?.name);
  const people = [`${c.name} · client`, ...c.guardians.map((g) => `${g.name} · ${g.relation.toLowerCase()}`)];
  const [to, setTo] = useState(people[0]);
  const [due, setDue] = useState(addDays(TODAY, 7));
  const [re, setRe] = useState(c.completed.length > 0);
  const edit = (fn) => act.editClient(c.id, fn);
  const chosen = shown.find((i) => i.name === pick) || shown[0];

  const assign = (e) => {
    e.preventDefault();
    edit((x) => x.pending.push({ id: uid(), title: `${chosen.name}${re ? ' · reassessment' : ''}`, to, due: dm(due), status: 'Not started', reminded: '' }));
    ui.toast('Assessment assigned. Email delivery is not connected yet, so tell them yourself.');
  };
  const record = (p) => ui.form({
    title: p ? 'Enter result' : 'Enter scores manually', sub: p?.title, submit: 'Save result',
    fields: [...(p ? [] : [{ name: 'title', label: 'Assessment', type: 'select', options: fits.map((i) => i.name) }]), { name: 'score', label: 'Score (leave empty if there is none)', type: 'number', min: 0, max: 200 }, { name: 'text', label: 'Your interpretation', type: 'textarea', required: true }],
    onSubmit: (v) => {
      const title = p ? p.title.replace(' · reassessment', '') : v.title;
      edit((x) => {
        x.pending = x.pending.filter((y) => y.id !== p?.id);
        x.completed.unshift({ id: uid(), title, sub: p ? p.to : 'Entered manually', date: dm(TODAY), score: v.score, text: v.text });
        if (v.score !== '') {
          let s = x.scores.find((y) => y.name === title);
          if (!s) { s = { name: title, points: [] }; x.scores.push(s); }
          s.points = [...s.points.filter(([l]) => l !== dm(TODAY)), [dm(TODAY), Number(v.score)]];
        }
      });
      ui.toast('Result saved');
    }
  });
  const editDue = (p) => ui.form({ title: 'Change due date', sub: p.title, fields: [{ name: 'due', label: 'Complete by', type: 'date', value: addDays(TODAY, 7), min: TODAY, required: true }], onSubmit: (v) => edit((x) => { x.pending.find((y) => y.id === p.id).due = dm(v.due); }) });
  const open = (r) => ui.info({ title: r.title, sub: `${r.sub} · ${r.date}`, body: <><p><b>Score:</b> {r.score || 'No score'}</p><p>{r.text}</p></> });

  return (
    <>
      <div className="note info">Screening scores support your clinical judgment. They never set a diagnosis on their own.</div>
      <div className="cols">
        <div className="c2w stack20">
          <Card title="Waiting for responses" flush>{c.pending.length === 0 ? <Empty>Nothing waiting.</Empty> : <Table head={['Assessment', 'Sent to', 'Due', 'Status', ['Actions', 'vh']]}>{c.pending.map((p) => <tr key={p.id}><td>{p.title}</td><td>{p.to}</td><td className="nw">{p.due}</td><td className={p.status === 'Scheduled' ? 'muted' : 'wt'}>{p.status}</td><td><div className="wrap12"><button className="lk" onClick={() => record(p)}>Enter result</button><button className="lk" onClick={() => editDue(p)}>Edit</button></div></td></tr>)}</Table>}</Card>
          <Card title="Score history" action={c.scores.length > 0 && <span className="tiny muted">Lower is better</span>}>{c.scores.length === 0 ? <Empty>Scores appear here once you record a result.</Empty> : <ScoreChart series={c.scores} />}</Card>
          <Card title="Completed" flush>{c.completed.length === 0 ? <Empty>No completed assessments.</Empty> : <Table head={['Assessment', 'Date', 'Score', 'Your interpretation', ['Actions', 'vh']]}>{c.completed.map((r) => <tr key={r.id}><td>{r.title}<div className="tiny muted">{r.sub}</div></td><td className="nw">{r.date}</td><td className="strong">{r.score || '—'}</td><td>{r.text}</td><td><button className="lk" onClick={() => open(r)}>Open</button></td></tr>)}</Table>}</Card>
        </div>
        <Card className="c1" title="Assign an assessment">
          <form className="stack14" onSubmit={assign}>
            <label className="fl">Search<input className="in" placeholder="Instrument name or concern" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            {c.age && <div className="tiny muted">Showing instruments for age {c.age}</div>}
            <div className="picks">{shown.length === 0 && <Empty>No match.</Empty>}{shown.map((i) => <label key={i.name}><input type="radio" name="ins" checked={chosen?.name === i.name} onChange={() => setPick(i.name)} />{i.name}</label>)}</div>
            <label className="fl">Send to<select className="in" value={to} onChange={(e) => setTo(e.target.value)}>{people.map((p) => <option key={p}>{p}</option>)}</select></label>
            <label className="fl">Complete by<input className="in" type="date" required min={TODAY} value={due} onChange={(e) => setDue(e.target.value)} /></label>
            <label className="check"><input type="checkbox" checked={re} onChange={(e) => setRe(e.target.checked)} />Mark as reassessment of baseline</label>
            <button className="btn pri" disabled={!chosen}>Assign assessment</button>
            <button type="button" className="lk" onClick={() => record(null)}>Enter scores manually</button>
          </form>
        </Card>
      </div>
    </>
  );
}
