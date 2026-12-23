import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { explain, load, save } from './db';

// All app data. It is read from Supabase at login, kept in `state`, and every change is saved back a moment later.
const StoreCtx = createContext(null);
export const useStore = () => useContext(StoreCtx);
export const uid = () => crypto.randomUUID();

const SAVE_AFTER = 600;
const RETRY_AFTER = 8000;
const REFRESH_EVERY = 60_000;

export function StoreProvider({ user, children }) {
  const [state, setState] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const latest = useRef(null);
  const db = useRef({ saved: null, exists: null, version: 0, savedVersion: 0, busy: null, timer: 0, closed: false });

  const show = useCallback((next) => { latest.current = next; setState(next); }, []);

  const flush = useCallback(async () => {
    const d = db.current;
    clearTimeout(d.timer);
    while (d.busy) await d.busy;
    if (!latest.current || d.savedVersion === d.version) return null;
    d.busy = (async () => {
      const { version } = d;
      let error;
      try { error = await save(latest.current, user, d.saved, d.exists); } catch (e) { error = e; }
      if (!error) d.savedVersion = version;
      return error;
    })();
    const error = await d.busy;
    d.busy = null;
    if (d.closed) return error;
    setSaveError(error ? explain(error) : '');
    if (d.savedVersion !== d.version) d.timer = setTimeout(flush, error ? RETRY_AFTER : SAVE_AFTER);
    return error;
  }, [user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Edit a copy: update((draft) => { draft.profile.name = 'x'; })
  const update = useCallback((edit) => {
    const draft = structuredClone(latest.current);
    edit(draft);
    const d = db.current;
    d.version += 1;
    show(draft);
    clearTimeout(d.timer);
    d.timer = setTimeout(flush, SAVE_AFTER);
  }, [flush, show]);

  // Brings in new bookings and changes made elsewhere, unless something here is still being saved.
  const refresh = useCallback(async () => {
    const d = db.current;
    const { version } = d;
    if (d.busy || d.savedVersion !== version) return;
    const got = await load(user);
    if (d.closed || d.busy || d.version !== version) return;
    d.saved = got.saved;
    d.exists = got.exists;
    const old = latest.current;
    if (old) {
      Object.assign(got.state.profile, { name: old.profile.name, title: old.profile.title, photo: old.profile.photo });
      got.state.busy = old.busy;
      got.state.settings.gcal = old.settings.gcal;
    }
    show(got.state);
    setLoadError('');
  }, [user.id, show]); // eslint-disable-line react-hooks/exhaustive-deps

  const first = useCallback(() => { setLoadError(''); refresh().catch((e) => { console.error(e); setLoadError(explain(e)); }); }, [refresh]);

  useEffect(() => {
    const d = db.current;
    d.closed = false;
    first();
    const again = () => { if (document.visibilityState === 'visible' && latest.current) refresh().catch(() => {}); };
    const onVisible = () => { if (document.visibilityState === 'hidden') flush(); else again(); };
    const warn = (e) => { if (d.savedVersion !== d.version) e.preventDefault(); };
    const timer = setInterval(again, REFRESH_EVERY);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('beforeunload', warn);
    return () => {
      flush();
      d.closed = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('beforeunload', warn);
    };
  }, [first, refresh, flush]);

  const value = useMemo(() => ({ state, update, latest, flush, refresh }), [state, update, flush, refresh]);
  if (!state) return <div className="loading">{loadError ? <div className="stack14"><div className="note bad" role="alert">{loadError}</div><button className="btn" onClick={first}>Try again</button></div> : 'Loading…'}</div>;
  return (
    <StoreCtx.Provider value={value}>
      {saveError && <div className="note bad" role="alert">Your last changes are not saved yet. {saveError} <button className="lk" onClick={flush}>Try again</button></div>}
      {children}
    </StoreCtx.Provider>
  );
}
