import { Fragment, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../data/Store';
import { useChat } from '../data/Chat';
import { useActions } from '../data/actions';
import { Avatar, Empty, Icon } from '../components/ui';
import { Segments } from '../components/shared';
import { MAX_MESSAGE, useOpenChat } from '../lib/chat';
import { TODAY, dateIn, dayOrToday, dm, timeIn } from '../lib/dates';
import { initials } from '../data/people';
import { clientOf, doneCount, nextSession } from '../data/selectors';

const when = (at) => (dateIn(at) === TODAY ? timeIn(at) : dm(dateIn(at)));
const TONE = 'purple';

export default function Messages() {
  const { state } = useStore();
  const chat = useChat();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [drafts, setDrafts] = useState({});
  const { settings } = state;

  // The client record has the counsellor's own name for the client, so it is used first.
  const nameOf = (c) => clientOf(state, c.clientId)?.name || c.clientName || c.parentName;
  const roleOf = (c) => (c.clientId === c.parentId ? 'Client' : `Parent of ${nameOf(c)}`);
  const current = chat.chats.find((c) => c.clientId === params.get('c')) || chat.chats[0];
  const list = chat.chats.filter((c) => (filter === 'all' || c.unread > 0 || c === current) && `${c.parentName} ${nameOf(c)}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <header className="page-hd"><h1>Messages</h1><span className="small muted2">Your hours: Mon–Fri {settings.week.join('–')} · <Link to="/settings#calendar" className="strong">Change</Link></span></header>
      {chat.error && <div className="note bad" role="alert">{chat.error}{chat.error.includes('set up') && ' Run supabase/chat.sql in the Supabase SQL Editor.'} <button className="lk" onClick={chat.refresh}>Try again</button></div>}
      {!current ? (!chat.error && <section className="card"><Empty>{chat.ready ? 'No conversations yet. Each family appears here once they have booked a session with you.' : 'Loading…'}</Empty></section>) : (
        <div className="msgs">
          <section aria-label="Conversations" className="msg-list">
            <div className="msg-find">
              <label className="search full"><Icon name="search" size={16} /><input placeholder="Search parent or client" aria-label="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} /></label>
              <Segments label="Filter" value={filter} onChange={setFilter} items={[['all', 'All'], ['unread', chat.unread ? `Unread · ${chat.unread}` : 'Unread']]} />
            </div>
            {list.length === 0 && <Empty>No conversations match.</Empty>}
            {list.map((c) => (
              <button key={c.key} className={c === current ? 'cv on' : 'cv'} aria-current={c === current} onClick={() => setParams({ c: c.clientId })}>
                <Avatar name={initials(c.parentName)} tone={TONE} />
                <span className="cv-b"><span className="cv-r"><b>{c.parentName}</b><small className={c.unread ? 'ok' : ''}>{c.last && when(c.last.at)}</small></span><small>{roleOf(c)}</small>
                  <span className="cv-r"><span className={c.unread ? 'cv-p new' : 'cv-p'}>{c.last ? `${c.last.mine ? 'You: ' : ''}${c.last.body}` : 'No messages yet'}</span>{c.unread > 0 && <span className="un" aria-label={`${c.unread} unread`}>{c.unread}</span>}</span></span>
              </button>
            ))}
          </section>
          <Conversation key={current.key} conv={current} name={nameOf(current)} role={roleOf(current)} text={drafts[current.key] || ''} setText={(t) => setDrafts((d) => ({ ...d, [current.key]: t }))} />
        </div>
      )}
    </>
  );
}

function Conversation({ conv, name, role, text, setText }) {
  const { state } = useStore();
  const { pickAndMove } = useActions();
  const chat = useChat();
  const { thread, box, onScroll, older } = useOpenChat(conv, chat);
  const client = clientOf(state, conv.clientId);
  const next = client && nextSession(state, client.id);
  const first = conv.parentName.split(' ')[0];
  const messages = thread?.messages || [];
  const lastMine = messages.findLast((m) => m.mine && m.status === 'sent');
  const send = () => { if (!text.trim()) return; chat.send(conv, text); setText(''); };

  return (
    <>
      <section aria-label={`Conversation with ${conv.parentName}`} className="msg-main">
        <div className="msg-hd">
          <Avatar name={initials(conv.parentName)} tone={TONE} />
          <div className="grow"><b className="f16">{conv.parentName}</b><div className="small muted2">{role}</div></div>
          {client && <><Link to={`/clients/${client.id}`} className="btn">Open record</Link><Link to={`/clients/${client.id}/schedule`} className="btn">Schedule</Link></>}
        </div>
        <div className="msg-body" ref={box} onScroll={onScroll} role="log" tabIndex={0} aria-label="Messages">
          {thread?.more && <button className="lk msg-more" onClick={older}>Show earlier messages</button>}
          {thread?.error && <div className="note bad" role="alert">{thread.error} <button className="lk" onClick={() => chat.load(conv)}>Try again</button></div>}
          {!thread && <Empty>Loading…</Empty>}
          {thread && !thread.error && messages.length === 0 && <Empty>No messages yet. Say hello to {first}.</Empty>}
          {messages.map((m, i) => {
            const day = dateIn(m.at);
            return (
              <Fragment key={m.id}>
                {(i === 0 || dateIn(messages[i - 1].at) !== day) && <span className="dv">{dayOrToday(day)}</span>}
                <div className={m.mine ? 'bub out' : 'bub'}>{m.body}<div className="tm">{m.status === 'sending' ? 'Sending…' : m.status === 'failed' ? <span role="alert">Not sent. <button className="lk" onClick={() => chat.retry(conv, m)}>Try again</button></span> : <>{timeIn(m.at)}{m === lastMine && m.readAt && ' · Seen'}</>}</div></div>
              </Fragment>
            );
          })}
        </div>
        {conv.open ? (
          <div className="msg-send">
            {next && (
              <div className="wrap8">
                <button className="tb" onClick={() => setText(`Hello ${first}, a reminder of ${client.id === conv.parentId ? 'your' : `${name.split(' ')[0]}'s`} session: ${dayOrToday(next.date)} at ${next.time}. You can join from My account on FirstSkill.`)}>Session reminder</button>
                <button className="tb" onClick={() => pickAndMove(client.id)}>Move a session</button>
              </div>
            )}
            <div className="msg-in">
              <textarea className="in" rows={2} maxLength={MAX_MESSAGE} aria-label={`Message to ${conv.parentName}`} placeholder={`Write to ${first}…`} value={text} disabled={!thread} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
              <button className="btn pri h44" onClick={send} disabled={!thread || !text.trim()}>Send</button>
            </div>
            <span className="tiny muted">{first} sees this on FirstSkill. Messages can't be edited or deleted. Not for emergencies.</span>
          </div>
        ) : <div className="msg-send"><span className="small muted">This case is closed, so no new messages can be sent.</span></div>}
      </section>

      {client && (
        <aside aria-label="About this conversation" className="msg-about">
          <b>About</b>
          <div><div className="kv2"><span>Client</span><Link to={`/clients/${client.id}`} className="strong">{client.name} · {client.code}</Link></div><div className="kv2"><span>Next session</span><span>{next ? `${dayOrToday(next.date)} ${next.time}` : 'None booked'}</span></div><div className="kv2"><span>Package</span><span>{client.pkg ? `${doneCount(state, client)} of ${client.pkg.total} done` : 'None'}</span></div></div>
        </aside>
      )}
    </>
  );
}
