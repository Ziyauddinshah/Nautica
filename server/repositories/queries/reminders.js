/** @file reminders persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class ReminderRepository extends MongoQueryRepository {
  currentBoatsFindOne({ d }) {
    return this.collection('boats').findOne({
      _id: d.boatId,
    });
  }
  messageBoatsFindOne({ job }) {
    return this.collection('boats').findOne({
      _id: job.notice.document.boatId,
    });
  }
  messageUsersFindOne({ boat }) {
    return this.collection('users').findOne({
      _id: boat.ownerId,
    });
  }
  queueBoatsFindOne({ boatId, session }) {
    return this.collection('boats').findOne(
      {
        _id: boatId,
      },
      {
        session,
      },
    );
  }
  queueUsersFindOne({ boat, session }) {
    return this.collection('users').findOne(
      {
        _id: boat.ownerId,
      },
      {
        session,
      },
    );
  }
  runMaintenanceUpdateOne() {
    return this.collection('maintenance').updateOne(
      {
        _id: 'document-expiry',
      },
      {
        $setOnInsert: {
          leaseUntil: 0,
          nextRunAt: 0,
        },
      },
      {
        upsert: true,
      },
    );
  }
  runMaintenanceFindOneAndUpdate({ token }) {
    return this.collection('maintenance').findOneAndUpdate(
      {
        _id: 'document-expiry',
        $expr: {
          $and: [
            {
              $lte: [
                '$leaseUntil',
                {
                  $toLong: '$$NOW',
                },
              ],
            },
            {
              $lte: [
                '$nextRunAt',
                {
                  $toLong: '$$NOW',
                },
              ],
            },
          ],
        },
      },
      [
        {
          $set: {
            leaseToken: token,
            leaseUntil: {
              $add: [
                {
                  $toLong: '$$NOW',
                },
                120000,
              ],
            },
          },
        },
      ],
      {
        returnDocument: 'after',
      },
    );
  }
  async *runBoatsFind() {
    yield* this.collection('boats').find(
      {},
      {
        projection: {
          _id: 1,
          documents: 1,
        },
      },
    );
  }
  runMaintenanceUpdateOne2({ token }) {
    return this.collection('maintenance').updateOne(
      {
        _id: 'document-expiry',
        leaseToken: token,
      },
      [
        {
          $set: {
            leaseUntil: {
              $add: [
                {
                  $toLong: '$$NOW',
                },
                120000,
              ],
            },
          },
        },
      ],
    );
  }
  runMaintenanceUpdateOne3({ token, success }) {
    return this.collection('maintenance').updateOne(
      {
        _id: 'document-expiry',
        leaseToken: token,
      },
      [
        {
          $set: {
            leaseUntil: 0,
            lastRunAt: '$$NOW',
            nextRunAt: {
              $add: [
                {
                  $toLong: '$$NOW',
                },
                success ? 3600000 : 60000,
              ],
            },
          },
        },
        {
          $unset: 'leaseToken',
        },
      ],
    );
  }
  statusOutboxFind({ projection, id, actor }) {
    const filter = {
      boatId: id,
      event: 'document_expiry',
      ...(actor.role === 'admin'
        ? {}
        : {
            audience: 'owner',
          }),
    };
    return this.collection('outbox')
      .find(filter, {
        projection,
      })
      .sort({
        createdAt: -1,
      })
      .limit(100)
      .toArray();
  }
  statusSmsOutboxFind({ projection, id, actor }) {
    const filter = {
      boatId: id,
      event: 'document_expiry',
      ...(actor.role === 'admin'
        ? {}
        : {
            audience: 'owner',
          }),
    };
    return this.collection('sms_outbox')
      .find(filter, {
        projection,
      })
      .sort({
        createdAt: -1,
      })
      .limit(100)
      .toArray();
  }
  retryOutboxUpdateMany({ id }) {
    return this.collection('outbox').updateMany(
      {
        boatId: id,
        event: 'document_expiry',
        status: 'failed',
      },
      {
        $set: {
          status: 'pending',
          attempts: 0,
          nextAttemptAt: 0,
        },
      },
    );
  }
  retrySmsOutboxUpdateMany({ id }) {
    return this.collection('sms_outbox').updateMany(
      {
        boatId: id,
        event: 'document_expiry',
        status: 'failed',
        batchId: {
          $exists: false,
        },
      },
      {
        $set: {
          status: 'pending',
          attempts: 0,
          nextAttemptAt: 0,
        },
      },
    );
  }
}
