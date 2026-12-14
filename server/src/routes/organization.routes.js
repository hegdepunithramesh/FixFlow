const express = require('express');

const { createAuthenticate } = require('../middleware/authenticate');
const { createOrganizationContext } = require('../middleware/organizationContext');
const { createRequireRoles } = require('../middleware/requireRoles');
const { createJoinCodeRateLimiter } = require('../middleware/rateLimit');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const { paginationSchema } = require('../validations/common.schema');
const {
  createOrganizationSchema,
  updateOrganizationSchema,
  updateJoiningSettingsSchema,
  discoverOrganizationsQuerySchema,
  joinOrganizationSchema,
  organizationIdParamSchema,
} = require('../validations/organization.schema');
const { createOrganizationController } = require('../controllers/organization.controller');

function createOrganizationRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const context = createOrganizationContext();
  const managerRoles = createRequireRoles('OWNER', 'ADMIN');
  const ownerOnly = createRequireRoles('OWNER');
  const joinLimiter = createJoinCodeRateLimiter(env);
  const controller = createOrganizationController();

  // Public discovery is intentionally unauthenticated so registration can list
  // discoverable PUBLIC organizations. PRIVATE and ARCHIVED organizations are
  // still excluded by the service, and toPublic() never exposes join-code hashes.
  router.get(
    '/discover',
    validate({ query: discoverOrganizationsQuerySchema }),
    asyncHandler(controller.discover),
  );
  router.post(
    '/',
    authenticate,
    validate({ body: createOrganizationSchema }),
    asyncHandler(controller.create),
  );
  router.get(
    '/',
    authenticate,
    validate({ query: paginationSchema }),
    asyncHandler(controller.list),
  );
  router.post(
    '/:organizationId/join',
    authenticate,
    joinLimiter,
    validate({ params: organizationIdParamSchema, body: joinOrganizationSchema }),
    asyncHandler(controller.join),
  );
  router.get('/:organizationId', authenticate, context, asyncHandler(controller.get));
  router.patch(
    '/:organizationId',
    authenticate,
    context,
    managerRoles,
    validate({ body: updateOrganizationSchema }),
    asyncHandler(controller.update),
  );
  router.patch(
    '/:organizationId/joining',
    authenticate,
    context,
    ownerOnly,
    validate({ body: updateJoiningSettingsSchema }),
    asyncHandler(controller.updateJoiningSettings),
  );
  router.post(
    '/:organizationId/join-code/rotate',
    authenticate,
    context,
    ownerOnly,
    asyncHandler(controller.rotateJoinCode),
  );
  router.get(
    '/:organizationId/audit-logs',
    authenticate,
    context,
    ownerOnly,
    validate({ query: paginationSchema }),
    asyncHandler(controller.listAuditLogs),
  );
  router.post(
    '/:organizationId/archive',
    authenticate,
    context,
    ownerOnly,
    asyncHandler(controller.archive),
  );

  return router;
}

module.exports = { createOrganizationRoutes };
