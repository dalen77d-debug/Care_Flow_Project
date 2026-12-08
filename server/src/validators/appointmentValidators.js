const { z } = require('zod');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

const createAppointmentSchema = z.object({
  doctorId: objectId,
  appointmentDate: date,
  appointmentTime: time,
  reason: z.string().trim().min(3, 'Please describe the reason').max(500),
  patientId: z.string().trim().max(40).optional(), // staff only: Mongo id or PAT-xxxxxx
});

const updateAppointmentSchema = z.object({
  appointmentDate: date,
  appointmentTime: time,
  reason: z.string().trim().min(3).max(500),
}).partial().strict();

const statusSchema = z.object({
  status: z.enum(['confirmed', 'rejected', 'cancelled', 'in_progress', 'completed', 'checked_in']),
  note: z.string().trim().max(300).optional(),
});

module.exports = { createAppointmentSchema, updateAppointmentSchema, statusSchema };
