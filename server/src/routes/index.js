const express = require('express');
const { AppError } = require('../utils/AppError');
const { createHealthRoutes } = require('./health.routes');
const { createAuthRoutes } = require('./auth.routes');
const { createOriginCheck } = require('../middleware/originCheck');
const { createApiRateLimiter } = require('../middleware/rateLimit');

function createRoutes({ env, logger, getDatabaseState } = {}) {
  const router = express.Router();

  router.use(createHealthRoutes({ getDatabaseState }));

  router.use('/api', createOriginCheck(env.CLIENT_ORIGINS));

  // Authenticated and organization routers are mounted ahead of the global limiter/404.
  router.use('/api/auth', createAuthRoutes({ env, logger }));

  router.use('/api', createApiRateLimiter(env), (_req, _res, next) =>
    next(new AppError(404, 'NOT_FOUND', 'Endpoint not found')),
  );

  return router;
}

module.exports = { createRoutes };
