const mongoose = require('mongoose');

/**
 * Runs sequential MongoDB operations in one transaction.
 * `work` receives the active session and must not use Promise.all for writes.
 */
async function withTransaction(work) {
  const session = await mongoose.startSession();

  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = { withTransaction };
