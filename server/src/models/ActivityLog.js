const mongoose = require('mongoose');

const bulkFailureSchema = new mongoose.Schema({
  recordId: { type: String, required: true },
  status: { type: String, required: true },
  message: { type: String, required: true },
}, { _id: false });

const activityLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  action: { type: String, required: true, index: true }, // e.g. APPOINTMENT_CONFIRMED
  entity: String,
  entityId: String,
  description: { type: String, required: true },
  ip: String,
  bulk: {
    selectedIds: [{ type: String }],
    successfulIds: [{ type: String }],
    failed: [bulkFailureSchema],
  },
  timestamp: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('ActivityLog', activityLogSchema);
