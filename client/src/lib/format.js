export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
export const money = (n) => (n || n === 0 ? new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n) : '');
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const timeAgo = (iso) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
};

// Dates from the API are plain "YYYY-MM-DD" strings in hospital time; parse them without timezone shifts.
export const parseYMD = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmtDate = (s, opts = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) => (s ? parseYMD(s).toLocaleDateString(undefined, opts) : '');
export const REASON_TEXT = {
  not_working_day: 'Not working this day', holiday: 'Holiday', leave: 'On leave', special: 'Unavailable',
  past_date: 'Past date', too_far_ahead: 'Too far ahead', no_schedule: 'No schedule', unavailable: 'Unavailable',
};
export const STATUS_HELP = {
  pending: 'Waiting for the hospital to confirm your request.',
  confirmed: 'Confirmed. Please arrive a few minutes early and check in at reception.',
  rejected: 'The hospital could not accept this request. You can book another time.',
  cancelled: 'This appointment was cancelled.',
  checked_in: 'You are checked in. Follow your place in the queue.',
  in_progress: 'Your consultation is in progress.',
  completed: 'This visit is complete.',
};
