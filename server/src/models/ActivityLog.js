const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  action: { type: String, required: true, index: true }, // e.g. APPOINTMENT_CONFIRMED
  entity: String,
  entityId: String,
  description: { type: String, required: true },
  ip: String,
  timestamp: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('ActivityLog', activityLogSchema);
