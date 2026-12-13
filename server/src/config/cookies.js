const { REFRESH_TOKEN_TTL_MS } = require('./constants');

/**
 * Cookie policy for refresh and future CSRF cookies.
 *
 * Production preference: custom frontend/backend domains under the same parent
 * domain (for example app.fixflow.example and api.fixflow.example). That keeps
 * the cookie first-party, so SameSite=Lax works with Secure.
 *
 * Fallback when custom domains are unavailable (Vercel/Render default hosts):
 * SameSite=None with Secure. Browsers may block third-party cookies in this
 * case; a same-origin Vercel rewrite to the API is the documented mitigation.
 */
function createCookieOptions(env) {
  const isProduction = env.NODE_ENV === 'production';
  const sameSite =
    env.COOKIE_SAME_SITE ?? (isProduction ? (env.COOKIE_DOMAIN ? 'lax' : 'none') : 'lax');

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite,
    path: '/api/auth',
    maxAge: REFRESH_TOKEN_TTL_MS,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

module.exports = { createCookieOptions };
