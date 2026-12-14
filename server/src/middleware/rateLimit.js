const rateLimit = require('express-rate-limit');
const { AppError } = require('../utils/AppError');
const { hashFingerprint } = require('../utils/tokenCrypto');

function defaultHandler(_req, _res, next) {
  return next(new AppError(429, 'RATE_LIMITED', 'Too many requests'));
}

function createLimiter(env, max, options = {}) {
  const { handler, ...rest } = options;

  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    ...rest,
    handler: handler ?? defaultHandler,
  });
}

function createApiRateLimiter(env) {
  return createLimiter(env, env.RATE_LIMIT_MAX);
}

function createRegisterRateLimiter(env) {
  return createLimiter(env, env.REGISTER_RATE_LIMIT_MAX);
}

function createLoginRateLimiter(env) {
  return createLimiter(env, env.LOGIN_RATE_LIMIT_MAX, { skipSuccessfulRequests: true });
}

function createRefreshRateLimiter(env) {
  return createLimiter(env, env.REFRESH_RATE_LIMIT_MAX);
}

function createLogoutRateLimiter(env) {
  return createLimiter(env, env.LOGOUT_RATE_LIMIT_MAX);
}

/** Derives a stable, non-reversible account key from the normalized email. */
function accountKeyGenerator(env) {
  return (req) => {
    const email = req.parsed?.body?.email;
    if (typeof email !== 'string' || email.length === 0) {
      return `anon:${req.ip}`;
    }
    return hashFingerprint(email, env.FINGERPRINT_HASH_SECRET, 'account');
  };
}

function createFailedLoginRateLimiter(env) {
  return createLimiter(env, env.FAILED_LOGIN_RATE_LIMIT_MAX, {
    skipSuccessfulRequests: true,
    keyGenerator: accountKeyGenerator(env),
  });
}

function createJoinCodeRateLimiter(env) {
  return createLimiter(env, env.LOGIN_RATE_LIMIT_MAX);
}

module.exports = {
  createApiRateLimiter,
  createRegisterRateLimiter,
  createLoginRateLimiter,
  createRefreshRateLimiter,
  createLogoutRateLimiter,
  createFailedLoginRateLimiter,
  createJoinCodeRateLimiter,
  accountKeyGenerator,
};
