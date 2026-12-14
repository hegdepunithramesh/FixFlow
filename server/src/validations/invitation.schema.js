const { z } = require('zod');
const { INVITABLE_ROLES } = require('../config/constants');
const { objectIdSchema } = require('./common.schema');

const emailSchema = z.string().trim().toLowerCase().email('Invalid email').max(254);

const createInvitationSchema = z.strictObject({
  email: emailSchema,
  role: z.enum(INVITABLE_ROLES),
});

const invitationTokenSchema = z.strictObject({
  token: z.string().trim().min(20).max(200),
});

const invitationIdParamSchema = z.object({ invitationId: objectIdSchema });

module.exports = {
  createInvitationSchema,
  invitationTokenSchema,
  invitationIdParamSchema,
};
