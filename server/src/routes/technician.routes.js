const express = require('express');

const { createAuthenticate } = require('../middleware/authenticate');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/asyncHandler');
const {
  createTechnicianProfileSchema,
  updateTechnicianProfileSchema,
  directoryQuerySchema,
} = require('../validations/technician.schema');
const { createTechnicianController } = require('../controllers/technician.controller');

function createTechnicianRoutes({ env }) {
  const router = express.Router();
  const authenticate = createAuthenticate(env);
  const controller = createTechnicianController();

  router.get(
    '/',
    authenticate,
    validate({ query: directoryQuerySchema }),
    asyncHandler(controller.listDirectory),
  );
  router.post(
    '/profile',
    authenticate,
    validate({ body: createTechnicianProfileSchema }),
    asyncHandler(controller.createProfile),
  );
  router.get('/profile/me', authenticate, asyncHandler(controller.getMyProfile));
  router.patch(
    '/profile/me',
    authenticate,
    validate({ body: updateTechnicianProfileSchema }),
    asyncHandler(controller.updateMyProfile),
  );
  router.post(
    '/profile/me/reverification',
    authenticate,
    asyncHandler(controller.requestReverification),
  );

  return router;
}

module.exports = { createTechnicianRoutes };
