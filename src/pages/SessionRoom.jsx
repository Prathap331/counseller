import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useStore, uid } from '../data/Store';
import { newNote, useActions } from '../data/actions';
import { Avatar, Dialog, Icon, useUI } from '../components/ui';
import Video from '../components/Video';
import { useMedia } from '../components/useMedia';
import { hostCall } from '../lib/call';
import { supabase } from '../lib/supabase';
import { clock, dayOrToday } from '../lib/dates';
import { initials } from '../data/people';
import { KIND, clientOf, endTime, nextSession, noteFor, progressText } from '../data/selectors';

function EndDialog({ session, minutes, quick, onClose, onEnd }) {
  const { state, update } = useStore();
  const act = useActions();
  const navigate = useNavigate();
  const [att, setAtt] = useState('done');
  const client = clientOf(state, session.clientId);
  const next = nextSession({ ...state, sessions: state.sessions.filter((s) => s.id !== session.id) }, client.id);
  const held = att !== 'noshow';

  const finish = (writeNow) => {
    const existing = noteFor(state, session.id);
    const id = existing?.id || uid();
    onEnd();
    update((d) => {
      const s = d.sessions.find((x) => x.id === session.id);
      s.status = held ? 'done' : 'noshow';
      s.minutes = minutes;
      if (att === 'tech') s.endedEarly = true;
      d.requests.filter((q) => q.sessionId === session.id).forEach((q) => { d.answered = { ...d.answered, [q.id]: 'declined' }; });
      d.requests = d.requests.filter((q) => q.sessionId !== session.id);
      if (!held) return;
      clientOf(d, client.id).isNew = false;
      if (existing) {
        const n = d.notes.find((x) => x.id === id);
        if (quick.trim()) n.fields.S = [n.fields.S, quick.trim()].filter(Boolean).join('\n\n');
      } else {
        newNote(d, { id, clientId: client.id, sessionId: session.id, fields: quick.trim() ? { S: quick.trim() } : {}, me: act.me() });
      }
    });
    navigate(writeNow && held ? `/clients/${client.id}/notes/${id}/edit` : '/');
  };
  const opts = [['done', 'Attended'], ['noshow', "Client didn't join (no-show)"], ['tech', 'Ended early · technical issue']];
  return (
    <Dialog title={`End session · ${minutes} min`} sub={`${client.name} · ${progressText(state, session)} · ${KIND[session.kind].toLowerCase()}`} onClose={onClose}>
      <fieldset className="opts"><legend>Attendance</legend>{opts.map(([v, l]) => <label key={v} className={att === v ? 'opt on' : 'opt'}><input type="radio" name="att" checked={att === v} onChange={() => setAtt(v)} />{l}</label>)}</fieldset>
      <div className="quiet">{held ? 'Your quick notes are copied into the draft.' : 'No note is needed for a no-show.'} {next ? `Next session: ${dayOrToday(next.date)}, ${next.time} — already booked.` : 'No next session is booked.'}</div>
      <div className="dlg-act"><button className="btn" onClick={onClose}>Back to session</button>{held ? <><button className="btn" onClick={() => finish(false)}>Later · add to To-do</button><button className="btn pri" onClick={() => finish(true)}>Write note now</button></> : <button className="btn pri" onClick={() => finish(false)}>Save</button>}</div>
    </Dialog>
  );
}

export default function SessionRoom() {
  const { sessionId } = useParams();
  const { state } = useStore();
  const ui = useUI();
  const session = state.sessions.find((s) => s.id === sessionId);
  const client = session && clientOf(state, session.clientId);
  const media = useMedia(ui.toast);
  const [start] = useState(Date.now);
  const [now, setNow] = useState(start);
  const [checked, setChecked] = useState({});
  const [quick, setQuick] = useState('');
  const [ending, setEnding] = useState(false);
  const [room, setRoom] = useState({ waiting: [], guests: [] });
  const [later, setLater] = useState([]);
  const act = useActions();
  const call = useRef(null);
  const canHost = session?.status === 'scheduled';
  useEffect(() => {
    if (!canHost) return undefined;
    call.current = hostCall(sessionId, setRoom);
    return () => { call.current?.close(); call.current = null; };
  }, [sessionId, canHost]);
  // The parent can't join until their package is paid. Asked again every so often, as they may be paying now.
  const [unpaid, setUnpaid] = useState(false);
  useEffect(() => {
    if (!canHost) return undefined;
    const check = () => supabase.rpc('session_is_locked', { ref: sessionId }).then(({ data }) => setUnpaid(data === true));
    check();
    const t = setInterval(check, 15000);
    return () => clearInterval(t);
  }, [sessionId, canHost]);
  const [audio, video] = [media.stream?.getAudioTracks()[0], (media.screen || media.stream)?.getVideoTracks()[0]];
  useEffect(() => { call.current?.setTrack('audio', audio); }, [audio, canHost]);
  useEffect(() => { call.current?.setTrack('video', video); }, [video, canHost]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!session || (session.status !== 'scheduled' && !ending)) return <Navigate to="/" replace />;

  const secs = Math.floor((now - start) / 1000);
  const elapsed = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  const people = room.guests.length ? room.guests : [{ id: 'none', name: `${client.name} · not joined yet` }];
  const waiting = room.waiting.find((w) => !later.includes(w.id));
  const agenda = client.prep.agenda || ['Check-in', 'Review homework', 'Agree next steps'];

  return (
    <div className="room">
      <header><div className="grow"><b className="f17">{client.name} · {KIND[session.kind]} session</b><div>{progressText(state, session)} · {session.time}–{endTime(session)} · <strong>{elapsed} elapsed</strong></div></div><button className="w-btn line" onClick={() => act.copyJoinLink(session)}>Copy join link</button><span className="chip-d">Not recorded</span></header>
      {unpaid && !room.guests.length && <div role="status" className="wait-bar"><span className="grow"><b>Package not paid yet.</b> {client.name} can join once it’s paid on FirstSkill.</span></div>}
      {waiting && <div role="status" className="wait-bar"><span className="grow"><b>{waiting.name}</b> is in the waiting room. Check you know who this is.</span><button className="w-btn" onClick={() => call.current.admit(waiting.id)}>Admit</button><button className="w-btn line" onClick={() => setLater([...later, waiting.id])}>Keep waiting</button></div>}
      <div className="room-main">
        <div className={people.length > 1 || media.screen ? 'tiles two' : 'tiles'}>
          {media.screen && <div className="tile"><Video own stream={media.screen} label="Your shared screen" /><span className="nm">Your screen</span></div>}
          {people.map((p) => <div key={p.id} className="tile">{(!p.stream || !p.picture) && <Avatar name={initials(p.name.split(' · ')[0])} tone="blue" size={96} />}{p.stream && <Video stream={p.stream} label={p.name} off={!p.picture} />}<span className="nm">{p.name}</span></div>)}
          <div className="tile self">{media.stream && media.cam ? <Video own stream={media.stream} label="Your camera" /> : <Avatar name={initials(state.profile.name)} photo={state.profile.photo} size={56} />}<span className="nm">{media.blocked ? 'You · no camera' : media.mic ? 'You' : 'You · muted'}</span></div>
        </div>
        <aside>
          <section className="pn"><b>Today's plan</b>{agenda.map((a, i) => <label key={a} className="check"><input type="checkbox" checked={Boolean(checked[i])} onChange={(e) => setChecked({ ...checked, [i]: e.target.checked })} />{a}</label>)}<Link to={`/clients/${client.id}`} target="_blank" className="small strong">Open full record</Link></section>
          <section className="pn grow"><div className="hd"><b>Quick notes</b><span className="tiny muted">Goes into the draft note</span></div><textarea className="in" aria-label="Quick notes" value={quick} onChange={(e) => setQuick(e.target.value)} /></section>
        </aside>
      </div>
      <footer>
        <button className={media.mic ? 'ctl' : 'ctl off'} aria-label={media.mic ? 'Mute microphone' : 'Unmute microphone'} disabled={!media.stream} onClick={() => media.setMic(!media.mic)}><Icon name="mic" size={22} off={!media.mic} /></button>
        <button className={media.cam ? 'ctl' : 'ctl off'} aria-label={media.cam ? 'Turn camera off' : 'Turn camera on'} disabled={!media.stream} onClick={() => media.setCam(!media.cam)}><Icon name="video" size={22} off={!media.cam} /></button>
        <button className={media.screen ? 'ctl live' : 'ctl'} aria-label={media.screen ? 'Stop sharing screen' : 'Share screen'} onClick={media.share}><Icon name="screen" size={22} /></button>
        <button className="ctl" aria-label="Report a technical issue" onClick={() => ui.form({ title: 'Report a technical issue', sub: 'Added to your quick notes', fields: [{ name: 't', label: 'What happened?', type: 'textarea', required: true }], onSubmit: (v) => { setQuick((q) => `${q ? `${q}\n` : ''}Technical issue (${clock()}): ${v.t}`); } })}><Icon name="help" size={22} /></button>
        <button className="end-btn" onClick={() => setEnding(true)}>End session</button>
      </footer>
      {ending && <EndDialog session={session} minutes={Math.max(1, Math.round(secs / 60))} quick={quick} onEnd={() => call.current?.end()} onClose={() => setEnding(false)} />}
    </div>
  );
}
