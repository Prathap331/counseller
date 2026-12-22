import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../data/Store';
import { useActions } from '../data/actions';
import { Avatar, Empty, Icon, useUI } from '../components/ui';
import { Segments } from '../components/shared';
import { clock, dayOrToday } from '../lib/dates';
import { initials } from '../data/seed';
import { clientOf, doneCount, nextSession } from '../data/selectors';

const preview = (m) => (!m?.text && !m?.file ? 'No messages yet' : m.file ? `Sent: ${m.file}` : `${m.from === 'me' ? 'You: ' : ''}${m.text}`);

export default function Messages() {
  const { state, update } = useStore();
  const { pickAndMove } = useActions();
  const ui = useUI();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [drafts, setDrafts] = useState({});
  const file = useRef(null);
  const end = useRef(null);
  const conv = state.conversations.find((c) => c.id === params.get('c')) || state.conversations[0];
  const id = conv.id;
  const client = clientOf(state, conv.clientId);
  const next = nextSession(state, client.id);
  const text = drafts[id] || '';
  const setText = (t) => setDrafts((d) => ({ ...d, [id]: t }));
  const first = conv.who.split(' ')[0];

  useEffect(() => {
    if (conv.unread) update((d) => { d.conversations.find((c) => c.id === id).unread = 0; });
  }, [id, conv.unread, update]);
  useEffect(() => { end.current?.scrollTo({ top: end.current.scrollHeight }); }, [id, conv.messages.length]);

  const push = (msg) => update((d) => {
    const c = d.conversations.find((x) => x.id === id);
    if (c.messages.findLast((m) => m.day)?.day !== 'Today') c.messages.push({ day: 'Today' });
    c.messages.push({ from: 'me', at: clock(), ...msg });
    c.time = clock();
    if (msg.file && !c.files.includes(msg.file)) c.files.push(msg.file);
  });
  const send = () => { if (!text.trim()) return; push({ text: text.trim() }); setText(''); };

  const unreadParents = state.conversations.filter((c) => c.type === 'parent').reduce((n, c) => n + c.unread, 0);
  const list = state.conversations.filter((c) => (filter === 'all' || c.type === filter) && `${c.who} ${c.role}`.toLowerCase().includes(q.trim().toLowerCase()));
  const tone = (c) => (c.type === 'parent' ? 'purple' : 'blue');

  return (
    <>
      <header className="page-hd"><h1>Messages</h1><span className="small muted2">You reply Mon–Sat, {state.settings.week.join('–')} · <Link to="/settings#calendar" className="strong">Change</Link></span></header>
      <div className="msgs">
        <section aria-label="Conversations" className="msg-list">
          <div className="msg-find">
            <label className="search full"><Icon name="search" size={16} /><input placeholder="Search parent or client" aria-label="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            <Segments label="Filter" value={filter} onChange={setFilter} items={[['all', 'All'], ['parent', unreadParents ? `Parents · ${unreadParents}` : 'Parents'], ['client', 'Clients']]} />
          </div>
          {list.length === 0 && <Empty>No conversations match.</Empty>}
          {list.map((c) => (
            <button key={c.id} className={c.id === id ? 'cv on' : 'cv'} aria-current={c.id === id} onClick={() => setParams({ c: c.id })}>
              <Avatar name={initials(c.who)} tone={tone(c)} />
              <span className="cv-b"><span className="cv-r"><b>{c.who}</b><small className={c.unread ? 'ok' : ''}>{c.time}</small></span><small>{c.role}</small>
                <span className="cv-r"><span className={c.unread ? 'cv-p new' : 'cv-p'}>{preview(c.messages.at(-1))}</span>{c.unread > 0 && <span className="un">{c.unread}</span>}</span></span>
            </button>
          ))}
        </section>

        <section aria-label={`Conversation with ${conv.who}`} className="msg-main">
          <div className="msg-hd">
            <Avatar name={initials(conv.who)} tone={tone(conv)} />
            <div className="grow"><b className="f16">{conv.who}</b><div className="small muted2">{conv.type === 'parent' ? <>{conv.role.split(' of ')[0]} of <Link to={`/clients/${client.id}`}>{client.name}</Link> · verified guardian</> : conv.role}</div></div>
            <Link to={`/clients/${client.id}`} className="btn">Open record</Link><Link to={`/clients/${client.id}/schedule`} className="btn">Schedule</Link>
          </div>
          <div className="msg-body" ref={end}>
            {conv.messages.map((m, i) => (m.day
              ? <span key={i} className="dv">{m.day}</span>
              : <div key={i} className={m.from === 'me' ? 'bub out' : 'bub'}>{m.file && <span className="file"><Icon name="file" /><b>{m.file}</b></span>}{m.text}<div className="tm">{m.at}</div></div>))}
          </div>
          <div className="msg-send">
            <div className="wrap8">
              <button className="tb" onClick={() => setText(`Hello ${first}, a gentle reminder to complete the form when you have a few minutes.`)}>Send form reminder</button>
              <button className="tb" onClick={() => push({ file: 'Calm-evening routine.pdf', text: 'Approved worksheet' })}>Share worksheet</button>
              <button className="tb" onClick={() => pickAndMove(client.id)}>Suggest new time</button>
            </div>
            <div className="msg-in">
              <input ref={file} type="file" hidden onChange={(e) => { const f = e.target.files[0]; if (f) { push({ file: f.name, text: 'Attachment' }); ui.toast('Only the file name is saved for now. File storage is not connected.'); } e.target.value = ''; }} />
              <button className="btn sq44" aria-label="Attach file" onClick={() => file.current.click()}><Icon name="clip" /></button>
              <textarea className="in" rows={2} aria-label={`Message to ${conv.who}`} placeholder={`Write to ${first}…`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
              <button className="btn pri h44" onClick={send} disabled={!text.trim()}>Send</button>
            </div>
            <span className="tiny muted">Messages are saved to {client.name.split(' ')[0]}'s record. Not for emergencies: call 112.</span>
          </div>
        </section>

        <aside aria-label="About this conversation" className="msg-about">
          <b>About</b>
          <div><div className="kv2"><span>Client</span><Link to={`/clients/${client.id}`} className="strong">{client.name} · {client.id}</Link></div><div className="kv2"><span>Next session</span><span>{next ? `${dayOrToday(next.date)} ${next.time}` : 'None booked'}</span></div><div className="kv2"><span>Package</span><span>{client.pkg ? `${doneCount(state, client)} of ${client.pkg.total} done` : 'None'}</span></div></div>
          {conv.waiting && <div className="note warn"><b className="tiny">Waiting on {first}</b><br />{conv.waiting}</div>}
          {conv.files.length > 0 && <><b className="small">Shared files</b>{conv.files.map((f) => <span key={f} className="small">{f}</span>)}</>}
          {conv.type === 'parent' && <div className="tiny muted push">What {first} can see is set per guardian. <Link to={`/clients/${client.id}/family`}>Manage access</Link></div>}
        </aside>
      </div>
    </>
  );
}
