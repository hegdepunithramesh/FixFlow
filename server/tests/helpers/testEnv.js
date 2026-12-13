const { parseEnv } = require('../../src/config/env');

/** Controlled environment for tests. Never reads process.env or a .env file. */
function makeTestEnv(overrides = {}) {
  return parseEnv({
    NODE_ENV: 'test',
    PORT: 4000,
    MONGODB_URI: 'mongodb://127.0.0.1:27017/fixflow-test',
    CLIENT_ORIGINS: 'http://localhost:5173',
    LOG_LEVEL: 'silent',
    RATE_LIMIT_WINDOW_MS: 900000,
    RATE_LIMIT_MAX: 100,
    REGISTER_RATE_LIMIT_MAX: 5,
    LOGIN_RATE_LIMIT_MAX: 10,
    REFRESH_RATE_LIMIT_MAX: 30,
    LOGOUT_RATE_LIMIT_MAX: 30,
    FAILED_LOGIN_RATE_LIMIT_MAX: 5,
    TRUST_PROXY: 0,
    JWT_ACCESS_SECRET: 'test-jwt-access-secret-at-least-32-chars',
    FINGERPRINT_HASH_SECRET: 'test-fingerprint-secret-at-least-32-chars',
    REFRESH_TOKEN_ENCRYPTION_KEY: 'AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=',
    REFRESH_TOKEN_ENCRYPTION_KEY_ID: 'v1',
    ...overrides,
  });
}

module.exports = { makeTestEnv };
