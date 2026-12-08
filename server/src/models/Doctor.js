const mongoose = require('mongoose');

const doctorSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    doctorId: { type: String, required: true, unique: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    gender: { type: String, enum: ['male', 'female', 'other'] },
    specialty: { type: String, required: true, trim: true, index: true },
    qualifications: [{ type: String, trim: true }],
    licenseNumber: { type: String, required: true, unique: true, trim: true },
    experience: { type: Number, min: 0, max: 70, default: 0 },
    biography: { type: String, maxlength: 2000 },
    languages: [{ type: String, trim: true }],
    consultationFee: { type: Number, min: 0, default: 0 },
    profileImage: String,
    status: { type: String, enum: ['pending', 'active', 'inactive', 'suspended'], default: 'pending', index: true },
    isVerified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

doctorSchema.index({ status: 1, isVerified: 1, departmentId: 1 });

module.exports = mongoose.model('Doctor', doctorSchema);
