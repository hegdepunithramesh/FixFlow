require('dotenv').config();

const { parseEnv } = require('./config/env');
const { createLogger } = require('./config/logger');
const mongoose = require('mongoose');
const { connectDatabase, disconnectDatabase, getDatabaseState } = require('./config/database');
const { reconcileAbandonedRotations } = require('./services/token.service');
const { createReconciliationCoordinator } = require('./services/reconciliationCoordinator');
const { createApp } = require('./app');

async function main() {
  const env = parseEnv(process.env);
  const logger = createLogger(env);

  // A database failure must not prevent the API from starting: /ready reports it.
  await connectDatabase(env, logger);

  const coordinator = createReconciliationCoordinator({
    logger,
    reconcile: (log) => reconcileAbandonedRotations(log, env),
  });

  if (getDatabaseState() === 1) {
    await coordinator.run();
  }
  // Reconciles again if MongoDB reconnects later. Non-fatal and non-overlapping.
  coordinator.listen(mongoose.connection);

  const app = createApp({ env, logger });
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, 'FixFlow API listening');
  });

  const shutdown = async (signal) => {
    logger.info({ signal }, 'shutting down');
    server.close(async () => {
      await disconnectDatabase(logger);
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((error) => {
  console.error('Failed to start API:', error.message);
  process.exitCode = 1;
});
