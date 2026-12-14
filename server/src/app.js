const express = require('express');
const { createSecurityMiddleware } = require('./config/security');
const { createCorsMiddleware } = require('./config/cors');
const { createRequestContext } = require('./middleware/requestContext');
const { createRoutes } = require('./routes');
const { createNotFoundHandler, createErrorHandler } = require('./middleware/errorHandler');

function createApp({ env, logger, getDatabaseState, readiness } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY ?? (env.NODE_ENV === 'production' ? 1 : 0));
  app.use(createRequestContext(logger));
  app.use(createSecurityMiddleware());
  app.use(createCorsMiddleware(env));
  app.use(express.json({ limit: '1mb' }));
  app.use(createRoutes({ env, logger, getDatabaseState, readiness }));
  app.use(createNotFoundHandler());
  app.use(createErrorHandler(logger));

  return app;
}

module.exports = { createApp };
