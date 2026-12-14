const express = require('express');

const { createAuthenticate } = require('../middleware/authenticate');
const { createRequireTechnicianProfile } = require('../middleware/requireTechnicianProfile');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const {
  technicianListIssuesQuerySchema,
  technicianChangeStatusSchema,
  issueIdParamSchema,
} = require('../validations/issue.schema');
const { createTechnicianIssueController } = require('../controllers/technicianIssue.controller');

function createTechnicianIssueRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const requireTechnicianProfile = createRequireTechnicianProfile();
  const controller = createTechnicianIssueController();

  router.use(authenticate, requireTechnicianProfile);

  router.get(
    '/issues',
    validate({ query: technicianListIssuesQuerySchema }),
    asyncHandler(controller.list),
  );
  router.get(
    '/issues/:issueId',
    validate({ params: issueIdParamSchema }),
    asyncHandler(controller.get),
  );
  router.patch(
    '/issues/:issueId/status',
    validate({ params: issueIdParamSchema, body: technicianChangeStatusSchema }),
    asyncHandler(controller.changeStatus),
  );

  return router;
}

module.exports = { createTechnicianIssueRoutes };
