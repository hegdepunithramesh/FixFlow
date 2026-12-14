const { startTestDb } = require('../helpers/testDb');

describe('test database harness', () => {
  let database;

  beforeAll(async () => {
    database = await startTestDb();
  }, 120000);

  afterAll(async () => {
    if (database) {
      await database.stop();
    }
  }, 30000);

  it('provides a MongoDB URI for integration tests', () => {
    expect(database.uri).toMatch(/^mongodb:\/\//);
  });
});
