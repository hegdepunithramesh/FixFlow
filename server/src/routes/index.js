const express = require('express');
const { AppError } = require('../utils/AppError');
const { createHealthRoutes } = require('./health.routes');
const { createOriginCheck } = require('../middleware/originCheck');
const { createApiRateLimiter } = require('../middleware/rateLimit');

function createRoutes({ env, getDatabaseState } = {}) {
  const router = express.Router();

  router.use(createHealthRoutes({ getDatabaseState }));

  // Future authenticated routers are mounted here, ahead of the 404 handler.
  router.use('/api', createOriginCheck(env.CLIENT_ORIGINS));
  router.use('/api', createApiRateLimiter(env), (_req, _res, next) =>
    next(new AppError(404, 'NOT_FOUND', 'Endpoint not found')),
  );

  return router;
}

module.exports = { createRoutes };
