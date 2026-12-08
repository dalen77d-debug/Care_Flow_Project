const { z } = require('zod');
const { passwordRule } = require('./authValidators');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const phone = z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/, 'Invalid phone number');

const profile = {
  departmentId: objectId,
  gender: z.enum(['male', 'female', 'other']).optional(),
  specialty: z.string().trim().min(2).max(100),
  qualifications: z.array(z.string().trim().min(1).max(150)).max(20).default([]),
  licenseNumber: z.string().trim().min(3).max(50),
  experience: z.number().int().min(0).max(70).default(0),
  biography: z.string().trim().max(2000).optional(),
  languages: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  consultationFee: z.number().min(0).default(0),
  profileImage: z.string().trim().url().optional().or(z.literal('')),
  status: z.enum(['pending', 'active', 'inactive', 'suspended']).default('active'),
  isVerified: z.boolean().default(true),
};

const createDoctorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  phone,
  password: passwordRule,
  ...profile,
});

// Admin may change everything except identity credentials.
const adminUpdateDoctorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone,
  ...profile,
}).partial().strict();

// A doctor may only edit their own presentation fields — never license, fee, department or status.
const selfUpdateDoctorSchema = z.object({
  phone,
  biography: profile.biography,
  languages: profile.languages,
  qualifications: profile.qualifications,
  profileImage: profile.profileImage,
}).partial().strict();

module.exports = { createDoctorSchema, adminUpdateDoctorSchema, selfUpdateDoctorSchema };
