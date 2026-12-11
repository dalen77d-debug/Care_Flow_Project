const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['patient', 'doctor', 'receptionist', 'admin'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String, required: true, unique: true, lowercase: true, trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email address'],
    },
    password: { type: String, required: true, minlength: 8, select: false },
    phone: { type: String, required: true, trim: true, match: [/^[+\d][\d\s-]{6,19}$/, 'Invalid phone number'] },
    role: { type: String, enum: ROLES, required: true, default: 'patient', index: true },
    profileImage: { type: String, default: null },
    profileImagePublicId: { type: String, default: null, select: false },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date, default: null },
    lastLoginAt: Date,
    mustChangePassword: { type: Boolean, default: false }, // set for walk-in patients given a temporary password
  },
  { timestamps: true }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, Number(process.env.BCRYPT_ROUNDS) || 12);
  next();
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.profileImagePublicId;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
