import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { makeSeed } from './seed';

// All app data lives here and is saved in this browser, separately for each signed-in user.
// To move to a real database, replace load/save and keep `state` and `update`.
const StoreCtx = createContext(null);
export const useStore = () => useContext(StoreCtx);

const keyFor = (user) => `counsellor-erp:v1:${user.id}`;

function load(user) {
  try {
    const raw = localStorage.getItem(keyFor(user));
    if (raw) return JSON.parse(raw);
  } catch { /* unreadable: start again from the sample data */ }
  return makeSeed(user);
}

export const uid = () => crypto.randomUUID();

export function StoreProvider({ user, children }) {
  const [state, setState] = useState(() => load(user));
  const [saveFailed, setSaveFailed] = useState(false);
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    try {
      localStorage.setItem(keyFor(user), JSON.stringify(state));
      setSaveFailed(false);
    } catch { setSaveFailed(true); }
  }, [state, user.id]);

  // Edit a copy: update((draft) => { draft.profile.name = 'x'; })
  const update = useCallback((edit) => setState((prev) => {
    const draft = structuredClone(prev);
    edit(draft);
    return draft;
  }), []);

  const value = useMemo(() => ({ state, update, latest }), [state, update]);
  return (
    <StoreCtx.Provider value={value}>
      {saveFailed && <div className="note bad" role="alert">Browser storage is full, so recent changes are not being saved. Remove an uploaded document to free space.</div>}
      {children}
    </StoreCtx.Provider>
  );
}
