const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const svc = require('../services/dashboardService');

const send = (fn, missing) => asyncHandler(async (req, res) => {
  const data = await fn({ user: req.user, days: req.query.days });
  if (!data) throw new AppError(missing, 404);
  res.json({ success: true, data });
});

exports.admin = send(svc.admin);
exports.doctor = send(svc.doctor, 'Doctor profile not found');
exports.receptionist = send(svc.receptionist);
exports.patient = send(svc.patient, 'Patient profile not found');

// Convenience: returns the dashboard that matches the caller's own role.
exports.me = asyncHandler(async (req, res) => {
  const fn = svc[req.user.role];
  const data = fn && (await fn({ user: req.user, days: req.query.days }));
  if (!data) throw new AppError('Dashboard not available for this account', 404);
  res.json({ success: true, role: req.user.role, data });
});
