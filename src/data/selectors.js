import { TODAY, addDays, hhmm, mins, weekday, wdm } from '../lib/dates';

export const byTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
export const clientOf = (st, id) => st.clients.find((c) => c.id === id);
export const sessionLabel = (st, s) => s.label || clientOf(st, s.clientId)?.name || 'Client';
export const live = (s) => s.status !== 'cancelled';
export const clientSessions = (st, id) => st.sessions.filter((s) => s.clientId === id).sort(byTime);
export const doneCount = (st, c) => (c.pkg ? c.pkg.base + st.sessions.filter((s) => s.clientId === c.id && s.n && s.status === 'done').length : 0);
export const nextSession = (st, id) => clientSessions(st, id).find((s) => s.status === 'scheduled' && s.date >= TODAY);
export const noteFor = (st, sessionId) => st.notes.find((n) => n.sessionId === sessionId);
export const hasMoveRequest = (st, sessionId) => st.requests.some((q) => q.sessionId === sessionId);

export const KIND = { individual: 'Individual', child: 'Child', parent: 'Parent', joint: 'Joint / family', assessment: 'Assessment' };

export const progressText = (st, s) => {
  const c = clientOf(st, s.clientId);
  return s.n && c?.pkg ? `Session ${s.n} of ${c.pkg.total}` : 'Single session';
};
export const noteTitle = (st, n) => {
  if (n.title) return n.title;
  const s = st.sessions.find((x) => x.id === n.sessionId);
  if (!s) return 'Contact note';
  return s.n ? `Session ${s.n}` : `Session on ${wdm(s.date)}`;
};

// Notes still to write or finish, most urgent first.
export function openNotes(st) {
  const items = [];
  st.notes.forEach((n) => {
    if (n.status !== 'draft' && n.status !== 'returned') return;
    items.push({ id: n.id, note: n, client: clientOf(st, n.clientId), title: noteTitle(st, n), date: n.date, tag: n.status === 'returned' ? 'Co-sign' : n.date < TODAY ? 'Overdue' : 'Today' });
  });
  st.sessions.forEach((s) => {
    if (s.status !== 'done' || noteFor(st, s.id)) return;
    items.push({ id: s.id, session: s, client: clientOf(st, s.clientId), title: s.n ? `Session ${s.n}` : 'Session', date: s.date, time: s.time, tag: s.date < TODAY ? 'Overdue' : 'Today' });
  });
  const rank = { Overdue: 0, Today: 1, 'Co-sign': 2 };
  return items.sort((a, b) => rank[a.tag] - rank[b.tag] || (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
}
export const todoCount = (st) => openNotes(st).length + st.requests.length + st.drafts.length;
export const unreadCount = (st) => st.conversations.reduce((n, c) => n + c.unread, 0);

export function clientFlag(st, c) {
  if (c.safety) return ['bad', 'Safety'];
  if (c.isNew) return ['info', 'New'];
  if (openNotes(st).some((o) => o.client?.id === c.id)) return ['warn', 'Note due'];
  return null;
}

export const hoursOn = (st, date) => { const d = weekday(date); return d === 0 ? null : d === 6 ? st.settings.sat : st.settings.week; };

// Why a slot can't be booked, or null when it is free.
export function slotProblem(st, date, time, dur, ignoreId) {
  const start = mins(time);
  const end = start + Number(dur);
  if (st.settings.leave.includes(date)) return `You're on leave on ${wdm(date)}.`;
  const hours = hoursOn(st, date);
  if (!hours) return `${wdm(date)} is outside your working days.`;
  if (start < mins(hours[0]) || end > mins(hours[1])) return `Outside your working hours on ${wdm(date)} (${hours[0]}–${hours[1]}).`;
  const hit = (b) => b.date === date && start < mins(b.time) + b.dur && end > mins(b.time);
  const other = st.sessions.find((s) => s.id !== ignoreId && live(s) && hit(s));
  if (other) return `Clashes with ${sessionLabel(st, other)} at ${other.time} on ${wdm(date)}.`;
  const busy = st.settings.gcal && st.busy.find(hit);
  if (busy) return `Busy in Google Calendar at ${busy.time} on ${wdm(date)}.`;
  return null;
}

// First free day at this time, starting from `date`.
export function freeDate(st, date, time, dur) {
  for (let i = 0; i < 14; i += 1) { const d = addDays(date, i); if (!slotProblem(st, d, time, dur)) return d; }
  return null;
}
export const endTime = (s) => hhmm(mins(s.time) + s.dur);
export const rupees = (n) => `₹${n.toLocaleString('en-IN')}`;
