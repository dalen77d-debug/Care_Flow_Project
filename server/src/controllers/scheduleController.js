const mongoose = require('mongoose');
const { Schedule, Doctor, Appointment } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { logActivity } = require('../utils/activityLogger');
const { getAvailability, isSlotInSchedule, getSettings } = require('../services/slotService');
const { notify, notifyMany } = require('../services/notificationService');
const { nowInHospital, addDays, isValidDate } = require('../utils/time');

const isAdmin = (req) => req.user?.role === 'admin';
const isStaff = (req) => ['admin', 'receptionist'].includes(req.user?.role);

async function loadVisibleDoctor(req, doctorId) {
  if (!mongoose.isValidObjectId(doctorId)) throw new AppError('Doctor not found', 404);
  const doctor = await Doctor.findById(doctorId).populate('userId', 'isActive').populate('departmentId', 'status');
  if (!doctor) throw new AppError('Doctor not found', 404);
  const own = req.user?.role === 'doctor' && String(doctor.userId._id) === String(req.user._id);
  const visible = doctor.status === 'active' && doctor.isVerified && doctor.userId?.isActive && doctor.departmentId?.status === 'active';
  if (!visible && !isStaff(req) && !own) throw new AppError('Doctor not found', 404);
  return { doctor, own };
}

exports.get = asyncHandler(async (req, res) => {
  const { doctor } = await loadVisibleDoctor(req, req.params.doctorId);
  const schedule = await Schedule.findOne({ doctorId: doctor._id }).lean();
  if (!schedule) throw new AppError('No schedule has been set for this doctor', 404);
  res.json({ success: true, data: schedule });
});

// One day's slots with availability flags.
exports.slots = asyncHandler(async (req, res) => {
  const { doctor } = await loadVisibleDoctor(req, req.params.doctorId);
  const { date } = req.query;
  if (!date || !isValidDate(date)) throw new AppError('A valid date (YYYY-MM-DD) is required', 400);
  res.json({ success: true, data: await getAvailability(doctor._id, date) });
});

// Calendar view: how many free slots each day has over the next N days.
exports.availability = asyncHandler(async (req, res) => {
  const { doctor } = await loadVisibleDoctor(req, req.params.doctorId);
  const schedule = await Schedule.findOne({ doctorId: doctor._id }).lean();
  const settings = await getSettings();
  const start = req.query.from && isValidDate(req.query.from) ? req.query.from : nowInHospital().date;
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 14, 1), 31);
  const out = [];
  for (let i = 0; i < days; i += 1) {
    const d = addDays(start, i);
    const day = await getAvailability(doctor._id, d, { schedule, settings });
    out.push({ date: d, open: day.open, reason: day.reason, freeSlots: day.slots.filter((s) => s.available).length, totalSlots: day.slots.length });
  }
  res.json({ success: true, data: out });
});

exports.create = asyncHandler(async (req, res) => {
  const { doctor } = await loadVisibleDoctor(req, req.body.doctorId);
  if (await Schedule.exists({ doctorId: doctor._id })) throw new AppError('This doctor already has a schedule. Update it instead.', 409);
  const schedule = await Schedule.create(req.body);
  await logActivity({ userId: req.user._id, action: 'SCHEDULE_CREATED', entity: 'Schedule', entityId: schedule._id,
    description: `Created schedule for doctor ${doctor.doctorId}`, ip: req.ip });
  res.status(201).json({ success: true, data: schedule });
});

exports.update = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findById(req.params.id);
  if (!schedule) throw new AppError('Schedule not found', 404);
  const doctor = await Doctor.findById(schedule.doctorId);
  if (!isAdmin(req) && String(doctor.userId) !== String(req.user._id)) throw new AppError('You can only change your own schedule', 403);

  const { acknowledgeConflicts, ...changes } = req.body;
  const candidate = { ...schedule.toObject(), ...changes };
  if (candidate.startTime >= candidate.endTime) throw new AppError('startTime must be before endTime', 400);

  // Rule 13: never silently invalidate existing bookings.
  const today = nowInHospital().date;
  const upcoming = await Appointment.find({ doctorId: doctor._id, appointmentDate: { $gte: today },
    status: { $in: ['pending', 'confirmed', 'checked_in'] } }).populate({ path: 'patientId', select: 'userId' });
  const conflicts = upcoming.filter((a) => !isSlotInSchedule(candidate, a.appointmentDate, a.appointmentTime));
  if (conflicts.length && !acknowledgeConflicts) {
    throw new AppError(`This change affects ${conflicts.length} existing appointment(s). Resend with acknowledgeConflicts=true to flag them for rescheduling.`, 409,
      conflicts.map((a) => `${a.appointmentId}: ${a.appointmentDate} ${a.appointmentTime} (${a.status})`));
  }

  Object.assign(schedule, changes);
  await schedule.save(); // runs model-level time/break validation

  if (conflicts.length) {
    await Appointment.updateMany({ _id: { $in: conflicts.map((a) => a._id) } }, { needsReschedule: true });
    await notifyMany(conflicts.map((a) => a.patientId.userId), { title: 'Your appointment needs rescheduling',
      message: 'The doctor’s schedule has changed. Please contact the hospital or choose a new time.', type: 'schedule_changed', link: '/patient/appointments' });
  }
  if (isAdmin(req)) await notify(doctor.userId, { title: 'Your schedule was updated', message: 'The hospital updated your working schedule.', type: 'schedule_changed', link: '/doctor/schedule' });

  await logActivity({ userId: req.user._id, action: 'SCHEDULE_UPDATED', entity: 'Schedule', entityId: schedule._id,
    description: `Updated schedule of ${doctor.doctorId} (${Object.keys(changes).join(', ')}); ${conflicts.length} booking(s) flagged`, ip: req.ip });
  res.json({ success: true, data: schedule, flaggedAppointments: conflicts.length });
});

exports.remove = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findById(req.params.id);
  if (!schedule) throw new AppError('Schedule not found', 404);
  const open = await Appointment.countDocuments({ doctorId: schedule.doctorId, appointmentDate: { $gte: nowInHospital().date },
    status: { $in: ['pending', 'confirmed', 'checked_in', 'in_progress'] } });
  if (open) throw new AppError(`Doctor has ${open} upcoming active appointment(s). Resolve them before removing the schedule.`, 409);
  await schedule.deleteOne();
  await logActivity({ userId: req.user._id, action: 'SCHEDULE_DELETED', entity: 'Schedule', entityId: schedule._id,
    description: 'Deleted doctor schedule', ip: req.ip });
  res.json({ success: true, message: 'Schedule deleted' });
});
