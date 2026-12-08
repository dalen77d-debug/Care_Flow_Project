const mongoose = require('mongoose');
const { Queue, Patient, Doctor } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, pageMeta } = require('../utils/pagination');
const svc = require('../services/queueService');
const { nowInHospital, isValidDate } = require('../utils/time');

const isStaff = (r) => r === 'admin' || r === 'receptionist';
const dateParam = (q) => {
  const d = q.date || nowInHospital().date;
  if (!isValidDate(d)) throw new AppError('Invalid date (use YYYY-MM-DD)', 400);
  return d;
};

async function profile(req) {
  if (req._p) return req._p;
  req._p = {
    patient: req.user.role === 'patient' ? await Patient.findOne({ userId: req.user._id }) : null,
    doctor: req.user.role === 'doctor' ? await Doctor.findOne({ userId: req.user._id }) : null,
  };
  return req._p;
}

// Staff: any entry. Doctor: own patients. Patient: own entry. Anyone else: 404.
async function loadAuthorized(req) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Queue entry not found', 404);
  const entry = await Queue.findById(req.params.id).populate(svc.populateEntry);
  if (!entry) throw new AppError('Queue entry not found', 404);
  if (isStaff(req.user.role)) return entry;
  const { patient, doctor } = await profile(req);
  if (patient && String(entry.patientId._id) === String(patient._id)) return entry;
  if (doctor && String(entry.doctorId._id) === String(doctor._id)) return entry;
  throw new AppError('Queue entry not found', 404);
}

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 50);
  const filter = { queueDate: dateParam(req.query) };
  const { patient, doctor } = await profile(req);
  if (req.user.role === 'patient') filter.patientId = patient?._id || null;
  else if (req.user.role === 'doctor') filter.doctorId = doctor?._id || null;
  else if (req.query.doctorId && mongoose.isValidObjectId(req.query.doctorId)) filter.doctorId = req.query.doctorId;
  if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
  const [data, total] = await Promise.all([
    Queue.find(filter).populate(svc.populateEntry).sort({ doctorId: 1, queueNumber: 1 }).skip(skip).limit(limit),
    Queue.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// Live board per doctor: now serving, waiting line, counts. Staff see all; a doctor sees their own.
exports.summary = asyncHandler(async (req, res) => {
  let doctorId = req.query.doctorId && mongoose.isValidObjectId(req.query.doctorId) ? req.query.doctorId : undefined;
  if (req.user.role === 'doctor') {
    const { doctor } = await profile(req);
    if (!doctor) throw new AppError('Doctor profile not found', 404);
    doctorId = doctor._id;
  }
  res.json({ success: true, date: dateParam(req.query), data: await svc.boardFor(dateParam(req.query), doctorId) });
});

// Patient's own queue status (position, who is being served, rough wait estimate).
exports.my = asyncHandler(async (req, res) => {
  const { patient } = await profile(req);
  if (!patient) throw new AppError('Patient profile not found', 404);
  res.json({ success: true, data: await svc.trackPatient(patient._id, dateParam(req.query)) });
});

exports.get = asyncHandler(async (req, res) => res.json({ success: true, data: await loadAuthorized(req) }));

exports.checkIn = asyncHandler(async (req, res) => {
  const entry = await svc.checkIn({ appointmentRef: req.body.appointmentId, actor: req.user, ip: req.ip });
  res.status(201).json({ success: true, data: entry });
});

exports.next = asyncHandler(async (req, res) => {
  let doctorId = req.body.doctorId;
  if (req.user.role === 'doctor') {
    const { doctor } = await profile(req);
    if (!doctor) throw new AppError('Doctor profile not found', 404);
    if (doctorId && String(doctorId) !== String(doctor._id)) throw new AppError('You can only call patients from your own queue', 403);
    doctorId = doctor._id;
  }
  if (!doctorId) throw new AppError('doctorId is required', 400);
  if (!(await Doctor.exists({ _id: doctorId }))) throw new AppError('Doctor not found', 404);
  const entry = await svc.callNext({ doctorId, queueDate: dateParam(req.body), actor: req.user, ip: req.ip });
  res.json({ success: true, data: entry });
});

exports.updateStatus = asyncHandler(async (req, res) => {
  const entry = await loadAuthorized(req);
  if (req.user.role === 'doctor') {
    const { doctor } = await profile(req);
    if (String(entry.doctorId._id) !== String(doctor?._id)) throw new AppError('Queue entry not found', 404);
  }
  const updated = await svc.changeQueueStatus({
    entry: { _id: entry._id, status: entry.status, queueNumber: entry.queueNumber, doctorId: entry.doctorId._id, queueDate: entry.queueDate, appointmentId: entry.appointmentId._id },
    to: req.body.status, actor: req.user, note: req.body.note, ip: req.ip,
  });
  res.json({ success: true, data: updated });
});
