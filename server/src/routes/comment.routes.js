const express = require('express');

const { createAuthenticate } = require('../middleware/authenticate');
const { createOrganizationContext } = require('../middleware/organizationContext');
const { createRequireRoles } = require('../middleware/requireRoles');
const { createRequireTechnicianProfile } = require('../middleware/requireTechnicianProfile');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const { createCommentController } = require('../controllers/comment.controller');
const {
  createCommentSchema,
  updateCommentSchema,
  listCommentsQuerySchema,
  orgIssueCommentParamsSchema,
  technicianIssueCommentParamsSchema,
} = require('../validations/comment.schema');
const { orgIssueParamsSchema, issueIdParamSchema } = require('../validations/issue.schema');

/** Organization members: OWNER/ADMIN/REPORTER, scoped by an active membership. */
function createOrganizationCommentRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const context = createOrganizationContext();
  const members = createRequireRoles('OWNER', 'ADMIN', 'REPORTER');
  const controller = createCommentController();
  const base = '/:organizationId/issues/:issueId';

  router.get(
    `${base}/comments`,
    authenticate,
    context,
    members,
    validate({ params: orgIssueParamsSchema, query: listCommentsQuerySchema }),
    asyncHandler(controller.list),
  );
  router.post(
    `${base}/comments`,
    authenticate,
    context,
    members,
    validate({ params: orgIssueParamsSchema, body: createCommentSchema }),
    asyncHandler(controller.create),
  );
  router.patch(
    `${base}/comments/:commentId`,
    authenticate,
    context,
    members,
    validate({ params: orgIssueCommentParamsSchema, body: updateCommentSchema }),
    asyncHandler(controller.update),
  );
  router.delete(
    `${base}/comments/:commentId`,
    authenticate,
    context,
    members,
    validate({ params: orgIssueCommentParamsSchema }),
    asyncHandler(controller.remove),
  );

  return router;
}

/** Technicians: no membership; access is limited to their assigned issues. */
function createTechnicianCommentRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const requireTechnicianProfile = createRequireTechnicianProfile();
  const controller = createCommentController();
  const base = '/issues/:issueId';

  router.use(authenticate, requireTechnicianProfile);

  router.get(
    `${base}/comments`,
    validate({ params: issueIdParamSchema, query: listCommentsQuerySchema }),
    asyncHandler(controller.list),
  );
  router.post(
    `${base}/comments`,
    validate({ params: issueIdParamSchema, body: createCommentSchema }),
    asyncHandler(controller.create),
  );
  router.patch(
    `${base}/comments/:commentId`,
    validate({ params: technicianIssueCommentParamsSchema, body: updateCommentSchema }),
    asyncHandler(controller.update),
  );
  router.delete(
    `${base}/comments/:commentId`,
    validate({ params: technicianIssueCommentParamsSchema }),
    asyncHandler(controller.remove),
  );

  return router;
}

module.exports = { createOrganizationCommentRoutes, createTechnicianCommentRoutes };
