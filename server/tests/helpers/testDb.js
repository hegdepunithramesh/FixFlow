const { MongoMemoryServer } = require('mongodb-memory-server');

async function startTestDb() {
  const server = await MongoMemoryServer.create({ binary: { version: '8.0.4' } });

  return {
    uri: server.getUri(),
    async stop() {
      await server.stop();
    },
  };
}

module.exports = { startTestDb };
