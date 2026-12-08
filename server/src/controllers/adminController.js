const { ActivityLog, Setting } = require('../models');
const asyncHandler = require('../utils/asyncHandler');
const { logActivity } = require('../utils/activityLogger');
const { parsePagination, pageMeta } = require('../utils/pagination');

exports.activityLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 50);
  const filter = {};
  if (req.query.action) filter.action = req.query.action;
  if (req.query.userId) filter.userId = req.query.userId;
  if (req.query.from || req.query.to) {
    filter.timestamp = {};
    if (req.query.from) filter.timestamp.$gte = new Date(req.query.from);
    if (req.query.to) filter.timestamp.$lte = new Date(req.query.to);
  }
  const [data, total] = await Promise.all([
    ActivityLog.find(filter).populate('userId', 'name email role').sort({ timestamp: -1 }).skip(skip).limit(limit),
    ActivityLog.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

exports.getSettings = asyncHandler(async (_req, res) => {
  const settings = await Setting.findOneAndUpdate({ key: 'main' }, { $setOnInsert: { key: 'main' } }, { upsert: true, new: true });
  res.json({ success: true, data: settings });
});

exports.updateSettings = asyncHandler(async (req, res) => {
  const settings = await Setting.findOneAndUpdate({ key: 'main' }, { $set: req.body }, { upsert: true, new: true, runValidators: true });
  await logActivity({ userId: req.user._id, action: 'SETTINGS_UPDATED', entity: 'Setting', entityId: settings._id,
    description: `Settings changed: ${Object.keys(req.body).join(', ')}`, ip: req.ip });
  res.json({ success: true, data: settings });
});
