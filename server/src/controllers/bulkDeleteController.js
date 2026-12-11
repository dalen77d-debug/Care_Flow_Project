const mongoose = require('mongoose');
const { ActivityLog, Appointment, Department, Doctor, Schedule, User } = require('../models');
const { ACTIVE_STATUSES } = require('../models/Appointment');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const today = () => new Date().toISOString().slice(0, 10);

function validateIds(ids) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100)
    throw new AppError('Provide between 1 and 100 record IDs', 400);
  if (ids.some((id) => typeof id !== 'string' || !mongoose.isValidObjectId(id)))
    throw new AppError('Every record ID must be a valid MongoDB ObjectId', 400);
  if (new Set(ids).size !== ids.length)
    throw new AppError('Duplicate record IDs are not allowed', 400);
}

function responseSummary(results, total) {
  return {
    total,
    successful: results.filter((result) => result.status === 'success' || result.status === 'archived').length,
    failed: results.filter((result) => result.status === 'failed').length,
    blocked: results.filter((result) => result.status === 'blocked').length,
  };
}

async function writeAudit(req, entity, ids, results) {
  const failed = results.filter((result) => result.status !== 'success' && result.status !== 'archived')
    .map(({ id, status, message }) => ({ recordId: id, status, message }));
  await ActivityLog.create({
    userId: req.user._id,
    action: 'BULK_DELETE',
    entity,
    description: `Bulk ${entity.toLowerCase()} deletion selected ${ids.length}; ${results.filter((result) => result.status === 'success' || result.status === 'archived').length} successful, ${failed.length} failed or blocked`,
    ip: req.ip,
    bulk: {
      selectedIds: ids,
      successfulIds: results.filter((result) => result.status === 'success' || result.status === 'archived').map((result) => result.id),
      failed,
    },
  });
}

async function handleRecords(req, res, entity, worker) {
  const { ids } = req.body || {};
  validateIds(ids);
  const results = [];
  for (const id of ids) {
    try {
      results.push({ id, record: await worker(id) });
    } catch (error) {
      results.push({
        id,
        record: { status: 'failed', message: error.code === 11000 ? 'Record changed during this operation' : 'Unable to process this record safely' },
      });
    }
  }
  const data = results.map(({ id, record }) => ({ id, ...record }));
  await writeAudit(req, entity, ids, data);
  res.json({ success: true, summary: responseSummary(data, ids.length), data });
}

exports.doctors = asyncHandler(async (req, res) => {
  await handleRecords(req, res, 'Doctor', async (id) => {
    const session = await mongoose.startSession();
    let result;
    try {
      await session.withTransaction(async () => {
        const doctor = await Doctor.findById(id).session(session);
        if (!doctor) {
          result = { status: 'failed', message: 'Doctor profile not found' };
          return;
        }
        const user = await User.findOne({ _id: doctor.userId, role: 'doctor' }).session(session);
        if (!user) {
          result = { status: 'failed', message: 'Linked doctor account was not found' };
          return;
        }
        if (user.deletedAt || !user.isActive) {
          result = { status: 'failed', message: 'Doctor account is already inactive or archived' };
          return;
        }
        const upcoming = await Appointment.countDocuments({
          doctorId: doctor._id,
          appointmentDate: { $gte: today() },
          status: { $in: ACTIVE_STATUSES },
        }).session(session);
        if (upcoming) {
          result = { status: 'blocked', message: `Has ${upcoming} upcoming active appointment(s); resolve them before archiving` };
          return;
        }

        doctor.status = 'inactive';
        user.isActive = false;
        user.deletedAt = new Date();
        await doctor.save({ session });
        await user.save({ session });
        result = { status: 'success', message: 'Doctor profile and login account archived; history preserved' };
      });
    } finally {
      await session.endSession();
    }
    return result;
  });
});

exports.receptionists = asyncHandler(async (req, res) => {
  await handleRecords(req, res, 'Receptionist', async (id) => {
    const user = await User.findOne({ _id: id, role: 'receptionist' });
    if (!user) return { status: 'failed', message: 'Receptionist account not found' };
    if (user.deletedAt || !user.isActive) return { status: 'failed', message: 'Receptionist account is already inactive or archived' };
    user.isActive = false;
    user.deletedAt = new Date();
    await user.save();
    return { status: 'archived', message: 'Receptionist login account archived; activity history preserved' };
  });
});

exports.departments = asyncHandler(async (req, res) => {
  const { action = 'delete' } = req.body || {};
  if (!['delete', 'archive'].includes(action)) throw new AppError('Action must be delete or archive', 400);
  await handleRecords(req, res, 'Department', async (id) => {
    const department = await Department.findById(id);
    if (!department) return { status: 'failed', message: 'Department not found' };
    if (action === 'archive') {
      if (department.archivedAt) return { status: 'failed', message: 'Department is already archived' };
      department.status = 'inactive';
      department.archivedAt = new Date();
      await department.save();
      return { status: 'archived', message: 'Department deactivated and archived; related records preserved' };
    }

    const session = await mongoose.startSession();
    let result;
    try {
      await session.withTransaction(async () => {
        const current = await Department.findById(id).session(session);
        if (!current) {
          result = { status: 'failed', message: 'Department not found' };
          return;
        }
        const doctors = await Doctor.find({ departmentId: current._id }).select('_id').session(session).lean();
        const doctorIds = doctors.map((doctor) => doctor._id);
        const [schedules, appointments] = await Promise.all([
          Schedule.countDocuments({ doctorId: { $in: doctorIds } }).session(session),
          Appointment.countDocuments({ departmentId: current._id }).session(session),
        ]);
        if (doctorIds.length || schedules || appointments) {
          const references = [];
          if (doctorIds.length) references.push(`${doctorIds.length} doctor(s)`);
          if (schedules) references.push(`${schedules} schedule(s)`);
          if (appointments) references.push(`${appointments} appointment(s)`);
          result = {
            status: 'blocked',
            message: `Still referenced by ${references.join(', ')}. Archive the department to preserve these records.`,
          };
          return;
        }
        await current.deleteOne({ session });
        result = { status: 'success', message: 'Unused department permanently deleted' };
      });
    } finally {
      await session.endSession();
    }
    return result;
  });
});
