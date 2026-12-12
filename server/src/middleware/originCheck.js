const { AppError } = require('../utils/AppError');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Exact-origin validation for state-changing requests.
 * Origin is checked first; Referer is used only when Origin is absent.
 */
function createOriginCheck(allowedOrigins) {
  const allowed = new Set(allowedOrigins);

  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      return next();
    }

    let candidate = req.get('origin');

    if (!candidate) {
      const referer = req.get('referer');
      if (referer) {
        try {
          candidate = new URL(referer).origin;
        } catch {
          candidate = null;
        }
      }
    }

    if (!candidate || !allowed.has(candidate)) {
      return next(new AppError(403, 'FORBIDDEN', 'Request origin is not allowed'));
    }

    return next();
  };
}

module.exports = { createOriginCheck };
