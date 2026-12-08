const mongoose = require('mongoose');

const STATUSES = ['pending', 'confirmed', 'rejected', 'cancelled', 'checked_in', 'in_progress', 'completed'];
// Statuses that occupy a doctor's slot
const ACTIVE_STATUSES = ['pending', 'confirmed', 'checked_in', 'in_progress'];

const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUSES, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: String,
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const appointmentSchema = new mongoose.Schema(
  {
    appointmentId: { type: String, required: true, unique: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    appointmentDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // YYYY-MM-DD
    appointmentTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    statusHistory: [historySchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancellationReason: String,
    needsReschedule: { type: Boolean, default: false }, // set when a schedule change invalidated this booking
  },
  { timestamps: true }
);

// Hard guarantee: only ONE confirmed/in-flight appointment per doctor slot.
// (Pending requests may stack until staff confirm one; confirmation is what takes the slot.)
appointmentSchema.index(
  { doctorId: 1, appointmentDate: 1, appointmentTime: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['confirmed', 'checked_in', 'in_progress'] } }, name: 'uniq_active_slot' }
);
// Prevent a patient from holding duplicate live bookings for the same doctor/slot.
appointmentSchema.index(
  { patientId: 1, doctorId: 1, appointmentDate: 1, appointmentTime: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ACTIVE_STATUSES } }, name: 'uniq_patient_slot' }
);
appointmentSchema.index({ doctorId: 1, appointmentDate: 1, status: 1 });
appointmentSchema.index({ appointmentDate: 1, status: 1 });

module.exports = mongoose.model('Appointment', appointmentSchema);
module.exports.STATUSES = STATUSES;
module.exports.ACTIVE_STATUSES = ACTIVE_STATUSES;
