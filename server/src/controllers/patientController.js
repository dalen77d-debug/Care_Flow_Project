const crypto = require('crypto');
const mongoose = require('mongoose');
const { User, Patient, Doctor, Appointment } = require('../models');
const { ACTIVE_STATUSES } = require('../models/Appointment');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { nextId } = require('../utils/idGenerator');
const { logActivity } = require('../utils/activityLogger');
const { parsePagination, pageMeta, escapeRegex } = require('../utils/pagination');
const { staffUpdatePatientSchema, selfUpdatePatientSchema } = require('../validators/patientValidators');

const isStaff = (u) => u.role === 'admin' || u.role === 'receptionist';
const userSelect = 'name email phone isActive mustChangePassword';
const today = () => new Date().toISOString().slice(0, 10);

const tempPassword = () => `Cf${crypto.randomBytes(5).toString('hex')}A9`; // meets password rules

const flatten = (p) => {
  const o = p.toObject ? p.toObject() : p;
  const { userId, ...rest } = o;
  return { ...rest, userId: userId?._id, name: userId?.name, email: userId?.email, phone: userId?.phone, isActive: userId?.isActive };
};

// Doctors see a minimal view, and only for patients they have an appointment with.
const doctorView = (flat) => ({
  _id: flat._id, patientId: flat.patientId, name: flat.name, phone: flat.phone,
  dateOfBirth: flat.dateOfBirth, gender: flat.gender,
});

// Resolves :id (Mongo id or PAT-xxxxxx) and enforces who may access it.
async function loadAuthorized(req) {
  const { id } = req.params;
  const q = mongoose.isValidObjectId(id) ? { _id: id } : { patientId: id };
  const patient = await Patient.findOne(q).populate('userId', userSelect);
  if (!patient) throw new AppError('Patient not found', 404);

  const u = req.user;
  if (isStaff(u)) return { patient, level: 'staff' };
  if (u.role === 'patient' && String(patient.userId._id) === String(u._id)) return { patient, level: 'self' };
  if (u.role === 'doctor') {
    const doc = await Doctor.findOne({ userId: u._id });
    if (doc && (await Appointment.exists({ doctorId: doc._id, patientId: patient._id, status: { $ne: 'rejected' } })))
      return { patient, level: 'doctor', doctor: doc };
  }
  // Same message as not-found so IDs cannot be probed.
  throw new AppError('Patient not found', 404);
}

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(req.query.search), 'i');
    const users = await User.find({ role: 'patient', $or: [{ name: rx }, { email: rx }, { phone: rx }] }).select('_id');
    filter.$or = [{ userId: { $in: users.map((x) => x._id) } }, { patientId: rx }];
  }
  if (req.query.gender) filter.gender = req.query.gender;
  if (req.query.from || req.query.to) {
    filter.registrationDate = {};
    if (req.query.from) filter.registrationDate.$gte = new Date(req.query.from);
    if (req.query.to) filter.registrationDate.$lte = new Date(req.query.to);
  }
  const [rows, total] = await Promise.all([
    Patient.find(filter).populate('userId', userSelect).sort({ registrationDate: -1 }).skip(skip).limit(limit),
    Patient.countDocuments(filter),
  ]);
  res.json({ success: true, data: rows.map(flatten), meta: pageMeta(total, page, limit) });
});

exports.getMe = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({ userId: req.user._id }).populate('userId', userSelect);
  if (!patient) throw new AppError('Patient profile not found', 404);
  res.json({ success: true, data: flatten(patient) });
});

exports.get = asyncHandler(async (req, res) => {
  const { patient, level, doctor } = await loadAuthorized(req);
  const flat = flatten(patient);

  const apptFilter = { patientId: patient._id };
  if (level === 'doctor') apptFilter.doctorId = doctor._id; // doctors never see other doctors' appointments
  const appointments = await Appointment.find(apptFilter)
    .populate({ path: 'doctorId', select: 'doctorId specialty userId', populate: { path: 'userId', select: 'name' } })
    .sort({ appointmentDate: -1, appointmentTime: -1 }).limit(100).lean();

  if (level === 'staff') {
    await logActivity({ userId: req.user._id, action: 'PATIENT_RECORD_VIEWED', entity: 'Patient', entityId: patient._id,
      description: `${req.user.role} viewed record ${patient.patientId}`, ip: req.ip });
  }
  res.json({ success: true, data: { ...(level === 'doctor' ? doctorView(flat) : flat), appointments } });
});

exports.create = asyncHandler(async (req, res) => {
  const { name, email, phone, password, dateOfBirth, gender, address, emergencyContact } = req.body;
  if (await User.exists({ email })) throw new AppError('An account with this email already exists', 409);
  const temp = password ? null : tempPassword();

  const session = await mongoose.startSession();
  let user, patient;
  try {
    await session.withTransaction(async () => {
      [user] = await User.create([{ name, email, phone, password: password || temp, role: 'patient', mustChangePassword: !password }], { session });
      [patient] = await Patient.create([{ userId: user._id, patientId: await nextId('PAT', session),
        dateOfBirth, gender, address, emergencyContact }], { session });
    });
  } finally { session.endSession(); }

  await logActivity({ userId: req.user._id, action: 'PATIENT_REGISTERED_BY_STAFF', entity: 'Patient', entityId: patient._id,
    description: `${req.user.role} registered patient ${patient.patientId}`, ip: req.ip });
  // The temporary password is shown exactly once, to the staff member, to hand to the patient.
  res.status(201).json({ success: true, data: flatten(await patient.populate('userId', userSelect)), ...(temp && { temporaryPassword: temp }) });
});

exports.update = asyncHandler(async (req, res) => {
  const { patient, level } = await loadAuthorized(req);
  if (level === 'doctor') throw new AppError('You do not have permission to edit patient records', 403);
  const parsed = (level === 'staff' ? staffUpdatePatientSchema : selfUpdatePatientSchema).safeParse(req.body);
  if (!parsed.success) throw new AppError('Validation failed', 400, parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
  const { name, phone, ...rest } = parsed.data;

  Object.assign(patient, rest);
  await patient.save();
  if (name || phone) await User.findByIdAndUpdate(patient.userId._id, { ...(name && { name }), ...(phone && { phone }) }, { runValidators: true });

  await logActivity({ userId: req.user._id, action: 'PATIENT_UPDATED', entity: 'Patient', entityId: patient._id,
    description: `${req.user.role} updated patient ${patient.patientId} (${Object.keys(parsed.data).join(', ')})`, ip: req.ip });
  res.json({ success: true, data: flatten(await Patient.findById(patient._id).populate('userId', userSelect)) });
});

// Soft delete: deactivates the login, keeps records for hospital history.
exports.remove = asyncHandler(async (req, res) => {
  const patient = await Patient.findById(req.params.id);
  if (!patient) throw new AppError('Patient not found', 404);
  const n = await Appointment.countDocuments({ patientId: patient._id, appointmentDate: { $gte: today() }, status: { $in: ACTIVE_STATUSES } });
  if (n > 0) throw new AppError(`Patient has ${n} upcoming active appointment(s). Cancel them first.`, 409);
  await User.findByIdAndUpdate(patient.userId, { isActive: false });
  await logActivity({ userId: req.user._id, action: 'PATIENT_DEACTIVATED', entity: 'Patient', entityId: patient._id,
    description: `Deactivated patient ${patient.patientId}`, ip: req.ip });
  res.json({ success: true, message: 'Patient account deactivated' });
});
