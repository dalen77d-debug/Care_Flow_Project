const mongoose = require('mongoose');
const { User, Doctor } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { logActivity } = require('../utils/activityLogger');
const { parsePagination, pageMeta, escapeRegex } = require('../utils/pagination');

const lastAdminGuard = async (target) => {
  if (target.role === 'admin' && target.isActive && (await User.countDocuments({ role: 'admin', isActive: true })) <= 1)
    throw new AppError('Cannot deactivate or remove the last active administrator', 400);
};

const userById = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new AppError('User not found', 404);
  const user = await User.findById(id);
  if (!user) throw new AppError('User not found', 404);
  return user;
};

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};
  const roles = ['patient', 'doctor', 'receptionist', 'admin'];
  const status = req.query.status || 'all';
  if (req.query.role && !roles.includes(req.query.role)) throw new AppError('Invalid account role', 400);
  if (!['all', 'active', 'inactive', 'deleted'].includes(status)) throw new AppError('Invalid account status', 400);
  if (req.query.role) filter.role = req.query.role;
  if (status === 'deleted') filter.deletedAt = { $ne: null };
  if (status === 'active') Object.assign(filter, { isActive: true, deletedAt: null });
  if (status === 'inactive') Object.assign(filter, { isActive: false, deletedAt: null });
  if (req.query.isActive !== undefined) {
    if (!['true', 'false'].includes(req.query.isActive)) throw new AppError('Invalid account status', 400);
    Object.assign(filter, { isActive: req.query.isActive === 'true', deletedAt: null });
  }
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(req.query.search), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  const countFilter = { ...filter };
  delete countFilter.role;
  const counts = await Promise.all(roles.map((role) => User.countDocuments({ ...countFilter, role })));
  const countsByRole = Object.fromEntries(roles.map((role, i) => [role, counts[i]]));
  const doctorIds = users.filter((user) => user.role === 'doctor').map((user) => user._id);
  const doctors = doctorIds.length
    ? await Doctor.find({ userId: { $in: doctorIds } }).populate('departmentId', 'name').lean()
    : [];
  const doctorsByUser = new Map(doctors.map((doctor) => [String(doctor.userId), doctor]));
  const data = users.map((user) => ({
    ...user,
    ...(user.role === 'doctor' ? { doctorProfile: doctorsByUser.get(String(user._id)) || null } : {}),
  }));
  res.json({ success: true, data, meta: { ...pageMeta(total, page, limit), countsByRole } });
});

exports.get = asyncHandler(async (req, res) => {
  const user = await userById(req.params.id);
  const doctorProfile = user.role === 'doctor'
    ? await Doctor.findOne({ userId: user._id }).populate('departmentId', 'name')
    : null;
  res.json({ success: true, data: { ...user.toJSON(), ...(doctorProfile && { doctorProfile }) } });
});

exports.createStaff = asyncHandler(async (req, res) => {
  if (await User.exists({ email: req.body.email })) throw new AppError('An account with this email already exists', 409);
  const user = await User.create(req.body);
  await logActivity({ userId: req.user._id, action: 'STAFF_CREATED', entity: 'User', entityId: user._id,
    description: `Created ${user.role} account for ${user.email}`, ip: req.ip });
  res.status(201).json({ success: true, data: user });
});

exports.createReceptionist = asyncHandler(async (req, res) => {
  if (await User.exists({ email: req.body.email })) throw new AppError('An account with this email already exists', 409);
  const user = await User.create({ ...req.body, role: 'receptionist' });
  await logActivity({ userId: req.user._id, action: 'STAFF_CREATED', entity: 'User', entityId: user._id,
    description: `Created receptionist account for ${user.email}`, ip: req.ip });
  res.status(201).json({ success: true, data: user });
});

exports.update = asyncHandler(async (req, res) => {
  const user = await userById(req.params.id);
  if (user.deletedAt && req.body.isActive === true) throw new AppError('Deleted accounts cannot be reactivated', 400);
  if (req.body.isActive === false) {
    if (String(user._id) === String(req.user._id)) throw new AppError('You cannot deactivate your own account', 400);
    await lastAdminGuard(user);
  }
  if (req.body.email && req.body.email !== user.email && (await User.exists({ email: req.body.email })))
    throw new AppError('Email already in use', 409);
  Object.assign(user, req.body);
  await user.save();
  await logActivity({ userId: req.user._id, action: 'USER_UPDATED', entity: 'User', entityId: user._id,
    description: `Updated user ${user.email} (${Object.keys(req.body).join(', ')})`, ip: req.ip });
  res.json({ success: true, data: user });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const user = await userById(req.params.id);
  user.password = req.body.newPassword;
  await user.save();
  await logActivity({ userId: req.user._id, action: 'PASSWORD_RESET', entity: 'User', entityId: user._id,
    description: `Password reset for ${user.email}`, ip: req.ip });
  res.json({ success: true, message: 'Password reset' });
});

// Staff/patient users are deactivated, never hard-deleted, to preserve appointment history.
exports.deactivate = asyncHandler(async (req, res) => {
  const user = await userById(req.params.id);
  if (String(user._id) === String(req.user._id)) throw new AppError('You cannot deactivate your own account', 400);
  await lastAdminGuard(user);
  user.isActive = false;
  await user.save();
  await logActivity({ userId: req.user._id, action: 'USER_DEACTIVATED', entity: 'User', entityId: user._id,
    description: `Deactivated ${user.email}`, ip: req.ip });
  res.json({ success: true, message: 'User deactivated', data: user });
});

exports.deletePatient = asyncHandler(async (req, res) => {
  const user = await userById(req.params.id);
  if (user.role !== 'patient') throw new AppError('Only patient accounts can be deleted here', 400);
  if (user.deletedAt) throw new AppError('Patient account is already deleted', 409);
  user.isActive = false;
  user.deletedAt = new Date();
  await user.save();
  await logActivity({ userId: req.user._id, action: 'PATIENT_ACCOUNT_DELETED', entity: 'User', entityId: user._id,
    description: `Soft-deleted patient account ${user.email}`, ip: req.ip });
  res.json({ success: true, message: 'Patient account deleted; hospital records were preserved', data: user });
});

exports.deactivateReceptionist = asyncHandler(async (req, res) => {
  const user = await userById(req.params.id);
  if (!user || user.role !== 'receptionist') throw new AppError('Receptionist not found', 404);
  user.isActive = false;
  await user.save();
  await logActivity({ userId: req.user._id, action: 'USER_DEACTIVATED', entity: 'User', entityId: user._id,
    description: `Deactivated receptionist ${user.email}`, ip: req.ip });
  res.json({ success: true, message: 'Receptionist account deactivated', data: user });
});
