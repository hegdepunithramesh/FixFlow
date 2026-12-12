const mongoose = require('mongoose');

function getDatabaseState() {
  return mongoose.connection.readyState;
}

async function connectDatabase(env, logger) {
  mongoose.set('strictQuery', true);
  mongoose.connection.on('error', (error) => {
    logger.error({ err: error.message }, 'MongoDB connection error');
  });

  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    logger.info('MongoDB connected');
    return true;
  } catch (error) {
    // The API still starts; /ready reports the disconnected state.
    logger.error(
      { err: error.message },
      'MongoDB connection failed; readiness will report not ready',
    );
    return false;
  }
}

async function disconnectDatabase(logger) {
  if (getDatabaseState() === 0) {
    return;
  }
  await mongoose.disconnect();
  logger.info('MongoDB disconnected');
}

module.exports = { connectDatabase, disconnectDatabase, getDatabaseState };
