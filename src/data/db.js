import { supabase } from '../lib/supabase';
import { LONG_DAYS, TODAY, addDays, dateIn, dm, hhmm, mins, stampOf, timeIn, toIso, weekday } from '../lib/dates';

// Turns the Supabase tables into the app's `state`, and `state` back into rows. Tables: supabase/setup.sql.

export const explain = (error) => {
  if (['42P01', '42703', 'PGRST200', 'PGRST202', 'PGRST204', 'PGRST205'].includes(error.code)) return 'The database is not set up yet. Run supabase/setup.sql in the Supabase SQL Editor, then try again.';
  if (error.code === '42501') return "The database didn't allow that. Run the latest supabase/setup.sql in the Supabase SQL Editor, then try again.";
  return /fetch|network/i.test(error.message || '') || !error.message ? "Couldn't reach the server." : error.message;
};

// JSON columns arrive as objects, or as text if the backend saved them that way.
const object = (v) => { try { const o = typeof v === 'string' ? JSON.parse(v) : v; return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));

async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
// Supabase returns at most 1000 rows at a time.
async function every(make) {
  const out = [];
  for (;;) {
    const page = await run(make().range(out.length, out.length + 999));
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

const NO_ACCESS = { schedule: false, messages: false, summaries: false, assessments: false };
function guardiansOf(p, stored) {
  const live = [];
  if (p.parent_name || p.parent_email) live.push({ id: 'parent', name: p.parent_name || p.parent_email, relation: p.relationship || (p.child_id ? 'Parent' : 'Account holder'), role: 'primary guardian', phone: p.mobile || '' });
  const second = object(p.second_parent);
  if (second.fullName) live.push({ id: 'parent2', name: second.fullName, relation: second.relationship || 'Parent', role: 'guardian', phone: second.mobile || '' });
  // Contact details follow the parent's FirstSkill profile. Access choices are the counsellor's.
  const kept = stored || [];
  return [
    ...live.map((g) => ({ verified: false, access: { ...NO_ACCESS, schedule: g.id === 'parent' }, ...kept.find((k) => k.id === g.id), ...g })),
    ...kept.filter((k) => !live.some((g) => g.id === k.id))
  ];
}

const merge = (base, over) => Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(over || {})])].map((k) => [k, { ...base[k], ...over?.[k] }]));

function clientOf(p, r = {}, booked, pkg) {
  const about = { ...object(booked?.user_about), ...object(booked?.about) };
  const parent = p.parent_name || p.parent_email;
  const name = p.name || (parent ? `${p.child_id ? 'Child of ' : ''}${parent}` : 'Client');
  const symptoms = p.symptoms || about.symptoms || [];
  const age = p.age ?? about.age ?? null;
  const helpWith = p.help_with || '';
  const seen = p.seen_before ?? about.seenBefore;
  const status = r.status || 'active';
  return {
    id: p.client_id, code: `CL-${p.client_id.slice(0, 4).toUpperCase()}`, userId: p.user_id, childId: p.child_id,
    name, age, since: dateIn(p.since), concern: [helpWith, symptoms[0]].filter(Boolean).join(' · '), service: helpWith || 'Counselling',
    status, state: status === 'closed' ? 'Closed' : 'Active', safety: Boolean(r.safety), pkg,
    prep: { last: '', aim: '', chips: [], ...r.prep },
    guardians: guardiansOf(p, r.guardians),
    background: merge({
      personal: drop({ 'Full name': name, 'Date of birth · age': age && `${age} yrs`, Contact: [parent, p.mobile].filter(Boolean).join(' · '), Registered: dm(dateIn(p.since)) }),
      concerns: drop({ Primary: helpWith, Secondary: symptoms.join(', '), Onset: p.duration || about.duration, "Parent's complaint": p.concern_note || about.concern_note }),
      clinical: drop({ 'Previous therapy': seen === true ? 'Has seen a professional before' : seen === false ? 'None reported' : '' })
    }, r.background),
    backgroundUpdated: r.background_updated || {},
    goals: r.goals || [], activities: r.activities || [],
    plan: { version: 1, approved: '', review: '', formulation: '', approach: [], estimated: '', frequency: '', mix: '', milestones: [], discharge: [], referral: '', history: [], ...r.plan },
    pending: r.pending || [], completed: r.completed || [], scores: r.scores || [],
    consents: r.consents || [], observations: r.observations || [], documents: r.documents || [],
    risk: { level: 'Not assessed', reviewed: '', by: '', history: [], factors: [], protective: [], safetyPlan: null, escalations: [], incidents: [], ...r.risk },
    changes: r.changes || []
  };
}

function sessionOf(b, client) {
  const t = object(b.time);
  const start = Date.parse(t.from_time);
  if (Number.isNaN(start)) { console.warn(`Booking ${b.id} is hidden because its time can't be read.`); return null; }
  const end = Date.parse(t.to_time);
  return {
    id: b.session_ref, clientId: client.id, date: dateIn(start), time: timeIn(start), dur: end > start ? Math.round((end - start) / 60000) : 50,
    kind: b.kind || (client.age === null || client.age < 18 ? (client.childId ? 'child' : 'individual') : 'individual'), savedKind: b.kind,
    n: b.session_no, pkgId: b.client_package_id, status: b.status, minutes: b.minutes, movedFrom: b.moved_from || undefined,
    bookedBy: b.booked_by, fee: b.fee, bookedOn: dateIn(b.created_at), savedTime: t
  };
}

const packageOf = (k) => ({ id: k.id, clientId: k.client_id, packageId: k.package_id, name: k.name, total: k.total, base: 0, price: k.session_price, amount: k.amount ?? null, paid: k.paid, reported: Boolean(k.reported_at), summary: k.summary || '', validIso: k.valid_until, validUntil: k.valid_until ? dm(k.valid_until) : '', slots: k.slots, status: k.status, bought: dm(dateIn(k.created_at)), boughtIso: dateIn(k.created_at) });

const HOURS = { week: ['09:00', '19:00'], sat: ['09:00', '13:00'] };

export async function load(user) {
  const own = (table) => supabase.from(table).select('*').eq('counsellor_id', user.id);
  const [people, booked, records, packages, notes, followups, moves, settings, log, payouts, catalogue] = await Promise.all([
    run(supabase.rpc('counsellor_clients')),
    every(() => supabase.from('bookings').select('*').eq('psychologist_id', user.id).order('id')),
    every(() => own('client_records').order('client_id')),
    every(() => own('client_packages').order('created_at').order('id')),
    every(() => own('session_notes').order('note_date', { ascending: false }).order('id')),
    every(() => own('followups').order('created_at', { ascending: false }).order('id')),
    run(own('reschedule_requests').eq('status', 'open').order('created_at')),
    run(own('counsellor_settings').maybeSingle()),
    run(own('record_access_log').order('viewed_at', { ascending: false }).limit(200)),
    run(own('counsellor_payouts').order('paid_on', { ascending: false })),
    run(supabase.from('packages').select('*').eq('counseller_id', user.id).eq('is_active', true))
  ]);
  const recordOf = new Map(records.map((r) => [r.client_id, r]));
  const bought = packages.map(packageOf);
  const lastBooking = new Map();
  booked.forEach((b) => { if (b.booked_by !== 'counsellor') lastBooking.set(b.child_id || b.user_id, b); });
  const clients = people.map((p) => clientOf(p, recordOf.get(p.client_id), lastBooking.get(p.client_id), bought.filter((k) => k.clientId === p.client_id).at(-1) || null));
  const byId = new Map(clients.map((c) => [c.id, c]));
  const sessions = booked.map((b) => { const c = byId.get(b.child_id || b.user_id); return c ? sessionOf(b, c) : null; }).filter(Boolean);
  const known = new Set(sessions.map((s) => s.id));
  clients.forEach((c) => { c.isNew = c.status === 'active' && !sessions.some((s) => s.clientId === c.id && s.status === 'done'); });

  const s = settings || {};
  const state = {
    profile: { name: user.user_metadata?.full_name || user.email.split('@')[0], title: 'Counsellor', photo: '', practice: s.practice || '', mobile: s.mobile || '', signature: s.signature || '' },
    settings: {
      gcal: false, ...HOURS, ...object(s.hours), leave: s.leave_days || [], askPackage: s.ask_package ?? true,
      notify: { reminders: true, requests: true, messages: true, ...object(s.notify) }, registration: s.registration || null, payoutRequest: s.payout_request || ''
    },
    clients, sessions,
    notes: notes.filter((n) => byId.has(n.client_id)).map((n) => ({ goals: [], interventions: [], fields: {}, tpl: 'soap', kind: 'individual', ...object(n.body), id: n.id, clientId: n.client_id, sessionId: n.session_ref, date: n.note_date, status: n.status, addenda: n.addenda || [], versions: n.versions || [] })),
    followups: followups.filter((f) => byId.has(f.client_id)).map((f) => ({ id: f.id, clientId: f.client_id, title: f.title, due: f.due, tab: f.tab, action: f.action, safety: f.safety, done: f.done })),
    requests: moves.filter((q) => known.has(q.session_ref)).map((q) => ({ id: q.id, sessionId: q.session_ref, toDate: dateIn(q.to_time), toTime: timeIn(q.to_time), reason: q.reason || 'not given' })),
    packages: bought, catalogue, payouts,
    accessLog: log.map((a) => ({ id: a.id, clientId: a.client_id, section: a.section, viewedAt: a.viewed_at, at: stampOf(a.viewed_at), by: 'You' })),
    busy: []
  };
  return { state, saved: rowsOf(state, user), exists: new Set([
    ...booked.map((b) => `bookings:${b.session_ref}`), ...records.map((r) => `client_records:${r.client_id}`), ...packages.map((k) => `client_packages:${k.id}`),
    ...notes.map((n) => `session_notes:${n.id}`), ...followups.map((f) => `followups:${f.id}`), ...moves.map((q) => `reschedule_requests:${q.id}`),
    ...log.map((a) => `record_access_log:${a.id}`), ...(settings ? [`counsellor_settings:${user.id}`] : [])
  ]) };
}

function timeOf(s) {
  const t = s.savedTime;
  const [from, to] = [Date.parse(t?.from_time), Date.parse(t?.to_time)];
  if (t && dateIn(from || 0) === s.date && timeIn(from || 0) === s.time && (Number.isNaN(to) || Math.round((to - from) / 60000) === s.dur || to <= from)) return t;
  const end = mins(s.time) + s.dur;
  return { id: null, day: LONG_DAYS[weekday(s.date)], from_time: toIso(s.date, s.time), to_time: toIso(end >= 1440 ? addDays(s.date, 1) : s.date, hhmm(end % 1440)) };
}

// What each table should hold for this state, in the order it must be saved. Keyed "table:id".
export function rowsOf(st, user) {
  const rows = new Map();
  const add = (table, id, row) => rows.set(`${table}:${id}`, row);
  const owner = new Map(st.clients.map((c) => [c.id, c]));
  st.packages.forEach((k) => add('client_packages', k.id, { id: k.id, client_id: k.clientId, package_id: k.packageId, name: k.name, total: k.total, session_price: k.price, summary: k.summary || null, valid_until: k.validIso || null, slots: k.slots || null, status: k.status }));
  st.sessions.forEach((s) => {
    const c = owner.get(s.clientId);
    add('bookings', s.id, { session_ref: s.id, psychologist_id: user.id, user_id: c.userId, child_id: c.childId, time: timeOf(s), status: s.status, kind: s.savedKind === null ? null : s.kind, client_package_id: s.pkgId || null, session_no: s.n || null, minutes: s.minutes ?? null, moved_from: s.movedFrom || null });
  });
  st.clients.forEach((c) => add('client_records', c.id, {
    client_id: c.id, status: c.status, safety: c.safety, prep: c.prep, guardians: c.guardians, background: c.background, background_updated: c.backgroundUpdated,
    goals: c.goals, activities: c.activities, plan: c.plan, pending: c.pending, completed: c.completed, scores: c.scores, consents: c.consents,
    observations: c.observations, documents: c.documents, risk: c.risk, changes: c.changes
  }));
  st.notes.forEach(({ id, clientId, sessionId, date, status, addenda, versions, ...body }) => add('session_notes', id, { id, client_id: clientId, session_ref: sessionId, note_date: date, status, body, addenda, versions }));
  st.followups.forEach((f) => add('followups', f.id, { id: f.id, client_id: f.clientId, title: f.title, due: f.due, tab: f.tab, action: f.action, safety: Boolean(f.safety), done: f.done }));
  st.accessLog.forEach((a) => add('record_access_log', a.id, { id: a.id, client_id: a.clientId, section: a.section, viewed_at: a.viewedAt }));
  st.requests.forEach((q) => add('reschedule_requests', q.id, { status: 'open' }));
  const { profile: p, settings: s } = st;
  add('counsellor_settings', user.id, {
    counsellor_id: user.id, practice: p.practice || null, mobile: p.mobile || null, signature: p.signature || null, hours: { week: s.week, sat: s.sat }, leave_days: s.leave,
    session_modes: ['Online'], ask_package: s.askPackage, notify: s.notify, registration: s.registration, payout_request: s.payoutRequest || null
  });
  return rows;
}

const KEY = { bookings: 'session_ref', client_records: 'client_id', counsellor_settings: 'counsellor_id' };
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// Sends what differs between `saved` and `state`, and updates `saved` row by row. Returns the first error, or null.
export async function save(state, user, saved, exists) {
  const next = rowsOf(state, user);
  let failed = null;
  for (const [key, row] of next) {
    const [table, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    const before = saved.get(key);
    const changed = before ? Object.fromEntries(Object.entries(row).filter(([k, v]) => !same(v, before[k]))) : row;
    if (before && !Object.keys(changed).length) continue;
    const change = (fields) => supabase.from(table).update(fields).eq(KEY[table] || 'id', id).select(KEY[table] || 'id');
    let res;
    if (exists.has(key)) res = await change(changed);
    else {
      res = await supabase.from(table).insert(row);
      if (res.error?.code === '23505' && table !== 'record_access_log') {
        const again = await change(table === 'bookings' ? { status: row.status } : row); // saved by another tab, or a retry
        if (!again.error && again.data?.length) res = again;
      }
    }
    if (res.error?.code === '23505' && table === 'record_access_log') res = {}; // an earlier try got through
    if (!res.error && res.data?.length === 0) res = { error: { message: 'A change could not be saved because its record was not found.' } };
    if (res.error) { console.error(`Saving ${table} failed:`, res.error); failed ||= res.error; continue; }
    saved.set(key, row);
    exists.add(key);
  }
  // A move request that has left the list was approved if its session is now at the time asked for.
  for (const key of [...saved.keys()].filter((k) => k.startsWith('reschedule_requests:') && !next.has(k))) {
    const status = state.answered?.[key.slice(20)] || 'declined';
    const { error } = await supabase.from('reschedule_requests').update({ status }).eq('id', key.slice(20));
    if (error) failed ||= error; else saved.delete(key);
  }
  return failed;
}

export const bookedAfter = (state, ids) => state.sessions.filter((s) => s.bookedBy === 'parent' && s.status === 'scheduled' && s.date >= TODAY && !ids.has(s.id));
