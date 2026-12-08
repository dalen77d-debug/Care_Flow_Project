const mongoose = require('mongoose');
const { Queue, Appointment, Schedule } = require('../models');
const { QueueCounter } = Queue;
const AppError = require('../utils/AppError');
const { logActivity } = require('../utils/activityLogger');
const { notify } = require('./notificationService');
const { getSettings } = require('./slotService');
const { nowInHospital } = require('../utils/time');

// Lazy require: appointmentService also requires this module.
const apptSvc = () => require('./appointmentService');

// --- safe number allocation -------------------------------------------------------------
// The counter row is created outside any transaction (so concurrent first-time upserts can't abort one);
// the $inc inside a transaction then serialises concurrent check-ins for the same doctor/day.
async function ensureCounter(doctorId, queueDate) {
  try { await QueueCounter.updateOne({ doctorId, queueDate }, { $setOnInsert: { seq: 0 } }, { upsert: true }); }
  catch (e) { if (e.code !== 11000) throw e; }
}
async function nextNumber(doctorId, queueDate, session) {
  const doc = await QueueCounter.findOneAndUpdate({ doctorId, queueDate }, { $inc: { seq: 1 } }, { new: true, session });
  return doc.seq;
}

async function setAppointmentStatus(appointmentId, status, actor, note, session) {
  const a = await Appointment.findById(appointmentId).session(session);
  a.status = status;
  a.statusHistory.push({ status, changedBy: actor._id, note });
  await a.save({ session });
  return a;
}

const populateEntry = [
  { path: 'patientId', select: 'patientId userId', populate: { path: 'userId', select: 'name' } },
  { path: 'doctorId', select: 'doctorId userId', populate: { path: 'userId', select: 'name' } },
  { path: 'appointmentId', select: 'appointmentId appointmentTime appointmentDate status reason' },
];

// --- "on_confirmation" policy: issue the number as soon as an appointment is confirmed ----
async function issueNumberOnConfirmation(appt) {
  try {
    const { queuePolicy } = await getSettings();
    if (queuePolicy !== 'on_confirmation') return;
    if (await Queue.exists({ appointmentId: appt._id })) return;
    const doctorId = appt.doctorId._id || appt.doctorId;
    await ensureCounter(doctorId, appt.appointmentDate);
    const queueNumber = await nextNumber(doctorId, appt.appointmentDate);
    await Queue.create({ appointmentId: appt._id, patientId: appt.patientId._id || appt.patientId, doctorId,
      queueNumber, queueDate: appt.appointmentDate, status: 'waiting' });
  } catch (e) { console.error('Issuing queue number failed (check-in will create one):', e.message); }
}

// --- check-in ---------------------------------------------------------------------------
async function checkIn({ appointmentRef, actor, ip }) {
  const filter = mongoose.isValidObjectId(appointmentRef) ? { _id: appointmentRef } : { appointmentId: appointmentRef };
  const appt = await Appointment.findOne(filter).populate([
    { path: 'patientId', select: 'userId' }, { path: 'doctorId', select: 'userId doctorId' }]);
  if (!appt) throw new AppError('Appointment not found', 404);
  if (['checked_in', 'in_progress'].includes(appt.status)) throw new AppError('This patient is already checked in', 409);
  if (appt.status !== 'confirmed') throw new AppError(`Only confirmed appointments can be checked in (this one is ${appt.status})`, 409);
  if (appt.appointmentDate !== nowInHospital().date)
    throw new AppError(`Check-in is only possible on the day of the appointment (${appt.appointmentDate})`, 409);

  const doctorId = appt.doctorId._id;
  const date = appt.appointmentDate;
  await ensureCounter(doctorId, date);
  const session = await mongoose.startSession();
  let entry;
  try {
    await session.withTransaction(async () => {
      const fresh = await Appointment.findById(appt._id).session(session);
      if (fresh.status !== 'confirmed') throw new AppError('Appointment is no longer confirmed or is already checked in', 409);
      const now = new Date();
      entry = await Queue.findOne({ appointmentId: fresh._id }).session(session);
      if (entry) {
        if (['cancelled', 'completed'].includes(entry.status)) throw new AppError(`Queue entry is ${entry.status}`, 409);
        Object.assign(entry, { status: 'arrived', checkedInAt: now, checkedInBy: actor._id });
        await entry.save({ session });
      } else {
        const queueNumber = await nextNumber(doctorId, date, session);
        [entry] = await Queue.create([{ appointmentId: fresh._id, patientId: fresh.patientId, doctorId, queueNumber,
          queueDate: date, status: 'arrived', checkedInAt: now, checkedInBy: actor._id }], { session });
      }
      fresh.status = 'checked_in';
      fresh.statusHistory.push({ status: 'checked_in', changedBy: actor._id, note: `Queue number ${entry.queueNumber}` });
      await fresh.save({ session });
    });
  } catch (e) {
    if (e.code === 11000) throw new AppError('This patient is already checked in', 409);
    throw e;
  } finally { session.endSession(); }

  await logActivity({ userId: actor._id, action: 'PATIENT_CHECKED_IN', entity: 'Queue', entityId: entry._id,
    description: `${appt.appointmentId} checked in, queue number ${entry.queueNumber}`, ip });
  await notify(appt.patientId.userId, { title: `Your queue number is ${entry.queueNumber}`, message: 'You are checked in. Please wait to be called.', type: 'system', link: '/patient/queue' });
  await notify(appt.doctorId.userId, { title: 'Patient checked in', message: `Queue number ${entry.queueNumber} (${appt.appointmentTime}) has arrived.`, type: 'patient_checked_in', link: '/doctor/appointments' });
  return Queue.findById(entry._id).populate(populateEntry);
}

// Tell the patients who are now close to the front (once each).
async function notifyApproaching(doctorId, queueDate) {
  const front = await Queue.find({ doctorId, queueDate, status: 'arrived' }).sort({ queueNumber: 1 }).limit(3)
    .populate({ path: 'patientId', select: 'userId' });
  for (const [i, e] of front.entries()) {
    if (e.approachingNotified) continue;
    await notify(e.patientId.userId, { title: i === 0 ? 'You are next' : 'Your turn is approaching',
      message: `Queue number ${e.queueNumber}: ${i} patient(s) ahead of you.`, type: 'queue_approaching', link: '/patient/queue' });
    e.approachingNotified = true;
    await e.save();
  }
}

const nowServingGuard = async (doctorId, queueDate) => {
  if (await Queue.exists({ doctorId, queueDate, status: 'now_serving' }))
    throw new AppError('This doctor is already serving a patient. Complete or skip them first.', 409);
};

// --- call next --------------------------------------------------------------------------
async function callNext({ doctorId, queueDate, actor, ip }) {
  await nowServingGuard(doctorId, queueDate);
  const session = await mongoose.startSession();
  let entry;
  try {
    await session.withTransaction(async () => {
      entry = await Queue.findOneAndUpdate({ doctorId, queueDate, status: 'arrived' },
        { status: 'now_serving', calledAt: new Date() }, { sort: { queueNumber: 1 }, new: true, session });
      if (!entry) throw new AppError('No checked-in patients are waiting', 404);
      await setAppointmentStatus(entry.appointmentId, 'in_progress', actor, 'Called from queue', session);
    });
  } catch (e) {
    if (e.code === 11000) throw new AppError('This doctor is already serving a patient. Complete or skip them first.', 409);
    throw e;
  } finally { session.endSession(); }

  await logActivity({ userId: actor._id, action: 'QUEUE_CALL_NEXT', entity: 'Queue', entityId: entry._id,
    description: `Called queue number ${entry.queueNumber}`, ip });
  const full = await Queue.findById(entry._id).populate(populateEntry);
  await notify(full.patientId.userId._id, { title: 'It is your turn', message: `Queue number ${entry.queueNumber}: please proceed to the doctor.`, type: 'queue_approaching', link: '/patient/queue' });
  await notifyApproaching(doctorId, queueDate);
  return full;
}

// --- manual status changes ---------------------------------------------------------------
const Q_TRANSITIONS = {
  waiting:     { cancelled: ['admin', 'receptionist'] },                       // arrival goes through check-in
  arrived:     { now_serving: ['admin', 'receptionist', 'doctor'], skipped: ['admin', 'receptionist', 'doctor'], cancelled: ['admin', 'receptionist'] },
  now_serving: { completed: ['admin', 'receptionist', 'doctor'], skipped: ['admin', 'receptionist', 'doctor'] },
  skipped:     { arrived: ['admin', 'receptionist'], cancelled: ['admin', 'receptionist'] }, // re-queue keeps the original number
  completed: {}, cancelled: {},
};

async function changeQueueStatus({ entry, to, actor, note, ip }) {
  const from = entry.status;
  const roles = Q_TRANSITIONS[from]?.[to];
  if (!roles) throw new AppError(`Cannot change queue status from ${from} to ${to}`, 409);
  if (!roles.includes(actor.role)) throw new AppError('You do not have permission to make this queue change', 403);

  if (to === 'cancelled') {
    // Cancelling a queue entry cancels the appointment; the appointment service updates the queue.
    const appt = await apptSvc().loadFull(entry.appointmentId);
    await apptSvc().changeStatus({ appt, to: 'cancelled', actor, note: note || 'Removed from queue', ip });
    return Queue.findById(entry._id).populate(populateEntry);
  }
  if (to === 'now_serving') await nowServingGuard(entry.doctorId, entry.queueDate);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const fresh = await Queue.findById(entry._id).session(session);
      if (fresh.status !== from) throw new AppError('Queue entry was changed by someone else. Please refresh.', 409);
      fresh.status = to;
      if (to === 'now_serving') fresh.calledAt = new Date();
      if (to === 'completed') fresh.completedAt = new Date();
      if (to === 'arrived') fresh.approachingNotified = false;
      await fresh.save({ session });

      if (to === 'now_serving') await setAppointmentStatus(fresh.appointmentId, 'in_progress', actor, 'Called from queue', session);
      if (to === 'completed') await setAppointmentStatus(fresh.appointmentId, 'completed', actor, note || 'Consultation completed', session);
      if (to === 'skipped' && from === 'now_serving') await setAppointmentStatus(fresh.appointmentId, 'checked_in', actor, 'Skipped while being called', session);
    });
  } catch (e) {
    if (e.code === 11000) throw new AppError('This doctor is already serving a patient. Complete or skip them first.', 409);
    throw e;
  } finally { session.endSession(); }

  await logActivity({ userId: actor._id, action: `QUEUE_${to.toUpperCase()}`, entity: 'Queue', entityId: entry._id,
    description: `Queue number ${entry.queueNumber}: ${from} → ${to} by ${actor.role}`, ip });
  if (['now_serving', 'completed', 'skipped'].includes(to)) await notifyApproaching(entry.doctorId, entry.queueDate);
  return Queue.findById(entry._id).populate(populateEntry);
}

// --- read models ------------------------------------------------------------------------
async function boardFor(queueDate, doctorId) {
  const filter = { queueDate };
  if (doctorId) filter.doctorId = doctorId;
  const entries = await Queue.find(filter).sort({ queueNumber: 1 }).populate(populateEntry).lean();
  const byDoctor = new Map();
  for (const e of entries) {
    const key = String(e.doctorId._id);
    if (!byDoctor.has(key)) byDoctor.set(key, { doctor: { _id: e.doctorId._id, doctorId: e.doctorId.doctorId, name: e.doctorId.userId?.name },
      nowServing: null, waiting: [], counts: { waiting: 0, arrived: 0, now_serving: 0, completed: 0, skipped: 0, cancelled: 0 } });
    const b = byDoctor.get(key);
    b.counts[e.status] += 1;
    if (e.status === 'now_serving') b.nowServing = e;
    if (e.status === 'arrived') b.waiting.push(e);
  }
  return [...byDoctor.values()];
}

async function trackPatient(patientDocId, queueDate) {
  const entries = await Queue.find({ patientId: patientDocId, queueDate, status: { $in: ['waiting', 'arrived', 'now_serving', 'skipped', 'completed'] } })
    .populate([{ path: 'doctorId', select: 'userId', populate: { path: 'userId', select: 'name' } }, { path: 'appointmentId', select: 'appointmentId appointmentTime' }]).lean();
  return Promise.all(entries.map(async (e) => {
    const [ahead, serving, schedule] = await Promise.all([
      ['arrived', 'waiting'].includes(e.status) ? Queue.countDocuments({ doctorId: e.doctorId._id, queueDate, status: 'arrived', queueNumber: { $lt: e.queueNumber } }) : 0,
      Queue.findOne({ doctorId: e.doctorId._id, queueDate, status: 'now_serving' }).select('queueNumber').lean(),
      Schedule.findOne({ doctorId: e.doctorId._id }).select('consultationDuration').lean(),
    ]);
    const busy = serving ? 1 : 0;
    return { _id: e._id, queueNumber: e.queueNumber, status: e.status, queueDate, doctorName: e.doctorId.userId?.name,
      appointmentRef: e.appointmentId?.appointmentId, appointmentTime: e.appointmentId?.appointmentTime,
      peopleAhead: ahead, nowServingNumber: serving?.queueNumber ?? null,
      estimatedWaitMinutes: e.status === 'arrived' ? (ahead + busy) * (schedule?.consultationDuration || 15) : null };
  }));
}

module.exports = { checkIn, callNext, changeQueueStatus, issueNumberOnConfirmation, notifyApproaching, boardFor, trackPatient, populateEntry, Q_TRANSITIONS };
