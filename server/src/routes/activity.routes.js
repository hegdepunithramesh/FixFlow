const express = require('express');

const { createAuthenticate } = require('../middleware/authenticate');
const { createOrganizationContext } = require('../middleware/organizationContext');
const { createRequireRoles } = require('../middleware/requireRoles');
const { createRequireTechnicianProfile } = require('../middleware/requireTechnicianProfile');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const { createActivityController } = require('../controllers/activity.controller');
const { listActivitiesQuerySchema } = require('../validations/activity.schema');
const { orgIssueParamsSchema, issueIdParamSchema } = require('../validations/issue.schema');

/** Organization members: OWNER/ADMIN/REPORTER, scoped by an active membership. */
function createOrganizationActivityRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const context = createOrganizationContext();
  const members = createRequireRoles('OWNER', 'ADMIN', 'REPORTER');
  const controller = createActivityController();

  router.get(
    '/:organizationId/issues/:issueId/activities',
    authenticate,
    context,
    members,
    validate({ params: orgIssueParamsSchema, query: listActivitiesQuerySchema }),
    asyncHandler(controller.list),
  );

  return router;
}

/** Technicians: no membership; access is limited to their assigned issues. */
function createTechnicianActivityRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const requireTechnicianProfile = createRequireTechnicianProfile();
  const controller = createActivityController();

  router.use(authenticate, requireTechnicianProfile);

  router.get(
    '/issues/:issueId/activities',
    validate({ params: issueIdParamSchema, query: listActivitiesQuerySchema }),
    asyncHandler(controller.list),
  );

  return router;
}

module.exports = { createOrganizationActivityRoutes, createTechnicianActivityRoutes };
