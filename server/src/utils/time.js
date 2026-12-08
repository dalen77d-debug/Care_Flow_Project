// All hospital times are "wall clock" strings (YYYY-MM-DD, HH:MM) in HOSPITAL_TIMEZONE.
const TZ = () => process.env.HOSPITAL_TIMEZONE || 'Asia/Phnom_Penh';

const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const toHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const isValidDate = (d) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toString() !== 'Invalid Date' &&
  new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

const dayOfWeek = (d) => new Date(`${d}T00:00:00Z`).getUTCDay(); // 0 = Sunday
const addDays = (d, n) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

function nowInHospital(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const g = (t) => parts.find((p) => p.type === t).value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, minutes: Number(g('hour')) * 60 + Number(g('minute')) };
}

// Pseudo-timestamp for comparing two wall-clock moments (both are in hospital time).
const wallMs = (date, time) => new Date(`${date}T${time}:00Z`).getTime();
const nowWallMs = (now) => { const n = nowInHospital(now); return wallMs(n.date, toHHMM(n.minutes)); };

module.exports = { TZ, toMin, toHHMM, isValidDate, dayOfWeek, addDays, nowInHospital, wallMs, nowWallMs };
