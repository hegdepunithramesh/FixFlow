require('dotenv').config();

const mongoose = require('mongoose');

const COLLECTION = 'fixflow_transaction_check';

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is required for transaction verification');
    process.exitCode = 1;
    return;
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  const collection = mongoose.connection.db.collection(COLLECTION);
  await collection.deleteMany({});

  const commitSession = await mongoose.startSession();
  try {
    commitSession.startTransaction();
    await collection.insertOne(
      { _id: 'committed', purpose: 'transaction-verification' },
      {
        session: commitSession,
      },
    );
    await commitSession.commitTransaction();

    const committedCount = await collection.countDocuments({ _id: 'committed' });
    if (committedCount !== 1) {
      throw new Error('Committed transaction was not visible after commit');
    }

    const abortSession = await mongoose.startSession();
    try {
      abortSession.startTransaction();
      await collection.insertOne(
        { _id: 'aborted', purpose: 'transaction-verification' },
        {
          session: abortSession,
        },
      );
      await abortSession.abortTransaction();
    } finally {
      await abortSession.endSession();
    }

    const abortedCount = await collection.countDocuments({ _id: 'aborted' });
    if (abortedCount !== 0) {
      throw new Error('Aborted transaction was visible after rollback');
    }

    console.log('Transaction verification passed: commit and rollback both behaved correctly.');
  } finally {
    await commitSession.endSession();
    await collection.deleteMany({});
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(`Transaction verification failed: ${error.message}`);
  process.exitCode = 1;
});
