const { z } = require('zod');
const { ORGANIZATION_TYPES, ORGANIZATION_VISIBILITIES } = require('../config/constants');
const { objectIdSchema, paginationSchema } = require('./common.schema');

function validateJoiningPolicy(visibility, directJoiningEnabled, requireJoinCode, ctx) {
  if (requireJoinCode && !directJoiningEnabled) {
    ctx.addIssue({
      code: 'custom',
      path: ['requireJoinCode'],
      message: 'requireJoinCode requires directJoiningEnabled to be true',
    });
  }
  if (visibility === 'PRIVATE' && directJoiningEnabled && !requireJoinCode) {
    ctx.addIssue({
      code: 'custom',
      path: ['directJoiningEnabled'],
      message: 'PRIVATE organizations cannot allow code-free direct joining',
    });
  }
}

const joiningInputSchema = z.strictObject({
  directJoiningEnabled: z.boolean().default(false),
  requireJoinCode: z.boolean().default(false),
});

const createOrganizationSchema = z
  .strictObject({
    name: z.string().trim().min(2).max(120),
    type: z.enum(ORGANIZATION_TYPES).optional(),
    description: z.string().trim().max(500).optional(),
    address: z.string().trim().max(240).optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    pinCode: z.string().trim().max(20).optional(),
    visibility: z.enum(ORGANIZATION_VISIBILITIES).optional(),
    joining: joiningInputSchema.optional(),
  })
  .superRefine((value, ctx) => {
    const visibility = value.visibility ?? 'PRIVATE';
    const directJoiningEnabled = value.joining?.directJoiningEnabled ?? false;
    const requireJoinCode = value.joining?.requireJoinCode ?? false;
    validateJoiningPolicy(visibility, directJoiningEnabled, requireJoinCode, ctx);
  });

const updateOrganizationSchema = z
  .strictObject({
    name: z.string().trim().min(2).max(120).optional(),
    type: z.enum(ORGANIZATION_TYPES).optional(),
    description: z.string().trim().max(500).optional(),
    address: z.string().trim().max(240).optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    pinCode: z.string().trim().max(20).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

const updateJoiningSettingsSchema = z
  .strictObject({
    visibility: z.enum(ORGANIZATION_VISIBILITIES).optional(),
    directJoiningEnabled: z.boolean().optional(),
    requireJoinCode: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

const discoverOrganizationsQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  type: z.enum(ORGANIZATION_TYPES).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
});

const joinOrganizationSchema = z.strictObject({
  joinCode: z.string().trim().min(4).max(32).optional(),
});

const organizationIdParamSchema = z.object({ organizationId: objectIdSchema });
const userIdParamSchema = z.object({ userId: objectIdSchema });
const transferOwnershipSchema = z.strictObject({ newOwnerUserId: objectIdSchema });

module.exports = {
  validateJoiningPolicy,
  createOrganizationSchema,
  updateOrganizationSchema,
  updateJoiningSettingsSchema,
  discoverOrganizationsQuerySchema,
  joinOrganizationSchema,
  organizationIdParamSchema,
  userIdParamSchema,
  transferOwnershipSchema,
};
