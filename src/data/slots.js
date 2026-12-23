import { LONG_DAYS, TODAY, addDays, clock, dateIn, hhmm, mins, timeIn, toIso, weekday } from '../lib/dates';

// counseller_profiles."Availability" is a list of one-hour weekly slots:
// { id: 'slot_mon_1000', day: 'Monday', from_time: '2026-12-28T10:00:00+05:30', to_time: '2026-12-28T11:00:00+05:30' }
// The dates are the next time each slot comes round. The database moves them on once they pass.
const SLOT = 60;
const short = (day) => day.slice(0, 3);
const valid = (s) => s && typeof s === 'object' && !Number.isNaN(Date.parse(s.from_time)) && !Number.isNaN(Date.parse(s.to_time));
export const slotList = (availability) => (Array.isArray(availability) ? availability.filter(valid) : []);

// The next date for a weekday and start time, today included if the time hasn't passed.
function nextDate(day, time) {
  const ahead = (LONG_DAYS.indexOf(day) - weekday(TODAY) + 7) % 7;
  return addDays(TODAY, ahead === 0 && time <= clock() ? 7 : ahead);
}

// days: ['Mon', 'Wed'], from and to: '10:00', '16:00'
export function makeSlots(days, from, to) {
  return LONG_DAYS.filter((day) => days.includes(short(day)))
    .sort((a, b) => ((LONG_DAYS.indexOf(a) + 6) % 7) - ((LONG_DAYS.indexOf(b) + 6) % 7))
    .flatMap((day) => {
      const out = [];
      for (let m = mins(from); m + SLOT <= mins(to); m += SLOT) {
        const start = hhmm(m);
        const date = nextDate(day, start);
        out.push({ id: `slot_${short(day).toLowerCase()}_${start.replace(':', '')}`, day, from_time: toIso(date, start), to_time: toIso(date, hhmm(m + SLOT)) });
      }
      return out;
    });
}

// The form's days and hours, read back from the saved slots.
export function slotHours(availability) {
  const list = slotList(availability);
  if (!list.length) return { days: [], from: '', to: '' };
  return {
    days: [...new Set(list.map((s) => short(LONG_DAYS[weekday(dateIn(s.from_time))])))],
    from: list.map((s) => timeIn(s.from_time)).sort()[0],
    to: list.map((s) => timeIn(s.to_time)).sort().at(-1)
  };
}
