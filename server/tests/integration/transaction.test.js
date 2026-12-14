const mongoose = require('mongoose');
const { startTestDb } = require('../helpers/testDb');

describe('MongoDB transaction foundation', () => {
  let database;
  let TransactionProbe;

  beforeAll(async () => {
    database = await startTestDb();
    TransactionProbe =
      mongoose.models.TransactionProbe ||
      mongoose.model('TransactionProbe', new mongoose.Schema({ value: String }));
    await TransactionProbe.init();
  }, 120000);

  afterAll(async () => {
    if (database) {
      await database.stop();
    }
  }, 30000);

  afterEach(async () => {
    if (TransactionProbe) {
      await TransactionProbe.deleteMany({});
    }
  });

  it('commits writes made inside a transaction', async () => {
    const session = await mongoose.startSession();

    try {
      session.startTransaction();
      await TransactionProbe.create([{ value: 'committed' }], { session });
      await session.commitTransaction();
    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      session.endSession();
    }

    expect(await TransactionProbe.countDocuments({ value: 'committed' })).toBe(1);
  });

  it('rolls back writes when a transaction is aborted', async () => {
    const session = await mongoose.startSession();

    try {
      session.startTransaction();
      await TransactionProbe.create([{ value: 'rolled-back' }], { session });
      await session.abortTransaction();
    } finally {
      session.endSession();
    }

    expect(await TransactionProbe.countDocuments({ value: 'rolled-back' })).toBe(0);
  });
});
