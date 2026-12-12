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
    ...overrides,
  });
}

module.exports = { makeTestEnv };
