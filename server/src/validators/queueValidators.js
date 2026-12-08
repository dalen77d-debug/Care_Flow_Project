const { z } = require('zod');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

module.exports = {
  checkInSchema: z.object({ appointmentId: z.string().trim().min(3).max(40) }), // Mongo id or APT-xxxxxx
  nextSchema: z.object({ doctorId: objectId.optional(), date: date.optional() }),
  queueStatusSchema: z.object({
    status: z.enum(['arrived', 'now_serving', 'completed', 'skipped', 'cancelled']),
    note: z.string().trim().max(300).optional(),
  }),
};
