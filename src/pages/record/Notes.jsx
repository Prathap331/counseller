import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useRecord } from './Record';
import { NewNoteDialog, useNewNote } from './NewNote';
import { useStore, uid } from '../../data/Store';
import { stamp, useActions } from '../../data/actions';
import { Card, Empty, Pill, useUI } from '../../components/ui';
import { Tabs } from '../../components/shared';
import { TEMPLATES } from '../../data/noteTemplates';
import { SUPERVISOR } from '../../data/seed';
import { TODAY, dm, wdm } from '../../lib/dates';
import { KIND, endTime, noteTitle } from '../../data/selectors';
import { showVersions } from '../NoteEditor';

export const NOTE_STATUS = { draft: ['warn', 'Draft'], returned: ['warn', 'Returned'], awaiting: ['good', 'Awaiting co-sign'], finalized: ['good', 'Finalized'], cosigned: ['good', 'Co-signed'] };
const isDraft = (n) => n.status === 'draft' || n.status === 'returned';

export default function Notes() {
  const c = useRecord();
  const { state, update } = useStore();
  const act = useActions();
  const ui = useUI();
  const picker = useNewNote();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('all');
  const notes = state.notes.filter((n) => n.clientId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const test = (k) => (n) => k === 'all' || (k === 'draft' ? isDraft(n) : n.kind === k);
  const list = notes.filter(test(filter));
  const note = list.find((n) => n.id === params.get('note')) || list.find((n) => !isDraft(n)) || list[0];
  const kinds = ['child', 'individual', 'parent', 'joint', 'assessment'].filter((k) => notes.some((n) => n.kind === k));
  const tabs = [['all', 'All'], ...kinds.map((k) => [k, KIND[k]]), ['draft', 'Drafts']].map(([k, l]) => [k, `${l} · ${notes.filter(test(k)).length}`]);

  const addendum = () => ui.form({
    title: `Add addendum to ${noteTitle(state, note)} note`, sub: `${c.name} · ${dm(note.date)} · the original note is not changed`, submit: 'Sign & save addendum',
    fields: [{ name: 'reason', label: 'Reason', type: 'select', options: ['New information', 'Correction', 'Late entry'] }, { name: 'text', label: 'Addendum', type: 'textarea', rows: 5, required: true }],
    onSubmit: (v) => { update((d) => { const n = d.notes.find((x) => x.id === note.id); n.addenda.push({ id: uid(), date: dm(TODAY), by: act.me(), reason: v.reason, text: v.text }); n.versions.unshift({ at: stamp(), by: act.me(), text: `Addendum added (${v.reason.toLowerCase()})` }); }); ui.toast('Addendum saved'); }
  });

  const session = note && state.sessions.find((s) => s.id === note.sessionId);
  const tpl = note && TEMPLATES[note.tpl];
  return (
    <>
      <div className="wrap10"><Tabs label="Note type" items={tabs} value={filter} onChange={setFilter} /><button className="btn pri" onClick={picker.show}>+ New note</button></div>
      {!note ? <Card><Empty>No notes here yet.</Empty></Card> : (
        <div className="cols">
          <section className="card flush c1" aria-label="Notes">
            {list.map((n) => <button key={n.id} className={n.id === note.id ? 'nt on' : 'nt'} aria-current={n.id === note.id} onClick={() => setParams({ note: n.id })}><span className="hd"><b>{noteTitle(state, n)} · {KIND[n.kind]}</b><Pill tone={NOTE_STATUS[n.status][0]}>{NOTE_STATUS[n.status][1]}</Pill></span><small>{dm(n.date)} · {TEMPLATES[n.tpl].name}{n.addenda.length > 0 && ` · ${n.addenda.length} addend${n.addenda.length > 1 ? 'a' : 'um'}`}</small></button>)}
          </section>
          <article className="card c2w g16">
            <div className="hd top"><div><h2 className="f19">{noteTitle(state, note)} · {KIND[note.kind]}</h2><div className="sub">{wdm(note.date)}{session && ` · ${session.time}–${endTime(session)}`} · {tpl.name}</div></div>
              <div className="wrap8"><button className="btn" onClick={() => showVersions(ui, note, noteTitle(state, note))}>Version history</button>{isDraft(note) ? <button className="btn pri" onClick={() => act.openNote(note)}>Continue draft</button> : <button className="btn pri" onClick={addendum}>Add addendum</button>}</div></div>
            <div className="wrap8">{note.signedAt ? <Pill tone="good">Signed by {note.signedBy} · {note.signedAt}</Pill> : <Pill tone="warn">Not signed</Pill>}{note.cosignedAt && <Pill tone="good">Co-signed by {SUPERVISOR} · {note.cosignedAt}</Pill>}{note.status === 'awaiting' && <Pill tone="warn">Waiting for {SUPERVISOR}</Pill>}<Pill>{note.share ? 'Homework shared with guardians' : 'Not shared with guardians'}</Pill></div>
            {note.tpl === 'girp' && <div className="sec"><b>G · Goals addressed</b>{c.goals.filter((g) => note.goals.includes(g.id)).map((g) => g.title).join('; ') || '—'}</div>}
            {tpl.sections.map(([k, label]) => <div key={k} className="sec"><b>{k} · {label}</b>{note.fields[k] || '—'}</div>)}
            {note.tpl === 'narr' && <div className="sec"><b>{note.fields.form}</b>{note.fields.text || '—'}</div>}
            <div className="wrap8">{note.interventions.map((i) => <Pill key={i}>{i}</Pill>)}<Pill>Safety check: {note.safety === 'none' ? 'no concerns' : 'concern'}</Pill></div>
            {note.addenda.map((a) => <div key={a.id} className="note warn"><b className="tiny">Addendum · {a.date} · {a.by} · {a.reason}</b><br />{a.text}</div>)}
          </article>
        </div>
      )}
      {picker.open && <NewNoteDialog client={c} onClose={picker.hide} />}
    </>
  );
}
