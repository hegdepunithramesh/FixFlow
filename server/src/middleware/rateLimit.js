const rateLimit = require('express-rate-limit');
const { AppError } = require('../utils/AppError');

function createApiRateLimiter(env) {
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, 'RATE_LIMITED', 'Too many requests')),
  });
}

module.exports = { createApiRateLimiter };
