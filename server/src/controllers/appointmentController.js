const mongoose = require('mongoose');
const { Appointment, Patient, Doctor } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { logActivity } = require('../utils/activityLogger');
const { parsePagination, pageMeta } = require('../utils/pagination');
const svc = require('../services/appointmentService');
const { isValidDate } = require('../utils/time');

// Who is the caller in hospital terms? Cached per request.
async function actorProfile(req) {
  if (req._profile) return req._profile;
  const u = req.user;
  req._profile = {
    patient: u.role === 'patient' ? await Patient.findOne({ userId: u._id }) : null,
    doctor: u.role === 'doctor' ? await Doctor.findOne({ userId: u._id }) : null,
  };
  return req._profile;
}

// Loads an appointment only if the caller may see it; otherwise 404 (no ID probing).
async function loadAuthorized(req) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Appointment not found', 404);
  const appt = await svc.loadFull(req.params.id);
  if (!appt) throw new AppError('Appointment not found', 404);
  if (svc.isStaff(req.user.role)) return appt;
  const { patient, doctor } = await actorProfile(req);
  if (patient && String(appt.patientId._id) === String(patient._id)) return appt;
  if (doctor && String(appt.doctorId._id) === String(doctor._id)) return appt;
  throw new AppError('Appointment not found', 404);
}

exports.create = asyncHandler(async (req, res) => {
  const { doctorId, appointmentDate, appointmentTime, reason, patientId } = req.body;
  if (!isValidDate(appointmentDate)) throw new AppError('Invalid appointment date', 400);
  const doctor = await Doctor.findById(doctorId);
  if (!doctor) throw new AppError('Doctor not found', 404);

  let patient;
  if (req.user.role === 'patient') {
    patient = (await actorProfile(req)).patient;           // patients can only book for themselves
    if (!patient) throw new AppError('Patient profile not found', 404);
  } else {
    if (!patientId) throw new AppError('patientId is required when booking for a patient', 400);
    patient = await Patient.findOne(mongoose.isValidObjectId(patientId) ? { _id: patientId } : { patientId }).populate('userId', 'isActive');
    if (!patient) throw new AppError('Patient not found', 404);
    if (!patient.userId?.isActive) throw new AppError('This patient account is deactivated', 409);
  }
  const appt = await svc.createAppointment({ actor: req.user, patient, doctor, appointmentDate, appointmentTime, reason, ip: req.ip });
  res.status(201).json({ success: true, data: appt });
});

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const q = req.query;
  const filter = {};
  const { patient, doctor } = await actorProfile(req);
  if (req.user.role === 'patient') filter.patientId = patient?._id || null;
  else if (req.user.role === 'doctor') filter.doctorId = doctor?._id || null;
  else {
    if (q.patientId) {
      const p = await Patient.findOne(mongoose.isValidObjectId(q.patientId) ? { _id: q.patientId } : { patientId: q.patientId }).select('_id');
      filter.patientId = p?._id || null;
    }
    if (q.doctorId && mongoose.isValidObjectId(q.doctorId)) filter.doctorId = q.doctorId;
    if (q.departmentId && mongoose.isValidObjectId(q.departmentId)) filter.departmentId = q.departmentId;
  }
  if (q.status) filter.status = { $in: String(q.status).split(',') };
  if (q.date) filter.appointmentDate = q.date;
  else if (q.from || q.to) {
    filter.appointmentDate = {};
    if (q.from) filter.appointmentDate.$gte = q.from;
    if (q.to) filter.appointmentDate.$lte = q.to;
  }
  if (q.needsReschedule === 'true' && svc.isStaff(req.user.role)) filter.needsReschedule = true;

  const sort = q.sort === 'asc' ? 1 : -1;
  const [data, total] = await Promise.all([
    Appointment.find(filter).populate(svc.populateFull).sort({ appointmentDate: sort, appointmentTime: sort }).skip(skip).limit(limit),
    Appointment.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

exports.get = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await loadAuthorized(req) });
});

exports.update = asyncHandler(async (req, res) => {
  const appt = await loadAuthorized(req);
  if (req.user.role === 'doctor') throw new AppError('Doctors cannot edit appointment bookings', 403);
  const updated = await svc.updateAppointment({ appt, changes: req.body, actor: req.user, ip: req.ip });
  res.json({ success: true, data: updated });
});

exports.updateStatus = asyncHandler(async (req, res) => {
  const appt = await loadAuthorized(req);
  const updated = await svc.changeStatus({ appt, to: req.body.status, actor: req.user, note: req.body.note, ip: req.ip });
  res.json({ success: true, data: updated });
});

// Only never-served bookings can be removed; everything else is kept for the audit trail.
exports.remove = asyncHandler(async (req, res) => {
  const appt = await loadAuthorized(req);
  if (!['pending', 'rejected', 'cancelled'].includes(appt.status)) throw new AppError(`A ${appt.status} appointment cannot be deleted`, 409);
  await appt.deleteOne();
  await logActivity({ userId: req.user._id, action: 'APPOINTMENT_DELETED', entity: 'Appointment', entityId: appt._id,
    description: `Deleted ${appt.appointmentId} (${appt.status})`, ip: req.ip });
  res.json({ success: true, message: 'Appointment deleted' });
});
