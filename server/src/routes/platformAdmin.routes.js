const express = require('express');

const { createAuthenticate } = require('../middleware/authenticate');
const { createRequirePlatformAdmin } = require('../middleware/requirePlatformAdmin');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const { paginationSchema } = require('../validations/common.schema');
const {
  technicianIdParamSchema,
  listTechniciansQuerySchema,
  suspendTechnicianSchema,
} = require('../validations/platformAdmin.schema');
const { createPlatformAdminController } = require('../controllers/platformAdmin.controller');

function createPlatformAdminRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const requirePlatformAdmin = createRequirePlatformAdmin();
  const controller = createPlatformAdminController();

  router.use(authenticate, requirePlatformAdmin);

  router.get(
    '/technicians',
    validate({ query: listTechniciansQuerySchema }),
    asyncHandler(controller.listTechnicians),
  );
  router.get(
    '/technicians/:technicianId',
    validate({ params: technicianIdParamSchema }),
    asyncHandler(controller.getTechnician),
  );
  router.post(
    '/technicians/:technicianId/verify',
    validate({ params: technicianIdParamSchema }),
    asyncHandler(controller.verifyTechnician),
  );
  router.post(
    '/technicians/:technicianId/suspend',
    validate({ params: technicianIdParamSchema, body: suspendTechnicianSchema }),
    asyncHandler(controller.suspendTechnician),
  );
  router.get('/stats', asyncHandler(controller.getStats));
  router.get(
    '/audit-logs',
    validate({ query: paginationSchema }),
    asyncHandler(controller.listAuditLogs),
  );

  return router;
}

module.exports = { createPlatformAdminRoutes };
