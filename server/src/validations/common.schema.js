const { z } = require('zod');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

const sortSchema = z.object({
  sort: z.string().min(1).optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
});

module.exports = { objectIdSchema, paginationSchema, sortSchema };
