const { z } = require('zod');
const { passwordRule } = require('./authValidators');

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/, 'Invalid phone number'),
  password: passwordRule,
  role: z.enum(['receptionist', 'admin']), // doctors are created with their profile (Phase 4); patients self-register
});

const createReceptionistSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/, 'Invalid phone number'),
  password: passwordRule,
}).strict();

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  isActive: z.boolean().optional(),
}).strict();

const resetPasswordSchema = z.object({ newPassword: passwordRule });
const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordRule });
const selfUpdateAccountSchema = z.object({
  phone: z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/, 'Invalid phone number'),
}).strict();

const settingsSchema = z.object({
  hospitalName: z.string().trim().min(2).max(120).optional(),
  contactEmail: z.string().email().optional(),
  contactPhone: z.string().max(30).optional(),
  address: z.string().max(300).optional(),
  cancellationCutoffHours: z.number().int().min(0).max(720).optional(),
  queuePolicy: z.enum(['on_confirmation', 'on_check_in']).optional(),
  autoConfirmAppointments: z.boolean().optional(),
  maxAdvanceBookingDays: z.number().int().min(1).max(365).optional(),
}).strict();

module.exports = {
  createStaffSchema, createReceptionistSchema, updateUserSchema, resetPasswordSchema,
  changePasswordSchema, selfUpdateAccountSchema, settingsSchema,
};
