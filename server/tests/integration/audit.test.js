const { Types } = require('mongoose');

const { startTestDb } = require('../helpers/testDb');
const AuditLog = require('../../src/models/auditLog.model');

describe('append-only audit log', () => {
  let database;

  beforeAll(async () => {
    database = await startTestDb();
    await AuditLog.init();
  }, 120000);

  afterAll(async () => {
    if (database) await database.stop();
  }, 30000);

  beforeEach(async () => {
    await AuditLog.collection.deleteMany({});
  });

  async function createEntry() {
    return AuditLog.create({
      organizationId: new Types.ObjectId(),
      actorId: new Types.ObjectId(),
      action: 'organization.created',
      targetType: 'Organization',
      targetId: new Types.ObjectId(),
      metadata: { test: true },
      requestId: 'request-1',
    });
  }

  it('has no updatedAt field', async () => {
    const entry = await createEntry();
    expect(entry.toObject()).not.toHaveProperty('updatedAt');
  });

  it('rejects modification through document save', async () => {
    const entry = await createEntry();
    entry.action = 'organization.updated';

    await expect(entry.save()).rejects.toThrow(/append-only/);
  });

  it('rejects query-level updates and deletes', async () => {
    const entry = await createEntry();

    await expect(
      AuditLog.updateOne({ _id: entry._id }, { $set: { action: 'organization.updated' } }),
    ).rejects.toThrow(/append-only/);
    await expect(AuditLog.deleteOne({ _id: entry._id })).rejects.toThrow(/append-only/);
  });
});
