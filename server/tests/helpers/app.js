const { createApp } = require('../../src/app');
const { createLogger } = require('../../src/config/logger');
const { makeTestEnv } = require('./testEnv');

function createTestApp({ env = makeTestEnv(), getDatabaseState } = {}) {
  return createApp({ env, logger: createLogger(env), getDatabaseState });
}

module.exports = { createTestApp };
