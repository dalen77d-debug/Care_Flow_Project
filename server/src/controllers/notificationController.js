const mongoose = require('mongoose');
const { Notification } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, pageMeta } = require('../utils/pagination');

// Everything here is scoped to the caller: a user can never see or change someone else's notifications.
exports.list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 20);
  const filter = { userId: req.user._id };
  if (req.query.unread === 'true') filter.isRead = false;
  if (req.query.type) filter.type = { $in: String(req.query.type).split(',') };
  const [data, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: req.user._id, isRead: false }),
  ]);
  res.json({ success: true, data, unread, meta: pageMeta(total, page, limit) });
});

exports.unreadCount = asyncHandler(async (req, res) => {
  res.json({ success: true, unread: await Notification.countDocuments({ userId: req.user._id, isRead: false }) });
});

exports.markRead = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Notification not found', 404);
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, { isRead: true }, { new: true });
  if (!n) throw new AppError('Notification not found', 404);   // also covers other people's notifications
  res.json({ success: true, data: n });
});

exports.markAllRead = asyncHandler(async (req, res) => {
  const r = await Notification.updateMany({ userId: req.user._id, isRead: false }, { isRead: true });
  res.json({ success: true, updated: r.modifiedCount });
});
