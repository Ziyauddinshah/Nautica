/** @file MongoDB connection lifetime and majority transactions; no business workflows. */
import { setTimeout as delay } from 'node:timers/promises';
import { transactionOptions } from './mongo-connection.js';
export class MongoDatabase {
  constructor(connection) {
    Object.assign(this, connection);
  }
  collection(name) {
    return this.db.collection(name);
  }
  /** Retry database work only. Never put provider calls or message sends in this callback. */
  async transaction(work) {
    const session = this.client.startSession(),
      deadline = Date.now() + 10000;
    try {
      for (let attempt = 0; ; attempt++) {
        session.startTransaction(transactionOptions);
        try {
          const result = await work(session);
          // An uncertain COMMIT must retry only COMMIT, never the business callback.
          for (;;)
            try {
              await session.commitTransaction();
              return result;
            } catch (error) {
              if (
                error.hasErrorLabel?.('UnknownTransactionCommitResult') &&
                Date.now() < deadline
              ) {
                await delay(25);
                continue;
              }
              throw error;
            }
        } catch (error) {
          if (session.inTransaction()) await session.abortTransaction().catch(() => {});
          if (
            !error.hasErrorLabel?.('UnknownTransactionCommitResult') &&
            (error.hasErrorLabel?.('TransientTransactionError') || error.code === 11000) &&
            attempt < 12 &&
            Date.now() < deadline
          ) {
            await delay(10 + Math.random() * 30);
            continue;
          }
          throw error;
        }
      }
    } finally {
      await session.endSession();
    }
  }
}
