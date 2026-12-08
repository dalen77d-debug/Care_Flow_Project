const mongoose = require('mongoose');

// Single-document system settings (hospital policy, contact info).
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    hospitalName: { type: String, default: 'CareFlow Hospital' },
    contactEmail: String,
    contactPhone: String,
    address: String,
    cancellationCutoffHours: { type: Number, default: 24 },
    queuePolicy: { type: String, enum: ['on_confirmation', 'on_check_in'], default: 'on_check_in' },
    autoConfirmAppointments: { type: Boolean, default: false },
    maxAdvanceBookingDays: { type: Number, default: 60 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Setting', settingSchema);
