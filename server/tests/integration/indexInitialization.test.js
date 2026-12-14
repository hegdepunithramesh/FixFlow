const mongoose = require('mongoose');

const originalAutoIndex = mongoose.get('autoIndex') ?? true;
mongoose.set('autoIndex', false);

const { startTestDb } = require('../helpers/testDb');
const {
  CRITICAL_INDEX_SPECS,
  ensureCriticalIndexes,
  verifyCriticalIndexes,
} = require('../../src/config/indexes');

describe('critical index initialization with autoIndex disabled', () => {
  let database;
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

  beforeAll(async () => {
    database = await startTestDb();
  }, 120000);

  afterAll(async () => {
    if (database) {
      await database.stop();
    }
    mongoose.set('autoIndex', originalAutoIndex);
  }, 30000);

  it('creates and verifies every critical index when autoIndex is disabled', async () => {
    for (const entry of CRITICAL_INDEX_SPECS) {
      let before = [];
      try {
        before = await entry.model.collection.indexes();
      } catch (error) {
        if (error?.code !== 26 && error?.codeName !== 'NamespaceNotFound') {
          throw error;
        }
      }
      expect(before.some((index) => index.name !== '_id_')).toBe(false);
    }

    const summary = await ensureCriticalIndexes(logger);
    expect(summary).toHaveLength(CRITICAL_INDEX_SPECS.length);

    for (const entry of CRITICAL_INDEX_SPECS) {
      const after = await entry.model.collection.indexes();
      expect(() => verifyCriticalIndexes(entry.model, entry.specs, after)).not.toThrow();
    }
  });
});
