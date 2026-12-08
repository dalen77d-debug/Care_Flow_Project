const mongoose = require('mongoose');

const patientSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    patientId: { type: String, required: true, unique: true, index: true },
    dateOfBirth: {
      type: Date, required: true,
      validate: { validator: (v) => v < new Date(), message: 'Date of birth must be in the past' },
    },
    gender: { type: String, enum: ['male', 'female', 'other'], required: true },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    emergencyContact: {
      name: { type: String, trim: true },
      phone: { type: String, trim: true },
      relationship: { type: String, trim: true },
    },
    registrationDate: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

patientSchema.index({ registrationDate: -1 });

module.exports = mongoose.model('Patient', patientSchema);
