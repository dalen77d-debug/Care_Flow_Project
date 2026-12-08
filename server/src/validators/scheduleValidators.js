const { z } = require('zod');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

const fields = {
  workingDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).transform((d) => [...new Set(d)].sort()),
  startTime: time,
  endTime: time,
  breakPeriods: z.array(z.object({ start: time, end: time, label: z.string().max(40).optional() })).max(6),
  consultationDuration: z.number().int().min(5).max(120),
  maxPatientsPerSlot: z.number().int().min(1).max(5),
  unavailableDates: z.array(z.object({ date, type: z.enum(['holiday', 'leave', 'special']).default('special'), reason: z.string().max(200).optional() })).max(400),
};

const createScheduleSchema = z.object({ doctorId: objectId, ...fields }).partial({ workingDays: true, startTime: true, endTime: true,
  breakPeriods: true, consultationDuration: true, maxPatientsPerSlot: true, unavailableDates: true });

// acknowledgeConflicts: confirm that existing bookings invalidated by this change should be flagged for rescheduling.
const updateScheduleSchema = z.object({ ...fields, acknowledgeConflicts: z.boolean().optional() }).partial().strict();

module.exports = { createScheduleSchema, updateScheduleSchema };
