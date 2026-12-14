require('dotenv').config();

const { parseEnv } = require('./config/env');
const { createLogger } = require('./config/logger');
const mongoose = require('mongoose');
const {
  connectDatabase,
  createConnectionRetry,
  disconnectDatabase,
  getDatabaseState,
} = require('./config/database');
const { ensureCriticalIndexes } = require('./config/indexes');
const { createReadiness } = require('./config/readiness');
const { reconcileAbandonedRotations } = require('./services/token.service');
const { createReconciliationCoordinator } = require('./services/reconciliationCoordinator');
const { createApp } = require('./app');

async function main() {
  const env = parseEnv(process.env);
  const logger = createLogger(env);

  // A database failure must not prevent the API from starting: /health stays live
  // and /ready plus the API gate remain closed until indexes are verified.
  await connectDatabase(env, logger);

  const readiness = createReadiness({ logger, ensureCriticalIndexes });
  const connectionRetry = createConnectionRetry({ env, logger });
  const onConnected = () => connectionRetry.pause();
  const onDisconnected = () => connectionRetry.resume();
  const onClose = () => connectionRetry.resume();

  mongoose.connection.on('connected', onConnected);
  mongoose.connection.on('disconnected', onDisconnected);
  mongoose.connection.on('close', onClose);
  // Reconnections retry index initialization; failures keep the gate closed.
  readiness.listen(mongoose.connection);

  if (getDatabaseState() === 1) {
    await readiness.markConnected();
    connectionRetry.pause();
  } else {
    connectionRetry.schedule();
  }

  const coordinator = createReconciliationCoordinator({
    logger,
    reconcile: (log) => reconcileAbandonedRotations(log, env),
  });

  if (getDatabaseState() === 1) {
    await coordinator.run();
  }
  // Reconciles again if MongoDB reconnects later. Non-fatal and non-overlapping.
  coordinator.listen(mongoose.connection);

  const app = createApp({ env, logger, readiness });
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, 'FixFlow API listening');
  });

  const shutdown = async (signal) => {
    logger.info({ signal }, 'shutting down');
    connectionRetry.stop();
    mongoose.connection.off('connected', onConnected);
    mongoose.connection.off('disconnected', onDisconnected);
    mongoose.connection.off('close', onClose);
    readiness.stop();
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
