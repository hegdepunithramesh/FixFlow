const { z } = require('zod');
const { ADMIN_JOIN_REQUEST_STATUSES } = require('../config/constants');
const { objectIdSchema, paginationSchema } = require('./common.schema');

const createAdminJoinRequestSchema = z.strictObject({
  reason: z.string().trim().max(500).optional().default(''),
});

const reviewAdminJoinRequestSchema = z.strictObject({
  reviewNote: z.string().trim().max(500).optional().default(''),
});

const listAdminJoinRequestsQuerySchema = paginationSchema.extend({
  status: z.enum(ADMIN_JOIN_REQUEST_STATUSES).optional(),
});

const requestIdParamSchema = z.object({ requestId: objectIdSchema });
const orgRequestParamsSchema = z.object({
  organizationId: objectIdSchema,
  requestId: objectIdSchema,
});

module.exports = {
  createAdminJoinRequestSchema,
  reviewAdminJoinRequestSchema,
  listAdminJoinRequestsQuerySchema,
  requestIdParamSchema,
  orgRequestParamsSchema,
};
