const authService = require('../services/auth.service');
const tokenService = require('../services/token.service');
const { AppError } = require('../utils/AppError');
const { parseCookie } = require('../utils/parseCookie');
const { createCookieOptions } = require('../config/cookies');
const { COOKIE_NAME, ACCESS_TOKEN_TTL_SECONDS } = require('../config/constants');

function createAuthController({ env, logger }) {
  const cookieOptions = createCookieOptions(env);
  const clearOptions = {
    httpOnly: cookieOptions.httpOnly,
    secure: cookieOptions.secure,
    sameSite: cookieOptions.sameSite,
    path: cookieOptions.path,
    ...(cookieOptions.domain ? { domain: cookieOptions.domain } : {}),
  };

  return {
    async register(req, res) {
      const result = await authService.register(req.parsed.body, req.id);
      return res.status(201).json({ success: true, data: result });
    },

    async login(req, res) {
      const result = await authService.login(req.parsed.body, env, req.authContext);
      res.cookie(COOKIE_NAME, result.refreshToken, cookieOptions);
      return res.status(200).json({
        success: true,
        data: {
          user: result.user,
          accessToken: result.accessToken,
          expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        },
      });
    },

    async refresh(req, res) {
      const rawToken = parseCookie(req.get('cookie'), COOKIE_NAME);
      if (!rawToken) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Refresh token required');
      }

      const result = await tokenService.rotateRefreshToken(rawToken, env, req.authContext, logger);
      res.cookie(COOKIE_NAME, result.refreshToken, cookieOptions);
      // Informational only; deliveredAt is never treated as proof of browser receipt.
      await tokenService.markDelivered(result.envelopeId);
      return res.status(200).json({
        success: true,
        data: { accessToken: result.accessToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS },
      });
    },

    async logout(req, res) {
      const rawToken = parseCookie(req.get('cookie'), COOKIE_NAME);
      if (rawToken) {
        await tokenService.revokeRefreshToken(rawToken);
      }
      res.clearCookie(COOKIE_NAME, clearOptions);
      return res.status(204).end();
    },

    async logoutAll(req, res) {
      await tokenService.revokeAllForUser(req.user.id);
      res.clearCookie(COOKIE_NAME, clearOptions);
      return res.status(204).end();
    },

    async me(req, res) {
      const result = await authService.getCurrentUser(req.user.id);
      return res.status(200).json({ success: true, data: result });
    },
  };
}

module.exports = { createAuthController };
