const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

async function startTestDb() {
  let replSet;

  try {
    replSet = await MongoMemoryReplSet.create({
      binary: { version: '8.0.4' },
      replSet: { count: 1, storageEngine: 'wiredTiger' },
      instanceOpts: [{ launchTimeout: 60000 }],
    });

    // Jest cannot resolve the driver's dynamic import('os') for client metadata.
    // A static adapter keeps the handshake valid inside the test sandbox.
    await mongoose.connect(replSet.getUri(), {
      serverSelectionTimeoutMS: 5000,
      runtimeAdapters: { os: require('os') },
    });
  } catch (error) {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect().catch(() => {});
    }
    if (replSet) {
      await replSet.stop().catch(() => {});
    }
    throw error;
  }

  let stopped = false;

  return {
    uri: replSet.getUri(),
    replSet,
    async stop() {
      if (stopped) return;
      stopped = true;

      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      await replSet.stop();
    },
  };
}

module.exports = { startTestDb };
