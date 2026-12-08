const { z } = require('zod');
const { passwordRule } = require('./authValidators');

const phone = z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/, 'Invalid phone number');
const dob = z.coerce.date().refine((d) => d < new Date(), 'Date of birth must be in the past');
const emergencyContact = z.object({
  name: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(20).optional(),
  relationship: z.string().trim().max(50).optional(),
});

// Receptionist / admin registering a walk-in patient. Password optional: a temporary one is generated.
const createPatientSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  phone,
  password: passwordRule.optional(),
  dateOfBirth: dob,
  gender: z.enum(['male', 'female', 'other']),
  address: z.string().trim().min(3).max(300),
  emergencyContact: emergencyContact.optional(),
});

const staffUpdatePatientSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone, dateOfBirth: dob,
  gender: z.enum(['male', 'female', 'other']),
  address: z.string().trim().min(3).max(300),
  emergencyContact,
}).partial().strict();

// Patients may edit contact details only; identity fields (DOB, gender) need staff verification.
const selfUpdatePatientSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone,
  address: z.string().trim().min(3).max(300),
  emergencyContact,
}).partial().strict();

module.exports = { createPatientSchema, staffUpdatePatientSchema, selfUpdatePatientSchema };
