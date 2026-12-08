const { Schedule, Appointment, Setting } = require('../models');
const { ACTIVE_STATUSES } = require('../models/Appointment');
const { toMin, toHHMM, dayOfWeek, addDays, nowInHospital } = require('../utils/time');

// Every valid start time in a day for this schedule (ignores bookings).
function generateGrid(schedule) {
  const dur = schedule.consultationDuration;
  const end = toMin(schedule.endTime);
  const slots = [];
  for (let t = toMin(schedule.startTime); t + dur <= end; t += dur) {
    const inBreak = (schedule.breakPeriods || []).some((b) => t < toMin(b.end) && t + dur > toMin(b.start));
    if (!inBreak) slots.push(toHHMM(t));
  }
  return slots;
}

const isDayOpen = (schedule, date) =>
  schedule.workingDays.includes(dayOfWeek(date)) && !(schedule.unavailableDates || []).some((u) => u.date === date);

// Structural validity only (day, hours, grid, breaks, holidays) — used to detect schedule-change conflicts.
const isSlotInSchedule = (schedule, date, time) => isDayOpen(schedule, date) && generateGrid(schedule).includes(time);

async function getSettings() {
  return (await Setting.findOne({ key: 'main' }).lean()) || { cancellationCutoffHours: 24, maxAdvanceBookingDays: 60, autoConfirmAppointments: false };
}

// Full day view with availability flags. Pass `session` inside transactions, `excludeId` when rescheduling.
async function getAvailability(doctorId, date, { schedule, session, excludeId, settings, now } = {}) {
  schedule = schedule || (await Schedule.findOne({ doctorId }).lean());
  settings = settings || (await getSettings());
  const today = nowInHospital(now);
  const base = { date, open: false, reason: null, slots: [] };

  if (!schedule) return { ...base, reason: 'no_schedule' };
  if (date < today.date) return { ...base, reason: 'past_date' };
  if (date > addDays(today.date, settings.maxAdvanceBookingDays)) return { ...base, reason: 'too_far_ahead' };
  if (!schedule.workingDays.includes(dayOfWeek(date))) return { ...base, reason: 'not_working_day' };
  const blocked = (schedule.unavailableDates || []).find((u) => u.date === date);
  if (blocked) return { ...base, reason: blocked.type || 'unavailable' };

  const filter = { doctorId, appointmentDate: date, status: { $in: ACTIVE_STATUSES } };
  if (excludeId) filter._id = { $ne: excludeId };
  const booked = await Appointment.find(filter).select('appointmentTime').session(session || null).lean();
  const counts = {};
  booked.forEach((a) => { counts[a.appointmentTime] = (counts[a.appointmentTime] || 0) + 1; });

  const cap = schedule.maxPatientsPerSlot || 1;
  const slots = generateGrid(schedule).map((time) => {
    const remaining = Math.max(cap - (counts[time] || 0), 0);
    const isPast = date === today.date && toMin(time) <= today.minutes;
    return { time, endTime: toHHMM(toMin(time) + schedule.consultationDuration), remaining, available: remaining > 0 && !isPast };
  });
  return { date, open: true, reason: null, consultationDuration: schedule.consultationDuration, slots };
}

module.exports = { generateGrid, isDayOpen, isSlotInSchedule, getAvailability, getSettings };
