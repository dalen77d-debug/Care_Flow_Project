const { z } = require('zod');

const base = {
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  location: z.string().trim().max(120).optional(),
  image: z.string().trim().url().optional().or(z.literal('')),
  contact: z.string().trim().max(60).optional(),
  status: z.enum(['active', 'inactive']).optional(),
};
module.exports = {
  createDepartmentSchema: z.object(base),
  updateDepartmentSchema: z.object(base).partial().strict(),
};
