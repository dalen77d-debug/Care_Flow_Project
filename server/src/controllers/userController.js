const { User } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { logActivity } = require('../utils/activityLogger');
const { parsePagination, pageMeta, escapeRegex } = require('../utils/pagination');

const lastAdminGuard = async (target) => {
  if (target.role === 'admin' && target.isActive && (await User.countDocuments({ role: 'admin', isActive: true })) <= 1)
    throw new AppError('Cannot deactivate or remove the last active administrator', 400);
};

exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.isActive !== undefined) filter.isActive = req.query.isActive === 'true';
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(req.query.search), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  res.json({ success: true, data: users, meta: pageMeta(total, page, limit) });
});

exports.get = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404);
  res.json({ success: true, data: user });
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
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404);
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
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404);
  user.password = req.body.newPassword;
  await user.save();
  await logActivity({ userId: req.user._id, action: 'PASSWORD_RESET', entity: 'User', entityId: user._id,
    description: `Password reset for ${user.email}`, ip: req.ip });
  res.json({ success: true, message: 'Password reset' });
});

// Staff/patient users are deactivated, never hard-deleted, to preserve appointment history.
exports.deactivate = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404);
  if (String(user._id) === String(req.user._id)) throw new AppError('You cannot deactivate your own account', 400);
  await lastAdminGuard(user);
  user.isActive = false;
  await user.save();
  await logActivity({ userId: req.user._id, action: 'USER_DEACTIVATED', entity: 'User', entityId: user._id,
    description: `Deactivated ${user.email}`, ip: req.ip });
  res.json({ success: true, message: 'User deactivated', data: user });
});

exports.deactivateReceptionist = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user || user.role !== 'receptionist') throw new AppError('Receptionist not found', 404);
  user.isActive = false;
  await user.save();
  await logActivity({ userId: req.user._id, action: 'USER_DEACTIVATED', entity: 'User', entityId: user._id,
    description: `Deactivated receptionist ${user.email}`, ip: req.ip });
  res.json({ success: true, message: 'Receptionist account deactivated', data: user });
});
