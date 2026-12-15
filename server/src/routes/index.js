const express = require('express');
const { AppError } = require('../utils/AppError');
const { createHealthRoutes } = require('./health.routes');
const { createAuthRoutes } = require('./auth.routes');
const { createOrganizationRoutes } = require('./organization.routes');
const { createMembershipRoutes } = require('./membership.routes');
const { createInvitationRoutes } = require('./invitation.routes');
const { createAdminJoinRequestRoutes } = require('./adminJoinRequest.routes');
const { createTechnicianRoutes } = require('./technician.routes');
const { createPlatformAdminRoutes } = require('./platformAdmin.routes');
const { createIssueRoutes } = require('./issue.routes');
const { createTechnicianIssueRoutes } = require('./technicianIssue.routes');
const {
  createOrganizationCommentRoutes,
  createTechnicianCommentRoutes,
} = require('./comment.routes');
const {
  createOrganizationActivityRoutes,
  createTechnicianActivityRoutes,
} = require('./activity.routes');
const { createOriginCheck } = require('../middleware/originCheck');
const { createReadinessGate } = require('../middleware/readinessGate');
const { createApiRateLimiter } = require('../middleware/rateLimit');

function createRoutes({ env, logger, getDatabaseState, readiness } = {}) {
  const router = express.Router();

  // Health and readiness stay outside the readiness gate.
  router.use(createHealthRoutes({ getDatabaseState, readiness }));

  router.use('/api', createReadinessGate(readiness));
  router.use('/api', createOriginCheck(env.CLIENT_ORIGINS));

  // Auth endpoints have their own dedicated rate limiters.
  router.use('/api/auth', createAuthRoutes({ env, logger }));

  // Organization-scoped endpoints share the global API limiter.
  router.use('/api', createApiRateLimiter(env));
  router.use('/api/organizations', createOrganizationRoutes({ env }));
  router.use('/api/organizations', createMembershipRoutes({ env }));
  router.use('/api', createInvitationRoutes({ env }));
  router.use('/api', createAdminJoinRequestRoutes({ env }));
  router.use('/api/technicians', createTechnicianRoutes({ env }));
  router.use('/api/platform', createPlatformAdminRoutes({ env }));
  router.use('/api/organizations', createIssueRoutes({ env }));
  router.use('/api/technician', createTechnicianIssueRoutes({ env }));
  router.use('/api/organizations', createOrganizationCommentRoutes({ env }));
  router.use('/api/technician', createTechnicianCommentRoutes({ env }));
  router.use('/api/organizations', createOrganizationActivityRoutes({ env }));
  router.use('/api/technician', createTechnicianActivityRoutes({ env }));

  router.use('/api', (_req, _res, next) =>
    next(new AppError(404, 'NOT_FOUND', 'Endpoint not found')),
  );

  return router;
}

module.exports = { createRoutes };
