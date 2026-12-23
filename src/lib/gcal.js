import { TODAY, addDays, dateIn, hhmm, mins, timeIn, toIso } from './dates';

// Reads only when you're busy in Google Calendar, never what the events are. Google's permission lasts an hour and is
// kept in this tab only, so it's asked for again after that. Needs VITE_GOOGLE_CLIENT_ID in .env.local.
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
const SCOPE = 'https://www.googleapis.com/auth/calendar.freebusy';
const KEY = 'counsellor-erp:gcal';

const script = () => new Promise((ok, no) => {
  if (window.google?.accounts?.oauth2) { ok(); return; }
  const s = Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true, onload: ok, onerror: () => no(new Error("Couldn't reach Google.")) });
  document.head.append(s);
});
const stored = () => { try { const t = JSON.parse(sessionStorage.getItem(KEY)); return t?.until > Date.now() ? t : null; } catch { return null; } };

export async function connect(userId) {
  if (!CLIENT_ID) throw new Error('Google Calendar needs VITE_GOOGLE_CLIENT_ID. See README.md.');
  await script();
  const token = await new Promise((ok, no) => {
    window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPE,
      callback: (r) => (r.error || !window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE) ? no(new Error('Google Calendar permission was not given.')) : ok(r)),
      error_callback: () => no(new Error('The Google window was closed.'))
    }).requestAccessToken();
  });
  sessionStorage.setItem(KEY, JSON.stringify({ value: token.access_token, until: Date.now() + (Number(token.expires_in) - 60) * 1000, userId }));
}
export function disconnect() {
  const t = stored();
  sessionStorage.removeItem(KEY);
  if (t) window.google?.accounts?.oauth2?.revoke(t.value);
}

// Busy times for the next two months, split by day. Null when not connected.
export async function busyTimes(userId) {
  const t = stored();
  if (!t || t.userId !== userId) return null;
  const res = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST', headers: { Authorization: `Bearer ${t.value}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ timeMin: toIso(addDays(TODAY, -7), '00:00'), timeMax: toIso(addDays(TODAY, 60), '00:00'), items: [{ id: 'primary' }] })
  });
  if (res.status === 401) { sessionStorage.removeItem(KEY); return null; }
  if (!res.ok) throw new Error('Google Calendar could not be read. Check that the Google Calendar API is enabled.');
  const { calendars } = await res.json();
  return (calendars.primary.busy || []).flatMap(({ start, end }) => {
    const out = [];
    for (let d = dateIn(start); d <= dateIn(end); d = addDays(d, 1)) {
      const from = d === dateIn(start) ? mins(timeIn(start)) : 0;
      const to = d === dateIn(end) ? mins(timeIn(end)) : 1440;
      if (to > from) out.push({ date: d, time: hhmm(from), dur: to - from, label: 'Busy · Google' });
    }
    return out;
  });
}
