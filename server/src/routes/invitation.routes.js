const express = require('express');

const { createAuthenticate } = require('../middleware/authenticate');
const { createOrganizationContext } = require('../middleware/organizationContext');
const { createRequireRoles } = require('../middleware/requireRoles');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const { paginationSchema } = require('../validations/common.schema');
const {
  createInvitationSchema,
  invitationTokenSchema,
  invitationIdParamSchema,
} = require('../validations/invitation.schema');
const { createInvitationController } = require('../controllers/invitation.controller');

function createInvitationRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const context = createOrganizationContext();
  const ownerOnly = createRequireRoles('OWNER');
  const controller = createInvitationController({ env });

  router.post(
    '/organizations/:organizationId/invitations',
    authenticate,
    context,
    ownerOnly,
    validate({ body: createInvitationSchema }),
    asyncHandler(controller.create),
  );
  router.get(
    '/organizations/:organizationId/invitations',
    authenticate,
    context,
    ownerOnly,
    validate({ query: paginationSchema }),
    asyncHandler(controller.list),
  );
  router.delete(
    '/organizations/:organizationId/invitations/:invitationId',
    authenticate,
    context,
    ownerOnly,
    validate({ params: invitationIdParamSchema }),
    asyncHandler(controller.revoke),
  );
  router.post(
    '/invitations/accept',
    authenticate,
    validate({ body: invitationTokenSchema }),
    asyncHandler(controller.accept),
  );
  router.post(
    '/invitations/reject',
    authenticate,
    validate({ body: invitationTokenSchema }),
    asyncHandler(controller.reject),
  );

  return router;
}

module.exports = { createInvitationRoutes };
