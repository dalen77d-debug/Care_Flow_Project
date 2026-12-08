const mongoose = require('mongoose');

// One tiny document per (doctor, date, time). Booking transactions increment it, which makes
// concurrent bookings of the same slot conflict at the database level; the loser retries and
// then sees the winner's appointment in its capacity check.
const slotLockSchema = new mongoose.Schema({
  doctorId: { type: mongoose.Schema.Types.ObjectId, required: true },
  date: { type: String, required: true },
  time: { type: String, required: true },
  version: { type: Number, default: 0 },
});
slotLockSchema.index({ doctorId: 1, date: 1, time: 1 }, { unique: true });

module.exports = mongoose.model('SlotLock', slotLockSchema);
