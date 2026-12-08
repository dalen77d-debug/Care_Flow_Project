const mongoose = require('mongoose');

const QUEUE_STATUSES = ['waiting', 'arrived', 'now_serving', 'completed', 'skipped', 'cancelled'];

const queueSchema = new mongoose.Schema(
  {
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    queueNumber: { type: Number, required: true, min: 1 },
    queueDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    status: { type: String, enum: QUEUE_STATUSES, default: 'waiting', index: true },
    approachingNotified: { type: Boolean, default: false },
    checkedInAt: Date,
    calledAt: Date,
    completedAt: Date,
    checkedInBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// Queue numbers are unique per doctor per day — enforced by the database itself.
queueSchema.index({ doctorId: 1, queueDate: 1, queueNumber: 1 }, { unique: true });
queueSchema.index({ queueDate: 1, status: 1 });
// A doctor can serve only one patient at a time — enforced atomically by the database.
queueSchema.index({ doctorId: 1, queueDate: 1 }, { unique: true, partialFilterExpression: { status: 'now_serving' }, name: 'one_now_serving_per_doctor_day' });

// Per-doctor, per-day atomic counter used by the check-in service.
const queueCounterSchema = new mongoose.Schema({
  doctorId: { type: mongoose.Schema.Types.ObjectId, required: true },
  queueDate: { type: String, required: true },
  seq: { type: Number, default: 0 },
});
queueCounterSchema.index({ doctorId: 1, queueDate: 1 }, { unique: true });

module.exports = mongoose.model('Queue', queueSchema);
module.exports.QueueCounter = mongoose.models.QueueCounter || mongoose.model('QueueCounter', queueCounterSchema);
module.exports.QUEUE_STATUSES = QUEUE_STATUSES;
