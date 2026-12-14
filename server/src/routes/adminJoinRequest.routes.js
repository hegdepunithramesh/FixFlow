const express = require('express');

const { createAuthenticate } = require('../middleware/authenticate');
const { createOrganizationContext } = require('../middleware/organizationContext');
const { createRequireRoles } = require('../middleware/requireRoles');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const { paginationSchema } = require('../validations/common.schema');
const { organizationIdParamSchema } = require('../validations/organization.schema');
const {
  createAdminJoinRequestSchema,
  reviewAdminJoinRequestSchema,
  listAdminJoinRequestsQuerySchema,
  requestIdParamSchema,
  orgRequestParamsSchema,
} = require('../validations/adminJoinRequest.schema');
const { createAdminJoinRequestController } = require('../controllers/adminJoinRequest.controller');

function createAdminJoinRequestRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const context = createOrganizationContext();
  const ownerOnly = createRequireRoles('OWNER');
  const controller = createAdminJoinRequestController();

  router.post(
    '/organizations/:organizationId/admin-requests',
    authenticate,
    validate({ params: organizationIdParamSchema, body: createAdminJoinRequestSchema }),
    asyncHandler(controller.create),
  );
  router.get(
    '/organizations/:organizationId/admin-requests',
    authenticate,
    context,
    ownerOnly,
    validate({ query: listAdminJoinRequestsQuerySchema }),
    asyncHandler(controller.listForOrganization),
  );
  router.post(
    '/organizations/:organizationId/admin-requests/:requestId/approve',
    authenticate,
    context,
    ownerOnly,
    validate({ params: orgRequestParamsSchema, body: reviewAdminJoinRequestSchema }),
    asyncHandler(controller.approve),
  );
  router.post(
    '/organizations/:organizationId/admin-requests/:requestId/reject',
    authenticate,
    context,
    ownerOnly,
    validate({ params: orgRequestParamsSchema, body: reviewAdminJoinRequestSchema }),
    asyncHandler(controller.reject),
  );
  router.get(
    '/admin-requests/me',
    authenticate,
    validate({ query: paginationSchema }),
    asyncHandler(controller.listMine),
  );
  router.post(
    '/admin-requests/:requestId/cancel',
    authenticate,
    validate({ params: requestIdParamSchema }),
    asyncHandler(controller.cancel),
  );

  return router;
}

module.exports = { createAdminJoinRequestRoutes };
