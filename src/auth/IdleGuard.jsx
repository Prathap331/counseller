import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ACTIVE_KEY, useAuth } from './AuthProvider';

const LIMIT = 7 * 24 * 60 * 60 * 1000;

// Signs out after 7 days without activity in any tab. Paused during a live session.
export default function IdleGuard() {
  const { signOut } = useAuth();
  const inSession = useLocation().pathname.startsWith('/session/');

  useEffect(() => {
    const touch = () => localStorage.setItem(ACTIVE_KEY, String(Date.now()));
    const check = () => {
      const last = Number(localStorage.getItem(ACTIVE_KEY));
      if (last && Date.now() - last > LIMIT) { signOut(); return true; }
      return false;
    };
    if (inSession) {
      touch();
      const keep = setInterval(touch, 30_000);
      return () => clearInterval(keep);
    }
    if (check()) return undefined;
    touch();
    let next = 0;
    const onActivity = () => {
      if (Date.now() < next) return;
      if (check()) return;
      next = Date.now() + 5000;
      touch();
    };
    const events = ['pointermove', 'pointerdown', 'keydown', 'scroll'];
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true, capture: true }));
    const timer = setInterval(check, 15_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity, { capture: true }));
      clearInterval(timer);
    };
  }, [inSession, signOut]);

  return null;
}
