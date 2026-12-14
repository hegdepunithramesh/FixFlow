const express = require('express');

const { createAuthenticate } = require('../middleware/authenticate');
const { createOrganizationContext } = require('../middleware/organizationContext');
const { createRequireRoles } = require('../middleware/requireRoles');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const { paginationSchema } = require('../validations/common.schema');
const {
  userIdParamSchema,
  transferOwnershipSchema,
} = require('../validations/organization.schema');
const { changeRoleSchema } = require('../validations/membership.schema');
const { createMembershipController } = require('../controllers/membership.controller');

function createMembershipRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const context = createOrganizationContext();
  const managerRoles = createRequireRoles('OWNER', 'ADMIN');
  const ownerOnly = createRequireRoles('OWNER');
  const controller = createMembershipController();

  router.get(
    '/:organizationId/members',
    authenticate,
    context,
    validate({ query: paginationSchema }),
    asyncHandler(controller.list),
  );
  router.patch(
    '/:organizationId/members/:userId',
    authenticate,
    context,
    managerRoles,
    validate({ params: userIdParamSchema, body: changeRoleSchema }),
    asyncHandler(controller.changeRole),
  );
  router.delete(
    '/:organizationId/members/:userId',
    authenticate,
    context,
    managerRoles,
    validate({ params: userIdParamSchema }),
    asyncHandler(controller.remove),
  );
  router.post(
    '/:organizationId/ownership-transfer',
    authenticate,
    context,
    ownerOnly,
    validate({ body: transferOwnershipSchema }),
    asyncHandler(controller.transfer),
  );

  return router;
}

module.exports = { createMembershipRoutes };
