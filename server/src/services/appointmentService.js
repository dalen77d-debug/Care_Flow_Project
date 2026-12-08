const mongoose = require('mongoose');
const { Appointment, Patient, Doctor, Department, SlotLock, Queue } = require('../models');
const queueSvc = require('./queueService');
const AppError = require('../utils/AppError');
const { nextId } = require('../utils/idGenerator');
const { logActivity } = require('../utils/activityLogger');
const { getAvailability, getSettings } = require('./slotService');
const { notify } = require('./notificationService');
const { wallMs, nowWallMs, isValidDate } = require('../utils/time');

const isStaff = (role) => role === 'admin' || role === 'receptionist';

// Who may move an appointment from one status to another.
// NOTE: checked_in is intentionally absent — check-in goes through the queue service (Phase 7)
// so a queue number is always issued together with the status change.
const TRANSITIONS = {
  pending:     { confirmed: ['admin'], rejected: ['admin'], cancelled: ['admin', 'receptionist', 'patient'] },
  confirmed:   { cancelled: ['admin', 'receptionist', 'patient'] },
  checked_in:  { in_progress: ['admin', 'receptionist', 'doctor'], cancelled: ['admin', 'receptionist'] },
  in_progress: { completed: ['admin', 'receptionist', 'doctor'] },
  completed:   { in_progress: ['admin'] }, // authorised reopen only
  rejected: {}, cancelled: {},
};

const populateFull = [
  { path: 'patientId', select: 'patientId userId', populate: { path: 'userId', select: 'name phone email' } },
  { path: 'doctorId', select: 'doctorId specialty userId consultationFee', populate: { path: 'userId', select: 'name' } },
  { path: 'departmentId', select: 'name departmentId' },
];

const patientUserId = (a) => a.patientId?.userId?._id || a.patientId?.userId;
const doctorUserId = (a) => a.doctorId?.userId?._id || a.doctorId?.userId;
const label = (a) => `${a.appointmentDate} at ${a.appointmentTime}`;

// Makes sure the lock document exists (outside any transaction, so first-time inserts can't abort one).
async function ensureLock(doctorId, date, time) {
  try { await SlotLock.updateOne({ doctorId, date, time }, { $setOnInsert: { version: 0 } }, { upsert: true }); }
  catch (e) { if (e.code !== 11000) throw e; }
}
const touchLock = (doctorId, date, time, session) =>
  SlotLock.updateOne({ doctorId, date, time }, { $inc: { version: 1 } }, { session });

async function assertSlotOpen({ doctorId, date, time, session, excludeId }) {
  if (!isValidDate(date)) throw new AppError('Invalid appointment date', 400);
  const day = await getAvailability(doctorId, date, { session, excludeId });
  if (!day.open) throw new AppError(`Doctor is not available on this date (${day.reason})`, 409);
  const slot = day.slots.find((s) => s.time === time);
  if (!slot) throw new AppError('This time is not a valid appointment slot for the doctor', 400);
  if (!slot.available) throw new AppError('This time slot is no longer available', 409);
}

// Reject any other pending requests competing for a slot that was just taken.
async function rejectCompetingPending(appt, actorId, session) {
  const rivals = await Appointment.find({
    _id: { $ne: appt._id }, doctorId: appt.doctorId._id || appt.doctorId, appointmentDate: appt.appointmentDate,
    appointmentTime: appt.appointmentTime, status: 'pending',
  }).populate({ path: 'patientId', select: 'userId' }).session(session || null);
  for (const r of rivals) {
    r.status = 'rejected';
    r.statusHistory.push({ status: 'rejected', changedBy: actorId, note: 'Slot was taken by another appointment' });
    await r.save({ session });
    await notify(r.patientId.userId, { title: 'Appointment not available',
      message: `Your request for ${label(r)} could not be accommodated because the slot was taken. Please choose another time.`,
      type: 'appointment_rejected', link: `/patient/appointments/${r._id}` });
  }
}

async function loadFull(id) {
  return Appointment.findById(id).populate(populateFull);
}

// ---------- create ----------
async function createAppointment({ actor, patient, doctor, appointmentDate, appointmentTime, reason, ip }) {
  if (doctor.status !== 'active' || !doctor.isVerified) throw new AppError('This doctor is not accepting appointments', 409);
  const [department, settings] = await Promise.all([Department.findById(doctor.departmentId), getSettings()]);
  if (!department || department.status !== 'active') throw new AppError('This department is not accepting appointments', 409);

  const staffBooking = isStaff(actor.role);
  const status = staffBooking || settings.autoConfirmAppointments ? 'confirmed' : 'pending';

  await ensureLock(doctor._id, appointmentDate, appointmentTime);
  const session = await mongoose.startSession();
  let created;
  try {
    await session.withTransaction(async () => {
      await touchLock(doctor._id, appointmentDate, appointmentTime, session); // serialises concurrent bookings of this slot
      await assertSlotOpen({ doctorId: doctor._id, date: appointmentDate, time: appointmentTime, session });

      const active = { patientId: patient._id, status: { $in: ['pending', 'confirmed', 'checked_in', 'in_progress'] }, appointmentDate };
      if (await Appointment.exists({ ...active, doctorId: doctor._id }).session(session))
        throw new AppError('This patient already has an appointment with this doctor on that date', 409);
      if (await Appointment.exists({ ...active, appointmentTime }).session(session))
        throw new AppError('This patient already has another appointment at that time', 409);

      [created] = await Appointment.create([{
        appointmentId: await nextId('APT', session), patientId: patient._id, doctorId: doctor._id, departmentId: doctor.departmentId,
        appointmentDate, appointmentTime, reason, status, createdBy: actor._id,
        statusHistory: [{ status, changedBy: actor._id, note: staffBooking ? 'Booked by staff' : status === 'confirmed' ? 'Auto-confirmed' : 'Request submitted' }],
      }], { session });
      if (status === 'confirmed') await rejectCompetingPending(created, actor._id, session);
    });
  } catch (e) {
    if (e.code === 11000) throw new AppError('This time slot is no longer available', 409);
    throw e;
  } finally { session.endSession(); }

  const full = await loadFull(created._id);
  if (status === 'confirmed') await queueSvc.issueNumberOnConfirmation(full);
  await logActivity({ userId: actor._id, action: 'APPOINTMENT_CREATED', entity: 'Appointment', entityId: created._id,
    description: `${created.appointmentId} created (${status}) for ${label(created)}`, ip });
  await notify(patientUserId(full), status === 'confirmed'
    ? { title: 'Appointment confirmed', message: `Your appointment ${created.appointmentId} on ${label(created)} is confirmed.`, type: 'appointment_confirmed', link: `/patient/appointments/${created._id}` }
    : { title: 'Appointment request submitted', message: `Your request ${created.appointmentId} for ${label(created)} is awaiting confirmation.`, type: 'appointment_submitted', link: `/patient/appointments/${created._id}` });
  if (status === 'confirmed') await notify(doctorUserId(full), { title: 'New appointment', message: `New appointment on ${label(created)}.`, type: 'new_appointment', link: '/doctor/appointments' });
  return full;
}

// ---------- status changes ----------
async function changeStatus({ appt, to, actor, note, ip }) {
  const from = appt.status;
  const allowedRoles = TRANSITIONS[from]?.[to];
  if (to === 'checked_in') throw new AppError('Use queue check-in to check a patient in', 400);
  if (!allowedRoles) throw new AppError(`Cannot change status from ${from} to ${to}`, 409);
  if (!allowedRoles.includes(actor.role)) throw new AppError('You do not have permission to make this status change', 403);
  if (from === 'completed' && !note) throw new AppError('A reason is required to reopen a completed appointment', 400);

  // Hospital cancellation policy applies to patients only.
  if (to === 'cancelled' && actor.role === 'patient') {
    const { cancellationCutoffHours } = await getSettings();
    const hoursLeft = (wallMs(appt.appointmentDate, appt.appointmentTime) - nowWallMs()) / 3600000;
    if (hoursLeft < cancellationCutoffHours)
      throw new AppError(`Appointments can only be cancelled online at least ${cancellationCutoffHours} hours in advance. Please contact the hospital.`, 400);
  }

  if (to === 'in_progress' && from === 'checked_in' && await Queue.exists({ doctorId: appt.doctorId._id || appt.doctorId,
      queueDate: appt.appointmentDate, status: 'now_serving' }))
    throw new AppError('This doctor is already serving another patient', 409);
  if (to === 'confirmed') await ensureLock(appt.doctorId._id || appt.doctorId, appt.appointmentDate, appt.appointmentTime);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const fresh = await Appointment.findById(appt._id).session(session);
      if (fresh.status !== from) throw new AppError('Appointment was changed by someone else. Please refresh.', 409);
      if (to === 'confirmed') {
        await touchLock(fresh.doctorId, fresh.appointmentDate, fresh.appointmentTime, session);
        const taken = await Appointment.exists({ _id: { $ne: fresh._id }, doctorId: fresh.doctorId, appointmentDate: fresh.appointmentDate,
          appointmentTime: fresh.appointmentTime, status: { $in: ['confirmed', 'checked_in', 'in_progress'] } }).session(session);
        if (taken) throw new AppError('Another appointment is already confirmed for this slot', 409);
      }
      fresh.status = to;
      if (to === 'cancelled' && note) fresh.cancellationReason = note;
      if (to === 'confirmed') fresh.needsReschedule = false;
      fresh.statusHistory.push({ status: to, changedBy: actor._id, note });
      await fresh.save({ session });
      if (to === 'confirmed') await rejectCompetingPending(fresh, actor._id, session);
    });
  } catch (e) {
    if (e.code === 11000) throw new AppError('Another appointment is already confirmed for this slot', 409);
    throw e;
  } finally { session.endSession(); }

  // Keep the queue entry in step (full queue logic arrives in Phase 7).
  const now = new Date();
  if (to === 'cancelled') await Queue.updateOne({ appointmentId: appt._id }, { status: 'cancelled' });
  if (to === 'in_progress') await Queue.updateOne({ appointmentId: appt._id }, { status: 'now_serving', calledAt: now }).catch((e) => { if (e.code !== 11000) throw e; });
  if (to === 'completed') await Queue.updateOne({ appointmentId: appt._id }, { status: 'completed', completedAt: now });

  const full = await loadFull(appt._id);
  if (to === 'confirmed') await queueSvc.issueNumberOnConfirmation(full);
  if (to === 'completed' || to === 'cancelled') await queueSvc.notifyApproaching(full.doctorId._id, full.appointmentDate);
  await logActivity({ userId: actor._id, action: `APPOINTMENT_${to.toUpperCase()}`, entity: 'Appointment', entityId: appt._id,
    description: `${full.appointmentId}: ${from} → ${to} by ${actor.role}${note ? ` (${note})` : ''}`, ip });

  const copy = {
    confirmed: ['Appointment confirmed', `Your appointment ${full.appointmentId} on ${label(full)} is confirmed.`, 'appointment_confirmed'],
    rejected: ['Appointment rejected', `Your request ${full.appointmentId} for ${label(full)} could not be accepted.${note ? ` Reason: ${note}` : ''}`, 'appointment_rejected'],
    cancelled: ['Appointment cancelled', `Appointment ${full.appointmentId} on ${label(full)} was cancelled.`, 'appointment_cancelled'],
  }[to];
  if (copy && actor.role !== 'patient') await notify(patientUserId(full), { title: copy[0], message: copy[1], type: copy[2], link: `/patient/appointments/${full._id}` });
  if (to === 'confirmed') await notify(doctorUserId(full), { title: 'New appointment', message: `New appointment on ${label(full)}.`, type: 'new_appointment', link: '/doctor/appointments' });
  if (to === 'cancelled' && actor.role !== 'doctor') await notify(doctorUserId(full), { title: 'Appointment cancelled', message: `Appointment on ${label(full)} was cancelled.`, type: 'appointment_cancelled', link: '/doctor/appointments' });
  return full;
}

// ---------- reschedule / edit ----------
async function updateAppointment({ appt, changes, actor, ip }) {
  const staff = isStaff(actor.role);
  if (!['pending', 'confirmed'].includes(appt.status)) throw new AppError(`A ${appt.status} appointment cannot be edited`, 409);
  if (actor.role === 'patient' && appt.status !== 'pending') throw new AppError('Please contact the hospital to change a confirmed appointment', 403);

  const newDate = changes.appointmentDate || appt.appointmentDate;
  const newTime = changes.appointmentTime || appt.appointmentTime;
  const moved = newDate !== appt.appointmentDate || newTime !== appt.appointmentTime;

  if (moved) await ensureLock(appt.doctorId._id || appt.doctorId, newDate, newTime);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const fresh = await Appointment.findById(appt._id).session(session);
      if (fresh.status !== appt.status) throw new AppError('Appointment was changed by someone else. Please refresh.', 409);
      if (moved) {
        await touchLock(fresh.doctorId, newDate, newTime, session);
        await assertSlotOpen({ doctorId: fresh.doctorId, date: newDate, time: newTime, session, excludeId: fresh._id });
        const clash = await Appointment.exists({ _id: { $ne: fresh._id }, patientId: fresh.patientId, appointmentDate: newDate, appointmentTime: newTime,
          status: { $in: ['pending', 'confirmed', 'checked_in', 'in_progress'] } }).session(session);
        if (clash) throw new AppError('This patient already has another appointment at that time', 409);
        fresh.appointmentDate = newDate; fresh.appointmentTime = newTime; fresh.needsReschedule = false;
        fresh.statusHistory.push({ status: fresh.status, changedBy: actor._id, note: `Rescheduled to ${newDate} ${newTime}` });
      }
      if (changes.reason) fresh.reason = changes.reason;
      await fresh.save({ session });
      if (moved && fresh.status === 'confirmed') await rejectCompetingPending(fresh, actor._id, session);
    });
  } catch (e) {
    if (e.code === 11000) throw new AppError('This time slot is no longer available', 409);
    throw e;
  } finally { session.endSession(); }

  const full = await loadFull(appt._id);
  if (moved) {
    await Queue.deleteOne({ appointmentId: appt._id, status: 'waiting' }); // number belonged to the old date
    if (full.status === 'confirmed') await queueSvc.issueNumberOnConfirmation(full);
  }
  await logActivity({ userId: actor._id, action: moved ? 'APPOINTMENT_RESCHEDULED' : 'APPOINTMENT_UPDATED', entity: 'Appointment', entityId: appt._id,
    description: `${full.appointmentId} ${moved ? `moved to ${label(full)}` : 'details updated'} by ${actor.role}`, ip });
  if (moved) {
    if (staff) await notify(patientUserId(full), { title: 'Appointment rescheduled', message: `Your appointment ${full.appointmentId} is now on ${label(full)}.`, type: 'schedule_changed', link: `/patient/appointments/${full._id}` });
    await notify(doctorUserId(full), { title: 'Appointment rescheduled', message: `An appointment moved to ${label(full)}.`, type: 'schedule_changed', link: '/doctor/appointments' });
  }
  return full;
}

module.exports = { createAppointment, changeStatus, updateAppointment, loadFull, populateFull, isStaff, patientUserId, doctorUserId, TRANSITIONS };
