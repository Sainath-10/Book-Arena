import mongoose from 'mongoose';

let warnedAboutTransactions = false;

/**
 * Runs a function inside a MongoDB transaction when the deployment supports it
 * (Atlas or any replica set). Local standalone MongoDB does not support
 * transactions, so we fall back to a normal write and show a warning.
 */
export async function withTransaction(fn) {
  const session = await mongoose.startSession();

  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (error) {
    const message = error?.message || '';
    const transactionsUnavailable =
      /Transaction numbers are only allowed|replica set|mongos|transactions are not supported/i.test(
        message
      );

    if (!transactionsUnavailable) {
      throw error;
    }

    if (!warnedAboutTransactions) {
      warnedAboutTransactions = true;
      console.warn(
        '[db] Transactions are unavailable in this MongoDB deployment. ' +
          'Running the write without a transaction. Use MongoDB Atlas or a replica set for full atomicity.'
      );
    }

    return fn(null);
  } finally {
    await session.endSession();
  }
}
