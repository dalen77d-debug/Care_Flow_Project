const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema(
  {
    departmentId: { type: String, required: true, unique: true },
    name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000 },
    location: { type: String, trim: true, maxlength: 120 },
    image: { type: String, trim: true },
    contact: { type: String, trim: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    archivedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

departmentSchema.virtual('doctors', {
  ref: 'Doctor', localField: '_id', foreignField: 'departmentId',
});

module.exports = mongoose.model('Department', departmentSchema);
