// Sessions happen in India, so every date and time is in IST whatever this computer is set to.
const IST = 330 * 60 * 1000;
const ist = (value) => new Date(new Date(value).getTime() + IST).toISOString();
export const dateIn = (value) => ist(value).slice(0, 10);
export const timeIn = (value) => ist(value).slice(11, 16);
export const toIso = (date, time) => `${date}T${time}:00+05:30`;
export const todayNow = () => dateIn(Date.now());

// Fixed while the page is open. RequireAuth reloads the page when the day changes.
export const TODAY = todayNow();

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const LONG_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const parse = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const pad = (n) => String(n).padStart(2, '0');
export const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (iso, n) => { const d = parse(iso); d.setDate(d.getDate() + n); return isoOf(d); };
export const weekday = (iso) => parse(iso).getDay();
export const mondayOf = (iso) => addDays(iso, -((weekday(iso) + 6) % 7));
export const monthOf = (iso) => iso.slice(0, 7);
export const prevMonth = (month) => monthOf(addDays(`${month}-01`, -1));
export const monthLabel = (month) => `${LONG_MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

export const dm = (iso) => { const d = parse(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const wdm = (iso) => `${DAYS[weekday(iso)]} ${dm(iso)}`;
export const wd = (iso) => `${DAYS[weekday(iso)]} ${parse(iso).getDate()}`;
export const longDate = (iso) => { const d = parse(iso); return `${LONG_DAYS[d.getDay()]}, ${d.getDate()} ${LONG_MONTHS[d.getMonth()]}`; };
export const dayOrToday = (iso) => (iso === TODAY ? 'Today' : wdm(iso));

export const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const hhmm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const clock = () => timeIn(Date.now());
export const stampOf = (value) => `${dm(dateIn(value))} ${timeIn(value)}`;
