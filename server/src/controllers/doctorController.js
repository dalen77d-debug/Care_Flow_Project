const mongoose = require('mongoose');
const { User, Doctor, Department, Schedule, Appointment } = require('../models');
const { ACTIVE_STATUSES } = require('../models/Appointment');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { nextId } = require('../utils/idGenerator');
const { logActivity } = require('../utils/activityLogger');
const { parsePagination, pageMeta, escapeRegex } = require('../utils/pagination');
const { deleteAvatar, isPublicIdFor } = require('../services/profileImageStorage');

const isAdmin = (req) => req.user?.role === 'admin';
const PUBLIC_HIDDEN = '-licenseNumber -isVerified -__v';
const populate = [
  { path: 'userId', select: 'name email phone isActive deletedAt' },
  { path: 'departmentId', select: 'name departmentId status' },
];

// Public sees only active, verified doctors in active departments with active accounts.
const canSeeFully = (req, doctor) =>
  isAdmin(req) || (req.user?.role === 'doctor' && String(doctor.userId?._id || doctor.userId) === String(req.user._id));

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 12);
  const filter = {};
  if (isAdmin(req)) {
    const archivedUsers = await User.find({ role: 'doctor', deletedAt: { $ne: null } }).distinct('_id');
    if (req.query.archived === 'true') filter.userId = { $in: archivedUsers };
    else filter.userId = { $nin: archivedUsers };
  }
  if (!isAdmin(req)) { filter.status = 'active'; filter.isVerified = true; }
  else if (req.query.status) filter.status = req.query.status;
  if (req.query.departmentId) filter.departmentId = req.query.departmentId;
  if (req.query.specialty) filter.specialty = new RegExp(escapeRegex(req.query.specialty), 'i');
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(req.query.search), 'i');
    const users = await User.find({ role: 'doctor', name: rx }).select('_id');
    filter.$or = [{ userId: { $in: users.map((u) => u._id) } }, { specialty: rx }];
  }
  const [docs, total] = await Promise.all([
    Doctor.find(filter).select(isAdmin(req) ? '' : PUBLIC_HIDDEN).populate(populate).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Doctor.countDocuments(filter),
  ]);
  // hide doctors whose user account or department is inactive from the public
  const data = isAdmin(req) ? docs : docs.filter((d) => d.userId?.isActive && d.departmentId?.status === 'active');
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

exports.get = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id).populate(populate);
  if (!doctor) throw new AppError('Doctor not found', 404);
  const full = canSeeFully(req, doctor);
  const publiclyVisible = doctor.status === 'active' && doctor.isVerified && doctor.userId?.isActive && doctor.departmentId?.status === 'active';
  if (!full && !publiclyVisible) throw new AppError('Doctor not found', 404);
  const schedule = await Schedule.findOne({ doctorId: doctor._id }).select('workingDays startTime endTime consultationDuration -_id').lean();
  const obj = doctor.toObject();
  if (!full) { delete obj.licenseNumber; delete obj.isVerified; }
  res.json({ success: true, data: { ...obj, schedule } });
});

exports.create = asyncHandler(async (req, res) => {
  const { name, email, phone, password, ...profile } = req.body;
  if (await User.exists({ email })) throw new AppError('An account with this email already exists', 409);
  const dep = await Department.findById(profile.departmentId);
  if (!dep) throw new AppError('Department not found', 404);
  if (dep.status !== 'active' || dep.archivedAt) throw new AppError('Department is not active', 409);
  if (await Doctor.exists({ licenseNumber: profile.licenseNumber })) throw new AppError('License number already registered', 409);

  const session = await mongoose.startSession();
  let user, doctor;
  try {
    await session.withTransaction(async () => {
      [user] = await User.create([{ name, email, phone, password, role: 'doctor' }], { session });
      [doctor] = await Doctor.create([{ ...profile, userId: user._id, doctorId: await nextId('DOC', session) }], { session });
      await Schedule.create([{ doctorId: doctor._id }], { session }); // sensible default; edited in Phase 6
    });
  } finally { session.endSession(); }

  await logActivity({ userId: req.user._id, action: 'DOCTOR_CREATED', entity: 'Doctor', entityId: doctor._id,
    description: `Created doctor ${doctor.doctorId} (${name})`, ip: req.ip });
  res.status(201).json({ success: true, data: await Doctor.findById(doctor._id).populate(populate) });
});

exports.update = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) throw new AppError('Doctor not found', 404);
  const self = req.user.role === 'doctor' && String(doctor.userId) === String(req.user._id);
  if (!isAdmin(req) && !self) throw new AppError('You can only edit your own profile', 403);

  // Validation schema differs by role; re-validate here so the route stays simple.
  const { adminUpdateDoctorSchema, selfUpdateDoctorSchema } = require('../validators/doctorValidators');
  const parsed = (isAdmin(req) ? adminUpdateDoctorSchema : selfUpdateDoctorSchema).safeParse(req.body);
  if (!parsed.success) throw new AppError('Validation failed', 400, parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
  const { name, phone, ...profile } = parsed.data;

  if (profile.licenseNumber && profile.licenseNumber !== doctor.licenseNumber &&
      (await Doctor.exists({ licenseNumber: profile.licenseNumber }))) throw new AppError('License number already registered', 409);
  if (profile.departmentId) {
    const department = await Department.findById(profile.departmentId);
    if (!department) throw new AppError('Department not found', 404);
    if (department.status !== 'active' || department.archivedAt) throw new AppError('Department is not active', 409);
  }

  if (profile.status && profile.status !== 'active' && profile.status !== doctor.status) await assertNoUpcoming(doctor._id);

  const updatesAccountImage = Object.prototype.hasOwnProperty.call(profile, 'profileImage');
  let linkedUser;
  let oldCloudPublicId;
  if (name || phone || updatesAccountImage) {
    linkedUser = await User.findById(doctor.userId).select(updatesAccountImage ? '+profileImagePublicId' : '');
    if (!linkedUser) throw new AppError('Doctor account not found', 404);
    if (name) linkedUser.name = name;
    if (phone) linkedUser.phone = phone;
    if (updatesAccountImage) {
      const newImage = profile.profileImage || null;
      if (newImage !== linkedUser.profileImage) {
        if (isPublicIdFor(linkedUser._id, linkedUser.profileImagePublicId)) {
          oldCloudPublicId = linkedUser.profileImagePublicId;
          linkedUser.profileImagePublicId = null;
        }
        linkedUser.profileImage = newImage;
      }
    }
  }

  Object.assign(doctor, profile);
  await doctor.save();
  if (linkedUser?.isModified()) await linkedUser.save();
  if (oldCloudPublicId) {
    const result = await deleteAvatar(oldCloudPublicId);
    if (!['ok', 'not found'].includes(result.result)) {
      throw new AppError('Previous profile picture could not be removed from image storage', 502);
    }
  }

  await logActivity({ userId: req.user._id, action: 'DOCTOR_UPDATED', entity: 'Doctor', entityId: doctor._id,
    description: `Updated doctor ${doctor.doctorId} (${Object.keys(parsed.data).join(', ')})`, ip: req.ip });
  res.json({ success: true, data: await Doctor.findById(doctor._id).populate(populate) });
});

const today = () => new Date().toISOString().slice(0, 10);
async function assertNoUpcoming(doctorId) {
  const n = await Appointment.countDocuments({ doctorId, appointmentDate: { $gte: today() }, status: { $in: ACTIVE_STATUSES } });
  if (n > 0) throw new AppError(`Doctor has ${n} upcoming active appointment(s). Reassign or cancel them first.`, 409);
}

// Soft delete: deactivates the doctor and their login; history is preserved.
exports.remove = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) throw new AppError('Doctor not found', 404);
  await assertNoUpcoming(doctor._id);
  doctor.status = 'inactive';
  await doctor.save();
  await User.findByIdAndUpdate(doctor.userId, { isActive: false });
  await logActivity({ userId: req.user._id, action: 'DOCTOR_DEACTIVATED', entity: 'Doctor', entityId: doctor._id,
    description: `Deactivated doctor ${doctor.doctorId}`, ip: req.ip });
  res.json({ success: true, message: 'Doctor deactivated' });
});
