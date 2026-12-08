const { z } = require('zod');

const password = z
  .string()
  .min(8, 'At least 8 characters')
  .regex(/[A-Z]/, 'Needs an uppercase letter')
  .regex(/[a-z]/, 'Needs a lowercase letter')
  .regex(/\d/, 'Needs a number');

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/, 'Invalid phone number'),
  password,
  dateOfBirth: z.coerce.date().refine((d) => d < new Date(), 'Date of birth must be in the past'),
  gender: z.enum(['male', 'female', 'other']),
  address: z.string().trim().min(3).max(300),
  emergencyContact: z
    .object({
      name: z.string().trim().max(100).optional(),
      phone: z.string().trim().max(20).optional(),
      relationship: z.string().trim().max(50).optional(),
    })
    .optional(),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

module.exports = { registerSchema, loginSchema, passwordRule: password };
