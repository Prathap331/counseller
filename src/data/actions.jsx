import { useNavigate } from 'react-router-dom';
import { useMemo } from 'react';
import { useStore, uid } from './Store';
import { useUI } from '../components/ui';
import { TODAY, addDays, clock, dm, wdm } from '../lib/dates';
import { joinLink } from '../lib/call';
import { shortName } from './people';
import { KIND, byTime, clientOf, clientSessions, freeDate, noteFor, openNumbers, sessionLabel, slotProblem } from './selectors';

export const stamp = () => `${dm(TODAY)} ${clock()}`;
const KIND_OPTIONS = Object.entries(KIND);
const DURATIONS = [['50', '50 min'], ['60', '60 min'], ['90', '90 min']];

// Sessions a counsellor adds become rows in bookings, so the parent sees them on FirstSkill.
const newSession = (s) => ({ id: uid(), dur: 50, n: null, pkgId: null, status: 'scheduled', bookedBy: 'counsellor', bookedOn: TODAY, ...s });
// Takes a session's move requests off the list and remembers the answer to save.
const answer = (d, match, status) => {
  d.requests.filter(match).forEach((q) => { d.answered = { ...d.answered, [q.id]: status }; });
  d.requests = d.requests.filter((q) => !match(q));
};

const logChange = (c, text) => c.changes.unshift({ date: dm(TODAY), text });

export function newNote(draft, { id, clientId, sessionId = null, tpl = 'soap', fields = {}, me }) {
  const s = draft.sessions.find((x) => x.id === sessionId);
  draft.notes.unshift({
    id, clientId, sessionId, kind: s?.kind || 'individual', date: s?.date || TODAY, tpl, status: 'draft', fields,
    goals: [], interventions: [], clinical: 'Not assessed', safety: 'none', privateText: '', share: false,
    savedAt: clock(), signedAt: '', cosignedAt: '', comment: '', addenda: [], versions: [{ at: stamp(), by: me, text: 'Draft created' }]
  });
}

export function useActions() {
  const { update, latest } = useStore();
  const ui = useUI();
  const navigate = useNavigate();

  return useMemo(() => {
    const st = () => latest.current;
    const me = () => shortName(st().profile.name);
    const editClient = (id, fn) => update((d) => fn(clientOf(d, id), d));
    const editNotePath = (n) => `/clients/${n.clientId}/notes/${n.id}/edit`;

    const openNote = (n) => navigate(n.status === 'draft' || n.status === 'returned' ? editNotePath(n) : `/clients/${n.clientId}/notes?note=${n.id}`);

    const writeNote = (session, tpl) => {
      const existing = noteFor(st(), session.id);
      if (existing) { openNote(existing); return; }
      const id = uid();
      update((d) => newNote(d, { id, clientId: session.clientId, sessionId: session.id, tpl, me: me() }));
      navigate(`/clients/${session.clientId}/notes/${id}/edit`);
    };

    const contactNote = (clientId, tpl) => {
      const id = uid();
      update((d) => newNote(d, { id, clientId, tpl, me: me() }));
      navigate(`/clients/${clientId}/notes/${id}/edit`);
    };

    const newAppointment = (preset = {}) => {
      const active = st().clients.filter((c) => c.status === 'active');
      if (!active.length) { ui.toast('You have no clients yet. They appear here after their first booking.'); return; }
      ui.form({
        title: preset.clientId ? 'Book extra session' : 'New appointment',
        sub: 'Checked against your sessions, leave and calendar',
        submit: 'Book session',
        fields: [
          ...(preset.clientId ? [] : [{ name: 'clientId', label: 'Client', type: 'select', options: active.map((c) => [c.id, `${c.name} · ${c.code}`]) }]),
          { name: 'kind', label: 'Session type', type: 'select', options: KIND_OPTIONS },
          { name: 'date', label: 'Date', type: 'date', value: preset.date || TODAY, min: TODAY, required: true },
          { name: 'time', label: 'Start', type: 'time', value: preset.time || '15:00', required: true },
          { name: 'dur', label: 'Length', type: 'select', options: DURATIONS }
        ],
        onSubmit: (v) => {
          const problem = slotProblem(st(), v.date, v.time, v.dur);
          if (problem) return problem;
          const clientId = preset.clientId || v.clientId;
          update((d) => {
            d.sessions.push(newSession({ clientId, date: v.date, time: v.time, dur: Number(v.dur), kind: v.kind }));
            logChange(clientOf(d, clientId), `Extra session booked for ${wdm(v.date)}, ${v.time}.`);
          });
          ui.toast(`Booked for ${wdm(v.date)}, ${v.time}`);
          return null;
        }
      });
    };

    const moveSession = (s) => ui.form({
      title: 'Move session', sub: `${sessionLabel(st(), s)} · now ${wdm(s.date)}, ${s.time}`, submit: 'Move session',
      fields: [
        { name: 'date', label: 'New date', type: 'date', value: s.date, min: TODAY, required: true },
        { name: 'time', label: 'New start', type: 'time', value: s.time, required: true },
        { name: 'reason', label: 'Reason (optional)' }
      ],
      onSubmit: (v) => {
        const problem = slotProblem(st(), v.date, v.time, s.dur, s.id);
        if (problem) return problem;
        applyMove(s, v.date, v.time, v.reason);
        ui.toast(`Moved to ${wdm(v.date)}, ${v.time}`);
        return null;
      }
    });

    const applyMove = (s, date, time, reason) => update((d) => {
      const target = d.sessions.find((x) => x.id === s.id);
      target.movedFrom = target.date === date ? target.time : `${dm(target.date)}, ${target.time}`;
      target.date = date;
      target.time = time;
      answer(d, (q) => q.sessionId === s.id && q.toDate === date && q.toTime === time, 'approved');
      answer(d, (q) => q.sessionId === s.id, 'declined');
      logChange(clientOf(d, s.clientId), `${s.n ? `Session ${s.n}` : 'Session'} moved from ${dm(s.date)}, ${s.time} to ${dm(date)}, ${time}${reason ? ` (${reason})` : ''}.`);
    });

    // For sessions that weren't ended from the video room, for example when the call moved to the phone.
    const closeSession = (s) => ui.form({
      title: 'How did it go?', sub: `${sessionLabel(st(), s)} · ${wdm(s.date)}, ${s.time}`, submit: 'Save',
      fields: [{ name: 'status', label: 'Attendance', type: 'select', options: [['done', 'Attended'], ['noshow', "Client didn't come (no-show)"]] }],
      onSubmit: (v) => {
        update((d) => {
          const target = d.sessions.find((x) => x.id === s.id);
          target.status = v.status;
          if (v.status === 'done') { target.minutes = s.dur; clientOf(d, s.clientId).isNew = false; }
          answer(d, (q) => q.sessionId === s.id, 'declined');
        });
        ui.toast(v.status === 'done' ? 'Marked as attended. The note is in your To-do.' : 'Marked as a no-show');
      }
    });

    const cancelSession = (s) => ui.form({
      title: 'Cancel this session?', sub: `${sessionLabel(st(), s)} · ${wdm(s.date)}, ${s.time}`, submit: 'Cancel session', danger: true, cancel: 'Keep it',
      fields: [{ name: 'reason', label: 'Reason', required: true }],
      onSubmit: (v) => {
        update((d) => {
          d.sessions.find((x) => x.id === s.id).status = 'cancelled';
          answer(d, (q) => q.sessionId === s.id, 'declined');
          logChange(clientOf(d, s.clientId), `${s.n ? `Session ${s.n}` : 'Session'} on ${dm(s.date)} cancelled (${v.reason}).`);
        });
        ui.toast('Session cancelled');
      }
    });

    const pickAndMove = (clientId) => {
      const open = clientSessions(st(), clientId).filter((s) => s.status === 'scheduled' && s.date >= TODAY);
      if (!open.length) { ui.toast('No upcoming sessions to move'); return; }
      ui.form({
        title: 'Move a session', submit: 'Choose new time',
        fields: [{ name: 'id', label: 'Session', type: 'select', options: open.map((s) => [s.id, `${s.n ? `${s.n} · ` : ''}${wdm(s.date)}, ${s.time}`]) }],
        onSubmit: (v) => { setTimeout(() => moveSession(open.find((s) => s.id === v.id))); }
      });
    };

    const addSessions = (clientId) => {
      const c = clientOf(st(), clientId);
      const list = clientSessions(st(), clientId).filter((s) => s.status !== 'cancelled');
      const last = list[list.length - 1];
      const open = openNumbers(st(), c.pkg);
      ui.form({
        title: 'Add sessions', sub: `Books one session a week and skips days that clash${open.length ? `. ${open.length} package session${open.length > 1 ? 's' : ''} left to book` : ''}`, submit: 'Add sessions',
        fields: [
          { name: 'count', label: 'How many', type: 'number', value: 2, min: 1, max: 20, required: true },
          { name: 'date', label: 'Starting', type: 'date', value: addDays(last && last.date > TODAY ? last.date : TODAY, 7), min: TODAY, required: true },
          { name: 'time', label: 'Start time', type: 'time', value: last?.time || '15:00', required: true },
          { name: 'kind', label: 'Session type', type: 'select', options: KIND_OPTIONS, value: last?.kind }
        ],
        onSubmit: (v) => {
          const sim = structuredClone(st());
          const made = [];
          for (let i = 0; i < Number(v.count); i += 1) {
            const date = freeDate(sim, addDays(v.date, i * 7), v.time, 50);
            if (!date) return `No free day at ${v.time} near ${wdm(addDays(v.date, i * 7))}.`;
            const s = newSession({ clientId, date, time: v.time, kind: v.kind, n: open[i] || null, pkgId: open[i] ? c.pkg.id : null });
            sim.sessions.push(s);
            made.push(s);
          }
          editClient(clientId, (cl, d) => {
            d.sessions.push(...made);
            logChange(cl, `${made.length} session${made.length > 1 ? 's' : ''} added from ${dm(made[0].date)}.`);
          });
          ui.toast(`${made.length} session${made.length > 1 ? 's' : ''} added`);
          return null;
        }
      });
    };

    const approveRequest = (q) => {
      const s = st().sessions.find((x) => x.id === q.sessionId);
      const problem = slotProblem(st(), q.toDate, q.toTime, s.dur, s.id);
      if (problem) { ui.toast(problem); return; }
      applyMove(s, q.toDate, q.toTime, q.reason);
      ui.toast(`Moved to ${wdm(q.toDate)}, ${q.toTime}`);
    };
    const declineRequest = (q) => { update((d) => { answer(d, (x) => x.id === q.id, 'declined'); }); ui.toast('Request declined'); };

    const confirmPackage = (p) => {
      const sim = structuredClone(st());
      for (const slot of p.slots) {
        const problem = slotProblem(sim, slot.date, slot.time, 50);
        if (problem) { ui.toast(`Session ${slot.n}: ${problem}`); return; }
        sim.sessions.push({ id: `x${slot.n}`, clientId: p.clientId, date: slot.date, time: slot.time, dur: 50, status: 'scheduled' });
      }
      update((d) => {
        p.slots.forEach((slot) => d.sessions.push(newSession({ clientId: p.clientId, date: slot.date, time: slot.time, kind: slot.kind, n: slot.n, pkgId: p.id })));
        d.sessions.sort(byTime);
        const k = d.packages.find((x) => x.id === p.id);
        k.status = 'scheduled';
        k.slots = null;
        logChange(clientOf(d, p.clientId), `${p.slots.length}-session schedule confirmed.`);
      });
      ui.toast('Schedule confirmed and added to your calendar');
    };

    const adjustPackage = (p) => ui.form({
      title: 'Adjust schedule', sub: `${clientOf(st(), p.clientId).name}`, submit: 'Save schedule',
      fields: p.slots.flatMap((s) => [
        { name: `d${s.n}`, label: `Session ${s.n}`, type: 'date', value: s.date, min: TODAY, required: true, half: true },
        { name: `t${s.n}`, label: 'Start', type: 'time', value: s.time, required: true, half: true }
      ]),
      onSubmit: (v) => {
        const sim = structuredClone(st());
        for (const s of p.slots) {
          const problem = slotProblem(sim, v[`d${s.n}`], v[`t${s.n}`], 50);
          if (problem) return `Session ${s.n}: ${problem}`;
          sim.sessions.push({ id: `x${s.n}`, clientId: p.clientId, date: v[`d${s.n}`], time: v[`t${s.n}`], dur: 50, status: 'scheduled' });
        }
        update((d) => {
          d.packages.find((x) => x.id === p.id).slots.forEach((s) => {
            if (s.date !== v[`d${s.n}`] || s.time !== v[`t${s.n}`]) s.moved = 'adjusted';
            s.date = v[`d${s.n}`];
            s.time = v[`t${s.n}`];
          });
        });
        ui.toast('Schedule updated. Confirm it when you are ready.');
        return null;
      }
    });

    // Gives a client one of the counsellor's packages and drafts its weekly schedule.
    const assignPackage = (clientId) => {
      const c = clientOf(st(), clientId);
      const { catalogue } = st();
      if (!catalogue.length) { ui.toast('You have no active packages. They come from the packages table in Supabase.'); return; }
      const last = clientSessions(st(), clientId).filter((s) => s.status !== 'cancelled').at(-1);
      const size = (k) => (k.child_sessions || 0) + (k.parent_sessions || 0);
      ui.form({
        title: 'Add a package', sub: `${c.name} · drafts one session a week and skips days that clash. The parent pays on FirstSkill before the next session.`, submit: 'Draft schedule',
        fields: [
          { name: 'id', label: 'Package', type: 'select', options: catalogue.map((k) => [k.id, `${k.package_name}${k.program ? ` · ${k.program}` : ''} · ${size(k)} sessions`]) },
          { name: 'date', label: 'First session', type: 'date', value: addDays(last && last.date > TODAY ? last.date : TODAY, 7), min: TODAY, required: true, half: true },
          { name: 'time', label: 'Start', type: 'time', value: last?.time || '15:00', required: true, half: true }
        ],
        onSubmit: (v) => {
          const k = catalogue.find((x) => x.id === v.id);
          const total = size(k);
          const sim = structuredClone(st());
          const slots = [];
          for (let i = 0; i < total; i += 1) {
            const want = addDays(v.date, i * 7);
            const date = freeDate(sim, want, v.time, 50);
            if (!date) return `No free day at ${v.time} near ${wdm(want)}.`;
            const share = (n) => Math.floor((n * (k.parent_sessions || 0)) / total); // spreads the parent sessions out evenly
            slots.push({ n: i + 1, date, time: v.time, kind: share(i + 1) > share(i) ? 'parent' : c.childId ? 'child' : 'individual', moved: date === want ? '' : `moved from ${wdm(want)}` });
            sim.sessions.push({ id: `x${i}`, clientId, date, time: v.time, dur: 50, status: 'scheduled' });
          }
          const price = Number(k.total_amount) / total || Number(k.session_amount);
          const p = { id: uid(), clientId, packageId: k.id, name: k.package_name, total, base: 0, price: Math.round(price * 100) / 100, paid: false, validIso: null, validUntil: '', bought: dm(TODAY), boughtIso: TODAY,
            summary: `${k.child_sessions || 0} child · ${k.parent_sessions || 0} parent${k.program ? ` · ${k.program}` : ''}`, slots, status: 'to_schedule' };
          update((d) => { d.packages.push(p); clientOf(d, clientId).pkg = p; logChange(clientOf(d, clientId), `${p.name} added.`); });
          if (st().settings.askPackage) ui.toast('Schedule drafted. Confirm it in To-do or Calendar.');
          else confirmPackage(p);
          return null;
        }
      });
    };

    const copyJoinLink = async (s) => {
      const link = joinLink(s.id);
      try { await navigator.clipboard.writeText(link); ui.toast('Join link copied. Send it to the parent or client.'); } catch { ui.info({ title: 'Join link', body: <p className="lh">{link}</p> }); }
    };

    const raiseConcern = (clientId) => ui.form({
      title: 'Raise a safety concern', sub: 'Adds a safety flag and a follow-up due today', submit: 'Raise concern', danger: true,
      fields: [{ name: 'text', label: 'What are you concerned about?', type: 'textarea', required: true }],
      onSubmit: (v) => {
        editClient(clientId, (c, d) => {
          c.safety = true;
          c.risk.escalations.unshift({ id: uid(), date: dm(TODAY), type: 'Concern raised', text: v.text });
          d.followups.unshift({ id: uid(), clientId, title: `Safety follow-up · ${c.name} (${c.code})`, due: 'Due today', tab: 'risk', action: 'Open', safety: true, done: false });
        });
        ui.toast('Concern recorded');
        navigate(`/clients/${clientId}/risk`);
      }
    });

    return {
      me, editClient, openNote, writeNote, contactNote, newAppointment, moveSession, cancelSession, pickAndMove, addSessions,
      approveRequest, declineRequest, confirmPackage, assignPackage, copyJoinLink, closeSession, adjustPackage, raiseConcern
    };
  }, [update, latest, ui, navigate]);
}
