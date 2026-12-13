const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

async function startTestDb() {
  const server = await MongoMemoryServer.create({ binary: { version: '8.0.4' } });

  // Jest cannot resolve the driver's dynamic import('os') for client metadata.
  // A static adapter keeps the handshake valid inside the test sandbox.
  await mongoose.connect(server.getUri(), {
    serverSelectionTimeoutMS: 5000,
    runtimeAdapters: { os: require('os') },
  });

  return {
    uri: server.getUri(),
    async stop() {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      await server.stop();
    },
  };
}

module.exports = { startTestDb };
