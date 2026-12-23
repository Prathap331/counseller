import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useStore } from '../data/Store';
import { useChat } from '../data/Chat';
import { useUI } from './ui';
import { bookedAfter } from '../data/db';
import { sessionLabel } from '../data/selectors';
import { TODAY, clock, mins, wdm } from '../lib/dates';
import { busyTimes } from '../lib/gcal';

// Reminders and new-booking alerts, shown while the website is open in a tab.
export function useAlerts(user) {
  const { state, update, latest } = useStore();
  const { toast } = useUI();
  const seen = useRef(null);
  const reminded = useRef(new Set());
  const { notify } = state.settings;
  const { chats, ready } = useChat();
  const { pathname } = useLocation();
  const unread = useRef(null);

  const tell = useRef(null);
  tell.current = (text) => {
    toast(text);
    try { if (document.hidden && window.Notification?.permission === 'granted') new Notification('Counsellor workspace', { body: text }); } catch { /* some phones don't allow this */ }
  };

  useEffect(() => {
    const ids = [...state.sessions.map((s) => s.id), ...state.requests.map((q) => q.id)];
    if (seen.current && notify.requests) {
      const fresh = bookedAfter(state, seen.current);
      const asks = state.requests.filter((q) => !seen.current.has(q.id));
      if (fresh.length) tell.current(fresh.length === 1 ? `New booking: ${sessionLabel(state, fresh[0])}, ${wdm(fresh[0].date)} ${fresh[0].time}` : `${fresh.length} new bookings`);
      else if (asks.length) tell.current('A parent asked to move a session. See To-do.');
    }
    seen.current = new Set([...(seen.current || []), ...ids]);
  }, [state, notify.requests]);

  // Names only, never the text. None during a session, as another family's name could show on a shared screen.
  useEffect(() => {
    if (!ready) return;
    const before = unread.current;
    unread.current = new Map(chats.map((c) => [c.key, c.unread]));
    if (!before || !notify.messages || pathname.startsWith('/session/') || (pathname === '/messages' && !document.hidden)) return;
    const from = chats.filter((c) => c.unread > (before.get(c.key) || 0));
    if (from.length) tell.current(from.length === 1 ? `New message from ${from[0].parentName}` : 'New messages from several families');
  }, [chats, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const check = () => {
      const st = latest.current;
      if (!st.settings.notify.reminders) return;
      st.sessions.filter((s) => s.date === TODAY && s.status === 'scheduled' && !reminded.current.has(s.id)).forEach((s) => {
        const left = mins(s.time) - mins(clock());
        if (left < 0 || left > 15) return;
        reminded.current.add(s.id);
        tell.current(`${sessionLabel(st, s)} at ${s.time}${left ? `, in ${left} min` : ', now'}`);
      });
    };
    check();
    const t = setInterval(check, 30_000);
    return () => clearInterval(t);
  }, [latest]);

  useEffect(() => {
    const read = () => busyTimes(user.id).then((busy) => {
      const st = latest.current;
      if (st.settings.gcal === Boolean(busy) && JSON.stringify(st.busy) === JSON.stringify(busy || [])) return;
      update((d) => { d.settings.gcal = Boolean(busy); d.busy = busy || []; });
    }).catch(() => {});
    read();
    const t = setInterval(read, 5 * 60_000);
    return () => clearInterval(t);
  }, [user.id, latest, update]);
}
