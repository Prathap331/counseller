import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';

const PATHS = {
  heart: 'M12 21c-4-3-8-6-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 5-4 8-8 11z',
  video: 'M5 6h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM16 10l5-3v10l-5-3',
  alert: 'M12 3 2 20h20L12 3zM12 10v4M12 17v.5',
  search: 'M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM20 20l-3.5-3.5',
  lock: 'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V7a4 4 0 0 1 8 0v4',
  file: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6',
  clip: 'm21 12-8.5 8.5a5 5 0 0 1-7-7L14 5a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 8',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  screen: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 21h8M12 14V8M9 11l3-3 3 3',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 8v5M12 16v.5',
  gear: 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 14.1a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1z'
};
export const Icon = ({ name, size = 18, off }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />{off && <path d="M3 3l18 18" />}
  </svg>
);
export const Logo = () => <span className="logo"><Icon name="heart" /></span>;

export const Avatar = ({ name, photo, tone = 'green', size = 40 }) => (
  <span className={`av av-${tone}`} style={{ width: size, height: size, fontSize: size * 0.35 }}>
    {photo ? <img src={photo} alt="" /> : name}
  </span>
);
export const Pill = ({ tone = 'mute', children }) => <span className={`pill ${tone}`}>{children}</span>;
export const Bar = ({ pct, tone }) => <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className={tone} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} /></div>;
export const Empty = ({ children }) => <p className="empty">{children}</p>;
export const KV = ({ k, children }) => <div className="kv"><span>{k}</span><span>{children || <span className="muted">Not recorded</span>}</span></div>;

export function Card({ title, action, className = '', flush, id, children }) {
  return (
    <section id={id} className={`card ${flush ? 'flush' : ''} ${className}`}>
      {title && <div className="hd"><h2>{title}</h2>{action}</div>}
      {children}
    </section>
  );
}

export const Table = ({ head, min = 640, children }) => (
  <div className="scroll"><table className="t" style={{ minWidth: min }}>
    <thead><tr>{head.map((h, i) => (typeof h === 'string' ? <th key={h || i} scope="col">{h}</th> : <th key={h[0]} scope="col" className={h[1]}>{h[0]}</th>))}</tr></thead>
    <tbody>{children}</tbody>
  </table></div>
);

export function Dialog({ title, sub, onClose, children, wide }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el.open) el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className={wide ? 'dlg wide' : 'dlg'} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div><h2 id={id}>{title}</h2>{sub && <div className="sub">{sub}</div>}</div>
      {children}
    </dialog>
  );
}

function Field({ f, value, onChange }) {
  const props = { className: 'in', name: f.name, required: f.required, value, onChange: (e) => onChange(e.target.value) };
  if (f.type === 'check') return <label className="check"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />{f.label}</label>;
  let control;
  if (f.type === 'textarea') control = <textarea {...props} rows={f.rows || 4} placeholder={f.placeholder} />;
  else if (f.type === 'select') control = <select {...props}>{f.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}</select>;
  else control = <input {...props} type={f.type || 'text'} min={f.min} max={f.max} placeholder={f.placeholder} />;
  return <label className={f.half ? 'fl half' : 'fl'}>{f.label}{control}</label>;
}

const startValue = (f) => f.value ?? (f.type === 'check' ? false : f.type === 'select' ? [f.options[0]].flat()[0] : '');

function FormDialog({ cfg, onClose }) {
  const [values, setValues] = useState(() => Object.fromEntries(cfg.fields.map((f) => [f.name, startValue(f)])));
  const [error, setError] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const problem = cfg.onSubmit(values);
    if (problem) setError(problem); else onClose();
  };
  return (
    <Dialog title={cfg.title} sub={cfg.sub} onClose={onClose}>
      <form onSubmit={submit} className="dlg-form">
        {cfg.body}
        {cfg.fields.length > 0 && <div className="dlg-fields">{cfg.fields.map((f) => <Field key={f.name} f={f} value={values[f.name]} onChange={(v) => { setError(''); setValues((old) => ({ ...old, [f.name]: v })); }} />)}</div>}
        {error && <div className="note bad" role="alert">{error}</div>}
        <div className="dlg-act">
          <button type="button" className="btn" onClick={onClose}>{cfg.cancel || 'Cancel'}</button>
          <button className={cfg.danger ? 'btn danger' : 'btn pri'}>{cfg.submit || 'Save'}</button>
        </div>
      </form>
    </Dialog>
  );
}

const UICtx = createContext(null);
export const useUI = () => useContext(UICtx);

// ui.form({...}) opens a form dialog, ui.info({...}) a read-only one, ui.toast('...') a short message.
export function UIProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);
  const close = useCallback(() => setDialog(null), []);
  const api = useMemo(() => ({
    form: (cfg) => setDialog({ kind: 'form', cfg, key: Math.random() }),
    info: (cfg) => setDialog({ kind: 'info', cfg, key: Math.random() }),
    toast: (text) => setToast({ text })
  }), []);
  return (
    <UICtx.Provider value={api}>
      {children}
      {dialog?.kind === 'form' && <FormDialog key={dialog.key} cfg={dialog.cfg} onClose={close} />}
      {dialog?.kind === 'info' && (
        <Dialog key={dialog.key} title={dialog.cfg.title} sub={dialog.cfg.sub} onClose={close}>
          <div className="dlg-body">{dialog.cfg.body}</div>
          <div className="dlg-act"><button className="btn pri" onClick={close}>Close</button></div>
        </Dialog>
      )}
      <div className="toast-wrap" role="status" aria-live="polite">{toast && <div className="toast">{toast.text}</div>}</div>
    </UICtx.Provider>
  );
}

export function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

export function download(name, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
