const { createApp } = require('../../src/app');
const { createLogger } = require('../../src/config/logger');
const { makeTestEnv } = require('./testEnv');

function createTestApp({ env = makeTestEnv(), logger, getDatabaseState, readiness } = {}) {
  return createApp({
    env,
    logger: logger ?? createLogger(env),
    getDatabaseState,
    readiness,
  });
}

module.exports = { createTestApp };
