import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useStore } from '../../data/Store';
import { stamp, useActions } from '../../data/actions';
import { NewNoteDialog, useNewNote } from './NewNote';
import { Avatar, Empty, Pill } from '../../components/ui';
import { TODAY } from '../../lib/dates';
import { initials } from '../../data/seed';
import { clientOf, nextSession } from '../../data/selectors';

const TABS = [['', 'Overview'], ['background', 'Background'], ['schedule', 'Schedule & package'], ['notes', 'Notes'], ['assessments', 'Assessments'], ['plan', 'Plan & goals'], ['family', 'Family & consent'], ['risk', 'Risk & safety']];
export const useRecord = () => useOutletContext();

// Records that a restricted section was opened. One entry per client, section and minute.
export function useAccessLog(client, section) {
  const { update } = useStore();
  const { me } = useActions();
  useEffect(() => {
    update((d) => {
      const entry = { clientId: client.id, section, by: me(), at: stamp() };
      const last = d.accessLog[0];
      if (last && last.clientId === entry.clientId && last.section === section && last.at === entry.at) return;
      d.accessLog.unshift(entry);
      d.accessLog.length = Math.min(d.accessLog.length, 200);
    });
  }, [client.id, section, update, me]);
}

export default function Record() {
  const { clientId } = useParams();
  const { state } = useStore();
  const act = useActions();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const picker = useNewNote();
  const client = clientOf(state, clientId);
  if (!client) return <Empty>That client isn't in your list. <Link to="/clients">Back to clients</Link></Empty>;
  const tab = pathname.split('/')[3] || '';
  const next = nextSession(state, client.id);
  const canMessage = client.guardians.length === 0 || client.guardians.some((g) => g.access.messages);
  const facts = [client.id, client.age && `${client.age} yrs`, client.languages, client.concern].filter(Boolean).join(' · ');
  return (
    <>
      <div className="rec-hd">
        <div className="crumb"><Link to="/clients">Clients</Link> / {client.name} / {TABS.find(([t]) => t === tab)?.[1]}</div>
        <div className="rec-id">
          <Avatar name={initials(client.name)} tone="blue" size={56} />
          <div className="grow"><div className="wrap10"><h1 className="h26">{client.name}</h1><Pill tone={client.status === 'closed' ? 'mute' : 'good'}>{client.state}</Pill>{client.safety && <Pill tone="bad">Safety</Pill>}</div><div className="sub14">{facts}</div></div>
          <div className="wrap8">
            {canMessage && <button className="btn" onClick={() => act.openConversation(client.id)}>{client.guardians.length ? 'Message guardian' : 'Message client'}</button>}
            <button className="btn" onClick={picker.show}>Add note</button>
            {next?.date === TODAY && <button className="btn pri" onClick={() => navigate(`/session/${next.id}`)}>Join · {next.time}</button>}
          </div>
        </div>
        <nav aria-label="Client record" className="rec-tabs">{TABS.map(([t, label]) => <NavLink key={t} end to={t ? `/clients/${client.id}/${t}` : `/clients/${client.id}`}>{label}</NavLink>)}</nav>
      </div>
      <Outlet context={client} key={client.id} />
      {picker.open && <NewNoteDialog client={client} onClose={picker.hide} />}
    </>
  );
}
