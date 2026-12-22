import { useCallback, useState } from 'react';
import { useStore } from '../../data/Store';
import { useActions } from '../../data/actions';
import { Dialog } from '../../components/ui';
import { TEMPLATES } from '../../data/noteTemplates';
import { TODAY, dayOrToday } from '../../lib/dates';
import { KIND, clientSessions, noteFor } from '../../data/selectors';

export function useNewNote() {
  const [open, setOpen] = useState(false);
  return { open, show: useCallback(() => setOpen(true), []), hide: useCallback(() => setOpen(false), []) };
}

export function NewNoteDialog({ client, onClose }) {
  const { state } = useStore();
  const act = useActions();
  const sessions = clientSessions(state, client.id)
    .filter((s) => s.date <= TODAY && s.status !== 'cancelled' && s.status !== 'noshow')
    .filter((s) => { const n = noteFor(state, s.id); return !n || n.status === 'draft' || n.status === 'returned'; }).reverse();
  const [pick, setPick] = useState(sessions[0]?.id || '');
  const [tpl, setTpl] = useState('soap');
  const chosen = sessions.find((s) => s.id === pick);
  const hasDraft = chosen && noteFor(state, chosen.id);
  const start = () => { onClose(); if (chosen) act.writeNote(chosen, tpl); else act.contactNote(client.id, tpl); };
  return (
    <Dialog title={`New note for ${client.name}`} sub="Which session is this note for?" onClose={onClose}>
      <div className="opts">
        {sessions.map((s) => <label key={s.id} className={pick === s.id ? 'opt on' : 'opt'}><input type="radio" name="ses" checked={pick === s.id} onChange={() => setPick(s.id)} /><span><b>{s.n ? `Session ${s.n} · ` : ''}{dayOrToday(s.date)} {s.time}</b> · {KIND[s.kind].toLowerCase()}<br /><span className={noteFor(state, s.id) ? 'sub wt' : 'sub'}>{noteFor(state, s.id) ? 'Draft exists — opens the draft' : 'No note yet'}</span></span></label>)}
        <label className={pick === '' ? 'opt on' : 'opt'}><input type="radio" name="ses" checked={pick === ''} onChange={() => setPick('')} /><span><b>Not linked to a session</b><br /><span className="sub">Phone call, school contact or other contact note</span></span></label>
      </div>
      {!hasDraft && <label className="fl">Template<select className="in" value={tpl} onChange={(e) => setTpl(e.target.value)}>{Object.entries(TEMPLATES).map(([k, t]) => <option key={k} value={k}>{t.name}{k === 'soap' ? ' (default)' : ''}</option>)}</select></label>}
      <div className="dlg-act"><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={start}>{hasDraft ? 'Open draft' : 'Start note'}</button></div>
    </Dialog>
  );
}
