const express = require('express');
const { registerSchema, loginSchema } = require('../validations/auth.schema');
const { validate } = require('../middleware/validate');
const { createAuthenticate } = require('../middleware/authenticate');
const { createAuthContext } = require('../middleware/authContext');
const {
  createRegisterRateLimiter,
  createLoginRateLimiter,
  createRefreshRateLimiter,
  createLogoutRateLimiter,
  createFailedLoginRateLimiter,
} = require('../middleware/rateLimit');
const { asyncHandler } = require('../middleware/asyncHandler');
const { createAuthController } = require('../controllers/auth.controller');

function createAuthRoutes({ env, logger }) {
  const router = express.Router();
  const registerLimiter = createRegisterRateLimiter(env);
  const loginLimiter = createLoginRateLimiter(env);
  const failedLoginLimiter = createFailedLoginRateLimiter(env);
  const refreshLimiter = createRefreshRateLimiter(env);
  const logoutLimiter = createLogoutRateLimiter(env);
  const authenticate = createAuthenticate(env);
  const context = createAuthContext(env);
  const controller = createAuthController({ env, logger });

  router.post(
    '/register',
    registerLimiter,
    validate({ body: registerSchema }),
    asyncHandler(controller.register),
  );
  router.post(
    '/login',
    loginLimiter,
    context,
    validate({ body: loginSchema }),
    failedLoginLimiter,
    asyncHandler(controller.login),
  );
  router.post('/refresh', refreshLimiter, context, asyncHandler(controller.refresh));
  router.post('/logout', logoutLimiter, asyncHandler(controller.logout));
  router.post('/logout-all', authenticate, asyncHandler(controller.logoutAll));
  router.get('/me', authenticate, asyncHandler(controller.me));

  return router;
}

module.exports = { createAuthRoutes };
