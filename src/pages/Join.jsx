import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { guestCall } from '../lib/call';
import { dateIn, timeIn, wdm } from '../lib/dates';
import { useMedia } from '../components/useMedia';
import Video from '../components/Video';
import { Icon, Logo } from '../components/ui';

const MESSAGE = { missing: "This link isn't right. Ask your counsellor for a new one.", closed: 'This session has ended or was cancelled.', unpaid: 'The package for this session hasn’t been paid yet. Please log in to FirstSkill, open My account and pay for it, then open this link again.', offline: "Couldn't reach the server. Check your connection and reload the page." };

// The page a parent or client opens from the join link. No login: the link itself is the key, and the counsellor lets them in.
export default function Join() {
  const { sessionId } = useParams();
  const [info, setInfo] = useState(null);
  const [problem, setProblem] = useState('');
  const [name, setName] = useState('');
  const [state, setState] = useState('ready');
  const [remote, setRemote] = useState(null);
  const [picture, setPicture] = useState(true);
  const media = useMedia(() => {});
  const call = useRef(null);
  const [audio, video] = [media.stream?.getAudioTracks()[0], media.stream?.getVideoTracks()[0]];
  useEffect(() => { call.current?.setTrack('audio', audio); }, [audio]);
  useEffect(() => { call.current?.setTrack('video', video); }, [video]);
  const { stop } = media;
  useEffect(() => { if (state === 'ended') stop(); }, [state]);

  useEffect(() => {
    Promise.all([supabase.rpc('session_info', { ref: sessionId }), supabase.rpc('session_is_locked', { ref: sessionId })]).then(([{ data, error }, locked]) => {
      if (error) setProblem(error.code === '22P02' ? 'missing' : 'offline');
      else if (!data?.length) setProblem('missing');
      else if (data[0].status !== 'scheduled') setProblem('closed');
      else if (locked.data === true) setProblem('unpaid');
      else setInfo(data[0]);
    });
    return () => call.current?.close();
  }, [sessionId]);

  const ask = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setState('waiting');
    call.current = guestCall(sessionId, name.trim().slice(0, 60), { audio, video }, setRemote, setState, setPicture);
  };
  const leave = () => { call.current?.close(); call.current = null; setRemote(null); setState('ready'); };
  const with_ = info?.counsellor || 'your counsellor';

  if (problem || state === 'ended') return <div className="loading"><div className="stack14 center"><Logo /><p>{problem ? MESSAGE[problem] : 'The session has ended. You can close this page.'}</p></div></div>;
  if (!info) return <div className="loading">Loading…</div>;
  return (
    <div className="room">
      <header><div className="grow"><b className="f17">Session with {with_}</b><div>{wdm(dateIn(info.starts_at))}, {timeIn(info.starts_at)}</div></div></header>
      <div className="room-main solo">
        <div className={state === 'connected' ? 'tiles' : 'tiles lobby'}>
          {state === 'connected' && <div className="tile">{remote && <Video stream={remote} label={with_} off={!picture} />}{!picture && <span>Camera off</span>}<span className="nm">{with_}</span></div>}
          <div className={state === 'connected' ? 'tile self' : 'tile'}>{media.stream && media.cam ? <Video own stream={media.stream} label="Your camera" /> : <span>{media.blocked ? 'Camera and microphone are blocked. Allow them in your browser, then reload.' : 'Camera off'}</span>}<span className="nm">You</span></div>
          {state === 'ready' && <form className="pn stack14" onSubmit={ask}><label className="fl">Your name<input className="in" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label><button className="btn pri">Ask to join</button></form>}
          {state === 'waiting' && <div className="pn" role="status">Waiting for {with_} to let you in. Keep this page open.</div>}
        </div>
      </div>
      <footer>
        <button className={media.mic ? 'ctl' : 'ctl off'} aria-label={media.mic ? 'Mute microphone' : 'Unmute microphone'} disabled={!media.stream} onClick={() => media.setMic(!media.mic)}><Icon name="mic" size={22} off={!media.mic} /></button>
        <button className={media.cam ? 'ctl' : 'ctl off'} aria-label={media.cam ? 'Turn camera off' : 'Turn camera on'} disabled={!media.stream} onClick={() => media.setCam(!media.cam)}><Icon name="video" size={22} off={!media.cam} /></button>
        {state !== 'ready' && <button className="end-btn" onClick={leave}>Leave</button>}
      </footer>
    </div>
  );
}
