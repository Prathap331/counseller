import { useActions } from '../data/actions';

export function RequestActions({ q }) {
  const act = useActions();
  return <div className="acts"><button className="btn pri grow" onClick={() => act.approveRequest(q)}>Approve</button><button className="btn grow" onClick={() => act.declineRequest(q)}>Decline</button></div>;
}
export function PackageActions({ p }) {
  const act = useActions();
  return <div className="acts"><button className="btn pri grow" onClick={() => act.confirmPackage(p)}>Confirm schedule</button><button className="btn" onClick={() => act.adjustPackage(p)}>Adjust</button></div>;
}
export const Tabs = ({ label, items, value, onChange }) => (
  <div role="group" aria-label={label} className="tbs">
    {items.map(([id, text]) => <button key={id} className={id === value ? 'tb on' : 'tb'} aria-pressed={id === value} onClick={() => onChange(id)}>{text}</button>)}
  </div>
);
export const Segments = ({ label, items, value, onChange }) => (
  <div role="group" aria-label={label} className="seg">
    {items.map(([id, text]) => <button key={id} className={id === value ? 'on' : ''} aria-pressed={id === value} onClick={() => onChange(id)}>{text}</button>)}
  </div>
);
