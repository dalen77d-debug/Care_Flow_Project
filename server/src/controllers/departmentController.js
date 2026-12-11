const { Appointment, Department, Doctor, Schedule } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { nextId } = require('../utils/idGenerator');
const { logActivity } = require('../utils/activityLogger');

const isAdmin = (req) => req.user?.role === 'admin';

exports.list = asyncHandler(async (req, res) => {
  const filter = isAdmin(req)
    ? { archivedAt: req.query.archived === 'true' ? { $ne: null } : null }
    : { status: 'active', archivedAt: null };
  if (isAdmin(req) && req.query.status) filter.status = req.query.status;
  const departments = await Department.find(filter).sort({ name: 1 }).lean();
  // Count only doctors the public can actually see
  const counts = await Doctor.aggregate([
    { $match: { status: 'active', isVerified: true } },
    { $group: { _id: '$departmentId', n: { $sum: 1 } } },
  ]);
  const map = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json({ success: true, data: departments.map((d) => ({ ...d, doctorCount: map[String(d._id)] || 0 })) });
});

exports.get = asyncHandler(async (req, res) => {
  const dep = await Department.findById(req.params.id);
  if (!dep || (dep.status !== 'active' && !isAdmin(req))) throw new AppError('Department not found', 404);
  res.json({ success: true, data: dep });
});

exports.create = asyncHandler(async (req, res) => {
  if (await Department.exists({ name: new RegExp(`^${req.body.name}$`, 'i') })) throw new AppError('Department name already exists', 409);
  const dep = await Department.create({ ...req.body, departmentId: await nextId('DEP') });
  await logActivity({ userId: req.user._id, action: 'DEPARTMENT_CREATED', entity: 'Department', entityId: dep._id,
    description: `Created department ${dep.name}`, ip: req.ip });
  res.status(201).json({ success: true, data: dep });
});

exports.update = asyncHandler(async (req, res) => {
  const dep = await Department.findById(req.params.id);
  if (!dep) throw new AppError('Department not found', 404);
  if (dep.archivedAt && req.body.status === 'active')
    throw new AppError('Archived departments cannot be reactivated', 409);
  Object.assign(dep, req.body);
  await dep.save();
  await logActivity({ userId: req.user._id, action: 'DEPARTMENT_UPDATED', entity: 'Department', entityId: dep._id,
    description: `Updated department ${dep.name} (${Object.keys(req.body).join(', ')})`, ip: req.ip });
  res.json({ success: true, data: dep });
});

// Departments that ever had doctors can only be deactivated, never deleted.
exports.remove = asyncHandler(async (req, res) => {
  const dep = await Department.findById(req.params.id);
  if (!dep) throw new AppError('Department not found', 404);
  const doctorIds = await Doctor.find({ departmentId: dep._id }).distinct('_id');
  const [schedules, appointments] = await Promise.all([
    Schedule.countDocuments({ doctorId: { $in: doctorIds } }),
    Appointment.countDocuments({ departmentId: dep._id }),
  ]);
  if (doctorIds.length || schedules || appointments)
    throw new AppError(`Department is still referenced by ${doctorIds.length} doctor(s), ${schedules} schedule(s), and ${appointments} appointment(s). Deactivate it instead of deleting.`, 409);
  await dep.deleteOne();
  await logActivity({ userId: req.user._id, action: 'DEPARTMENT_DELETED', entity: 'Department', entityId: dep._id,
    description: `Deleted department ${dep.name}`, ip: req.ip });
  res.json({ success: true, message: 'Department deleted' });
});
