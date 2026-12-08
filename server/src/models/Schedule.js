const mongoose = require('mongoose');

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const breakSchema = new mongoose.Schema(
  {
    start: { type: String, match: TIME, required: true },
    end: { type: String, match: TIME, required: true },
    label: String,
  },
  { _id: false }
);

const unavailableSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // YYYY-MM-DD
    type: { type: String, enum: ['holiday', 'leave', 'special'], default: 'special' },
    reason: String,
  },
  { _id: false }
);

const scheduleSchema = new mongoose.Schema(
  {
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true, unique: true },
    workingDays: { type: [{ type: Number, min: 0, max: 6 }], default: [1, 2, 3, 4, 5] }, // 0 = Sunday
    startTime: { type: String, match: TIME, required: true, default: '09:00' },
    endTime: { type: String, match: TIME, required: true, default: '17:00' },
    breakPeriods: { type: [breakSchema], default: [] },
    consultationDuration: { type: Number, min: 5, max: 120, default: 30 }, // minutes
    maxPatientsPerSlot: { type: Number, min: 1, default: 1 },
    unavailableDates: { type: [unavailableSchema], default: [] },
  },
  { timestamps: true }
);

scheduleSchema.pre('validate', function (next) {
  if (this.startTime >= this.endTime) return next(new Error('startTime must be before endTime'));
  for (const b of this.breakPeriods) {
    if (b.start >= b.end || b.start < this.startTime || b.end > this.endTime)
      return next(new Error('Break periods must be valid and inside working hours'));
  }
  next();
});

module.exports = mongoose.model('Schedule', scheduleSchema);
