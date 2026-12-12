const cors = require('cors');
const { AppError } = require('../utils/AppError');

function createCorsOptions(env) {
  const allowed = new Set(env.CLIENT_ORIGINS);

  return {
    origin(origin, callback) {
      if (!origin || allowed.has(origin)) {
        return callback(null, true);
      }
      return callback(new AppError(403, 'FORBIDDEN', 'Origin is not allowed'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
  };
}

function createCorsMiddleware(env) {
  return cors(createCorsOptions(env));
}

module.exports = { createCorsOptions, createCorsMiddleware };
