import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useStore, uid } from '../data/Store';
import { newNote, useActions } from '../data/actions';
import { Avatar, Dialog, Icon, useUI } from '../components/ui';
import { clock, dayOrToday } from '../lib/dates';
import { initials } from '../data/seed';
import { KIND, clientOf, endTime, nextSession, noteFor, progressText } from '../data/selectors';

const stopAll = (stream) => stream?.getTracks().forEach((t) => t.stop());

// Your own camera, microphone and screen. Connecting the other side needs a video service.
function useMedia(onError) {
  const [stream, setStream] = useState(null);
  const [screen, setScreen] = useState(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const screenRef = useRef(null);
  screenRef.current = screen;

  useEffect(() => {
    let dead = false;
    let got;
    if (!navigator.mediaDevices?.getUserMedia) { setBlocked(true); return undefined; }
    navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      .then((s) => { if (dead) stopAll(s); else { got = s; setStream(s); } })
      .catch(() => { if (!dead) setBlocked(true); });
    return () => { dead = true; stopAll(got); stopAll(screenRef.current); };
  }, []);
  useEffect(() => { stream?.getAudioTracks().forEach((t) => { t.enabled = mic; }); }, [stream, mic]);
  useEffect(() => { stream?.getVideoTracks().forEach((t) => { t.enabled = cam; }); }, [stream, cam]);

  const share = async () => {
    if (screen) { stopAll(screen); setScreen(null); return; }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
      s.getVideoTracks()[0].addEventListener('ended', () => setScreen(null));
      setScreen(s);
    } catch (e) { if (e.name !== 'NotAllowedError') onError("Screen sharing isn't available in this browser."); }
  };
  return { stream, screen, mic, cam, blocked, setMic, setCam, share };
}

const Video = ({ stream, label }) => {
  const ref = useCallback((el) => { if (el) el.srcObject = stream; }, [stream]);
  return <video ref={ref} autoPlay muted playsInline aria-label={label} />;
};

function EndDialog({ session, minutes, quick, onClose }) {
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
    update((d) => {
      const s = d.sessions.find((x) => x.id === session.id);
      s.status = held ? 'done' : 'noshow';
      s.waiting = false;
      s.minutes = minutes;
      if (att === 'tech') s.endedEarly = true;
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
  const [waiting, setWaiting] = useState(null);
  const [admitted, setAdmitted] = useState([]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (session?.kind === 'joint' && client.guardians[1]) setWaiting(client.guardians[1]); }, []); // eslint-disable-line
  if (!session || (session.status !== 'scheduled' && !ending)) return <Navigate to="/" replace />;

  const secs = Math.floor((now - start) / 1000);
  const elapsed = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  const mother = client.guardians[0];
  const withParent = mother && (session.kind === 'joint' || session.kind === 'parent');
  const people = [
    ...(session.kind === 'parent' && mother ? [] : [{ name: client.name, tone: 'blue' }]),
    ...(withParent ? [{ name: `${mother.name} · ${mother.relation.toLowerCase()}`, tone: 'purple' }] : []),
    ...admitted.map((g) => ({ name: `${g.name} · ${g.relation.toLowerCase()}`, tone: 'purple' }))
  ];
  const agenda = client.prep.agenda || ['Check-in', 'Review homework', 'Agree next steps'];

  return (
    <div className="room">
      <header><div className="grow"><b className="f17">{client.name} · {KIND[session.kind]} session</b><div>{progressText(state, session)} · {session.time}–{endTime(session)} · <strong>{elapsed} elapsed</strong></div></div><span className="chip-d">Recording off</span></header>
      {waiting && <div role="status" className="wait-bar"><span className="grow"><b>{waiting.name} ({waiting.relation.toLowerCase()})</b> is in the waiting room · verified guardian</span><button className="w-btn" onClick={() => { setAdmitted([...admitted, waiting]); setWaiting(null); }}>Admit</button><button className="w-btn line" onClick={() => setWaiting(null)}>Keep waiting</button></div>}
      <div className="room-main">
        <div className={people.length > 1 || media.screen ? 'tiles two' : 'tiles'}>
          {media.screen && <div className="tile"><Video stream={media.screen} label="Your shared screen" /><span className="nm">Your screen</span></div>}
          {people.map((p) => <div key={p.name} className="tile"><Avatar name={initials(p.name.split(' · ')[0])} tone={p.tone} size={96} /><span className="nm">{p.name}</span></div>)}
          <div className="tile self">{media.stream && media.cam ? <Video stream={media.stream} label="Your camera" /> : <Avatar name={initials(state.profile.name)} photo={state.profile.photo} size={56} />}<span className="nm">{media.blocked ? 'You · no camera' : media.mic ? 'You' : 'You · muted'}</span></div>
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
      {ending && <EndDialog session={session} minutes={Math.max(1, Math.round(secs / 60))} quick={quick} onClose={() => setEnding(false)} />}
    </div>
  );
}
