const mongoose = require('mongoose');
const { User, Patient } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { nextId } = require('../utils/idGenerator');
const { signToken, cookieOptions } = require('../utils/token');
const { logActivity } = require('../utils/activityLogger');

const sendAuth = (res, user, status = 200, extra = {}) => {
  const token = signToken(user);
  res.cookie('token', token, cookieOptions());
  res.status(status).json({ success: true, token, user, ...extra });
};

// Public registration always creates a PATIENT. Staff accounts are created by admins.
exports.register = asyncHandler(async (req, res) => {
  const { name, email, phone, password, dateOfBirth, gender, address, emergencyContact } = req.body;
  if (await User.exists({ email })) throw new AppError('An account with this email already exists', 409);

  const session = await mongoose.startSession();
  let user, patient;
  try {
    await session.withTransaction(async () => {
      [user] = await User.create([{ name, email, phone, password, role: 'patient' }], { session });
      const patientId = await nextId('PAT', session);
      [patient] = await Patient.create(
        [{ userId: user._id, patientId, dateOfBirth, gender, address, emergencyContact }],
        { session }
      );
    });
  } finally {
    session.endSession();
  }

  await logActivity({ userId: user._id, action: 'PATIENT_REGISTERED', entity: 'Patient', entityId: patient._id,
    description: `Patient ${patient.patientId} registered`, ip: req.ip });
  sendAuth(res, user, 201, { patient });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  // Same message for unknown email / wrong password: no account enumeration.
  if (!user || !(await user.comparePassword(password))) throw new AppError('Invalid email or password', 401);
  if (!user.isActive || user.deletedAt) throw new AppError('This account has been deactivated', 403);

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });
  await logActivity({ userId: user._id, action: 'LOGIN', entity: 'User', entityId: user._id,
    description: `${user.role} logged in`, ip: req.ip });
  sendAuth(res, user);
});

exports.logout = asyncHandler(async (_req, res) => {
  res.clearCookie('token', { ...cookieOptions(), maxAge: undefined });
  res.json({ success: true, message: 'Logged out' });
});

exports.me = asyncHandler(async (req, res) => {
  let profile = null;
  if (req.user.role === 'patient') profile = await Patient.findOne({ userId: req.user._id });
  res.json({ success: true, user: req.user, profile });
});

exports.updateAccountProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  user.phone = req.body.phone;
  await user.save();
  await logActivity({ userId: user._id, action: 'PROFILE_UPDATED', entity: 'User', entityId: user._id,
    description: 'User updated own contact phone', ip: req.ip });
  res.json({ success: true, data: user });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.currentPassword))) throw new AppError('Current password is incorrect', 401);
  user.password = req.body.newPassword;
  user.mustChangePassword = false;
  await user.save();
  await logActivity({ userId: user._id, action: 'PASSWORD_CHANGED', entity: 'User', entityId: user._id,
    description: 'User changed own password', ip: req.ip });
  res.json({ success: true, message: 'Password updated' });
});
