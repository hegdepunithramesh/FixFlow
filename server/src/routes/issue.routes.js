const express = require('express');

const { createAuthenticate } = require('../middleware/authenticate');
const { createOrganizationContext } = require('../middleware/organizationContext');
const { createRequireRoles } = require('../middleware/requireRoles');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const {
  createIssueSchema,
  updateIssueSchema,
  assignIssueSchema,
  changeStatusSchema,
  listIssuesQuerySchema,
  listRecycleBinQuerySchema,
  organizationIdParamSchema,
  orgIssueParamsSchema,
} = require('../validations/issue.schema');
const { createIssueController } = require('../controllers/issue.controller');

function createIssueRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const context = createOrganizationContext();
  const members = createRequireRoles('OWNER', 'ADMIN', 'REPORTER');
  const managers = createRequireRoles('OWNER', 'ADMIN');
  const controller = createIssueController();

  router.post(
    '/:organizationId/issues',
    authenticate,
    context,
    members,
    validate({ params: organizationIdParamSchema, body: createIssueSchema }),
    asyncHandler(controller.create),
  );
  router.get(
    '/:organizationId/issues',
    authenticate,
    context,
    members,
    validate({ params: organizationIdParamSchema, query: listIssuesQuerySchema }),
    asyncHandler(controller.list),
  );
  router.get(
    '/:organizationId/issues/:issueId',
    authenticate,
    context,
    members,
    validate({ params: orgIssueParamsSchema }),
    asyncHandler(controller.get),
  );
  router.patch(
    '/:organizationId/issues/:issueId',
    authenticate,
    context,
    managers,
    validate({ params: orgIssueParamsSchema, body: updateIssueSchema }),
    asyncHandler(controller.update),
  );
  router.post(
    '/:organizationId/issues/:issueId/assign',
    authenticate,
    context,
    managers,
    validate({ params: orgIssueParamsSchema, body: assignIssueSchema }),
    asyncHandler(controller.assign),
  );
  router.patch(
    '/:organizationId/issues/:issueId/status',
    authenticate,
    context,
    managers,
    validate({ params: orgIssueParamsSchema, body: changeStatusSchema }),
    asyncHandler(controller.changeStatus),
  );
  router.post(
    '/:organizationId/issues/:issueId/delete',
    authenticate,
    context,
    managers,
    validate({ params: orgIssueParamsSchema }),
    asyncHandler(controller.remove),
  );
  router.get(
    '/:organizationId/recycle-bin',
    authenticate,
    context,
    managers,
    validate({ params: organizationIdParamSchema, query: listRecycleBinQuerySchema }),
    asyncHandler(controller.recycleBin),
  );
  router.post(
    '/:organizationId/recycle-bin/:issueId/restore',
    authenticate,
    context,
    managers,
    validate({ params: orgIssueParamsSchema }),
    asyncHandler(controller.restore),
  );
  router.delete(
    '/:organizationId/recycle-bin/:issueId',
    authenticate,
    context,
    managers,
    validate({ params: orgIssueParamsSchema }),
    asyncHandler(controller.permanentDelete),
  );

  return router;
}

module.exports = { createIssueRoutes };
