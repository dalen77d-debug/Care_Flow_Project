const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, maxlength: 150 },
    message: { type: String, required: true, maxlength: 500 },
    type: {
      type: String,
      enum: ['appointment_submitted', 'appointment_confirmed', 'appointment_rejected', 'appointment_cancelled',
             'schedule_changed', 'queue_approaching', 'new_appointment', 'patient_checked_in', 'system'],
      default: 'system',
    },
    link: String,
    isRead: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
