import { useState } from 'react';
import { useAccessLog, useRecord } from './Record';
import { useStore } from '../../data/Store';
import { useActions, stamp } from '../../data/actions';
import { Card, KV, useUI } from '../../components/ui';
import { BACKGROUND_SECTIONS } from '../../data/seed';

function Section({ def, client }) {
  const [id, title, keys, restricted] = def;
  const act = useActions();
  const ui = useUI();
  const [draft, setDraft] = useState(null);
  const data = client.background[id] || {};
  const save = (e) => {
    e.preventDefault();
    act.editClient(client.id, (c) => { c.background[id] = draft; c.backgroundUpdated = { ...c.backgroundUpdated, [id]: `${stamp()} by ${act.me()}` }; });
    setDraft(null);
    ui.toast(`${title} saved`);
  };
  const updated = client.backgroundUpdated?.[id];
  return (
    <Card id={id} className={id === 'family' ? 'span' : ''} title={<>{title} {restricted && <span className="pill lock">Restricted</span>}</>} action={!draft && <button className="lk" onClick={() => setDraft({ ...data })} aria-label={`Edit ${title}`}>Edit</button>}>
      {draft
        ? <form className="stack14" onSubmit={save}>{keys.map((k) => <label key={k} className="fl">{k}<textarea className="in" rows={2} value={draft[k] || ''} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></label>)}<div className="end"><button type="button" className="btn" onClick={() => setDraft(null)}>Cancel</button><button className="btn pri">Save</button></div></form>
        : <div className={id === 'family' ? 'kvs two' : 'kvs'}>{keys.map((k) => <KV key={k} k={k}>{data[k]}</KV>)}</div>}
      {updated && <span className="tiny muted">Updated {updated}</span>}
    </Card>
  );
}

export const showAccessLog = (ui, state, client) => ui.info({
  title: 'Access log', sub: `Restricted sections of ${client.name}'s record`,
  body: <ul className="hist">{state.accessLog.filter((a) => a.clientId === client.id).map((a, i) => <li key={i}><span>{a.at}</span><span>{a.section} · {a.by}</span></li>)}</ul>
});

export default function Background() {
  const c = useRecord();
  const { state } = useStore();
  const ui = useUI();
  useAccessLog(c, 'Background');
  return (
    <>
      <nav aria-label="Background sections" className="wrap8">{BACKGROUND_SECTIONS.map(([id, t]) => <a key={id} href={`#${id}`} className="tb sm">{t.replace(' information', '').replace(' history', '')}</a>)}</nav>
      <div className="g2 g20">{BACKGROUND_SECTIONS.map((d) => <Section key={d[0]} def={d} client={c} />)}</div>
      <span className="tiny muted">Restricted sections are for you and your supervisor. Every view is logged. <button className="lk" onClick={() => showAccessLog(ui, state, c)}>View log</button></span>
    </>
  );
}
