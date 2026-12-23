import { TODAY, addDays, dm, hhmm, mins, monthLabel, monthOf, prevMonth, weekday, wdm } from '../lib/dates';

export const byTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
export const clientOf = (st, id) => st.clients.find((c) => c.id === id);
export const sessionLabel = (st, s) => s.label || clientOf(st, s.clientId)?.name || 'Client';
export const live = (s) => s.status !== 'cancelled';
export const clientSessions = (st, id) => st.sessions.filter((s) => s.clientId === id).sort(byTime);
export const doneCount = (st, c) => (c.pkg ? c.pkg.base + st.sessions.filter((s) => s.pkgId === c.pkg.id && s.n && s.status === 'done').length : 0);
export const nextSession = (st, id) => clientSessions(st, id).find((s) => s.status === 'scheduled' && s.date >= TODAY);
export const noteFor = (st, sessionId) => st.notes.find((n) => n.sessionId === sessionId);
export const hasMoveRequest = (st, sessionId) => st.requests.some((q) => q.sessionId === sessionId);

export const KIND = { individual: 'Individual', child: 'Child', parent: 'Parent', joint: 'Joint / family', assessment: 'Assessment' };

export const progressText = (st, s) => {
  const c = clientOf(st, s.clientId);
  const pkg = s.n && st.packages.find((k) => k.id === s.pkgId);
  return pkg ? `Session ${s.n} of ${pkg.total}` : c && s.n ? `Session ${s.n}` : 'Single session';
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
export const todoCount = (st) => openNotes(st).length + st.requests.length + draftsOf(st).length;

// Packages whose drafted schedule still needs confirming.
export const draftsOf = (st) => st.packages.filter((k) => k.status === 'to_schedule' && k.slots?.length);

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

// Session numbers of a package that aren't booked yet. A cancelled session's number can be used again.
export function openNumbers(st, pkg) {
  if (!pkg) return [];
  const used = new Set(st.sessions.filter((s) => s.pkgId === pkg.id && live(s)).map((s) => s.n));
  return Array.from({ length: pkg.total }, (_, i) => i + 1).filter((n) => !used.has(n));
}

export function statsOf(st, slots) {
  const month = monthOf(TODAY);
  const done = (m) => st.sessions.filter((s) => s.status === 'done' && monthOf(s.date) === m).length;
  const count = done(month);
  const last = done(prevMonth(month));
  const missed = st.sessions.filter((s) => s.status === 'noshow' && monthOf(s.date) === month).length;
  const fresh = new Set(st.clients.filter((c) => monthOf(c.since) === month).map((c) => c.id));
  const left = (k) => k.total - st.sessions.filter((s) => s.pkgId === k.id && s.status === 'done').length;
  const again = st.packages.filter((k) => monthOf(k.boughtIso) === month && st.packages.some((o) => o.clientId === k.clientId && o !== k && o.boughtIso <= k.boughtIso && st.packages.indexOf(o) < st.packages.indexOf(k)));
  return {
    done: count, vsLast: `${count >= last ? '+' : '−'}${Math.abs(count - last)} vs last month`, up: count >= last, slots,
    newClients: fresh.size, newSessions: st.sessions.filter((s) => live(s) && fresh.has(s.clientId)).length,
    active: st.clients.filter((c) => c.status === 'active').length, finishing: st.packages.filter((k) => left(k) > 0 && left(k) <= 2).length,
    attendance: count + missed ? `${Math.round((count / (count + missed)) * 100)}%` : '—', missed, renewed: again.length, ended: st.packages.filter((k) => left(k) <= 0).length
  };
}

// Whether the parent has paid for a package on FirstSkill. "Received" is waiting for Razorpay to confirm it to the backend.
export const payText = (k) => (k.paid ? 'Paid' : k.reported ? 'Payment received' : 'Payment pending');

// Completed sessions at the counsellor's price, by month, newest first. A session is paid once a payout covers its date.
export function earningsOf(st, price) {
  const done = st.sessions.filter((s) => s.status === 'done').sort(byTime).reverse();
  const paidOn = (s) => st.payouts.find((p) => p.period_start <= s.date && s.date <= p.period_end);
  const months = [...new Set([monthOf(TODAY), ...done.map((s) => monthOf(s.date)), ...st.payouts.map((p) => monthOf(p.paid_on))])].sort().reverse();
  return months.map((id) => {
    const rows = done.filter((s) => monthOf(s.date) === id).map((s) => ({ id: s.id, date: dm(s.date), what: `${clientOf(st, s.clientId)?.code} · ${KIND[s.kind].toLowerCase()}, ${s.dur} min`, amount: s.fee ?? price ?? 0, paid: Boolean(paidOn(s)) }));
    const sum = (list) => list.reduce((n, r) => n + r.amount, 0);
    return { id, label: monthLabel(id), rows, earned: sum(rows), awaiting: sum(rows.filter((r) => !r.paid)), payouts: st.payouts.filter((p) => monthOf(p.paid_on) === id) };
  });
}
