const { z } = require('zod');

const E164_PHONE_REGEX = /^\+[1-9]\d{6,14}$/;

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

const phoneSchema = z
  .string()
  .trim()
  .regex(E164_PHONE_REGEX, 'Phone number must be in E.164 format (e.g. +14155552671)');

const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

const sortSchema = z.object({
  sort: z.string().min(1).optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
});

module.exports = {
  E164_PHONE_REGEX,
  objectIdSchema,
  phoneSchema,
  paginationSchema,
  sortSchema,
};
