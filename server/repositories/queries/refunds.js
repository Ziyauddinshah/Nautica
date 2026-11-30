import { randomUUID } from 'node:crypto';
/** @file refunds persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class RefundRepository extends MongoQueryRepository {
  getRefundsFindOne({ id }) {
    return this.collection('refunds').findOne({
      _id: id,
    });
  }
  applyRefundsFindOne({ id, session }) {
    return this.collection('refunds').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  applyRefundsUpdateOne({ id, stored, session }) {
    return this.collection('refunds').updateOne(
      {
        _id: id,
      },
      {
        $set: stored,
        $unset: {
          leaseToken: '',
          lastErrorCode: '',
        },
      },
      {
        session,
      },
    );
  }
  applyPaymentsUpdateOne({ row, paymentStatus, view, session }) {
    return this.collection('payments').updateOne(
      {
        _id: row.paymentRecordId,
      },
      {
        $set: {
          status: paymentStatus,
          refund: view,
        },
      },
      {
        session,
      },
    );
  }
  applyBookingsFindOne({ row, session }) {
    return this.collection('bookings').findOne(
      {
        _id: row.bookingId,
      },
      {
        session,
      },
    );
  }
  applyBookingsUpdateOne({ row, record, view, paymentStatus, session }) {
    return this.collection('bookings').updateOne(
      {
        _id: row.bookingId,
      },
      {
        $set: {
          payment: record.payment,
          refund: view,
          'pass.paymentStatus': paymentStatus,
        },
      },
      {
        session,
      },
    );
  }
  applyPaymentsFindOne({ row, session }) {
    return this.collection('payments').findOne(
      {
        _id: row.paymentRecordId,
      },
      {
        session,
      },
    );
  }
  markRefundsFindOne({ id, session }) {
    return this.collection('refunds').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  markRefundsUpdateOne({ id, status, row, errorCode, session }) {
    return this.collection('refunds').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          status,
          updatedAt: row.updatedAt,
          lastErrorCode: errorCode,
          nextCheckAt: row.nextCheckAt,
          leaseUntil: 0,
        },
        $unset: {
          leaseToken: '',
        },
      },
      {
        session,
      },
    );
  }
  markPaymentsUpdateOne({ row, paymentStatus, view, session }) {
    return this.collection('payments').updateOne(
      {
        _id: row.paymentRecordId,
      },
      {
        $set: {
          status: paymentStatus,
          refund: view,
        },
      },
      {
        session,
      },
    );
  }
  markBookingsUpdateOne({ row, view, paymentStatus, session }) {
    return this.collection('bookings').updateOne(
      {
        _id: row.bookingId,
      },
      {
        $set: {
          refund: view,
          'payment.status': paymentStatus,
          'payment.refund': view,
          'pass.paymentStatus': paymentStatus,
        },
      },
      {
        session,
      },
    );
  }
  markBookingsFindOne({ row, session }) {
    return this.collection('bookings').findOne(
      {
        _id: row.bookingId,
      },
      {
        session,
      },
    );
  }
  markPaymentsFindOne({ row, session }) {
    return this.collection('payments').findOne(
      {
        _id: row.paymentRecordId,
      },
      {
        session,
      },
    );
  }
  claimRefundsFind() {
    return this.collection('refunds')
      .find({
        status: 'sending',
        $expr: {
          $lte: [
            '$leaseUntil',
            {
              $toLong: '$$NOW',
            },
          ],
        },
      })
      .limit(20)
      .toArray();
  }
  claimRefundsFindOneAndUpdate({ session }) {
    return this.collection('refunds').findOneAndUpdate(
      {
        status: 'queued',
      },
      [
        {
          $set: {
            status: 'sending',
            leaseToken: randomUUID(),
            leaseUntil: {
              $add: [
                {
                  $toLong: '$$NOW',
                },
                120000,
              ],
            },
            attempts: {
              $add: [
                {
                  $ifNull: ['$attempts', 0],
                },
                1,
              ],
            },
            firstAttemptAt: {
              $ifNull: ['$firstAttemptAt', '$$NOW'],
            },
          },
        },
      ],
      {
        session,
        returnDocument: 'after',
        sort: {
          createdAt: 1,
        },
      },
    );
  }
  claimPaymentsUpdateOne({ row, view, session }) {
    return this.collection('payments').updateOne(
      {
        _id: row.paymentRecordId,
      },
      {
        $set: {
          status: 'refund_pending',
          refund: view,
        },
      },
      {
        session,
      },
    );
  }
  claimBookingsUpdateOne({ row, view, session }) {
    return this.collection('bookings').updateOne(
      {
        _id: row.bookingId,
      },
      {
        $set: {
          refund: view,
          'payment.status': 'refund_pending',
          'payment.refund': view,
          'pass.paymentStatus': 'refund_pending',
        },
      },
      {
        session,
      },
    );
  }
  retryRefundsFindOne({ id, session }) {
    return this.collection('refunds').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  retryRefundsUpdateOne({ id, generation, row, session }) {
    return this.collection('refunds').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          status: 'queued',
          generation,
          updatedAt: new Date().toISOString(),
          nextCheckAt: 0,
          ...(generation !== row.generation
            ? {
                providerRefundId: null,
                firstAttemptAt: null,
                attempts: 0,
              }
            : {}),
        },
        $unset: {
          leaseToken: '',
        },
      },
      {
        session,
      },
    );
  }
  retryPaymentsUpdateOne({ latest, view, session }) {
    return this.collection('payments').updateOne(
      {
        _id: latest.paymentRecordId,
      },
      {
        $set: {
          status: 'refund_pending',
          refund: view,
        },
      },
      {
        session,
      },
    );
  }
  retryBookingsUpdateOne({ latest, view, session }) {
    return this.collection('bookings').updateOne(
      {
        _id: latest.bookingId,
      },
      {
        $set: {
          refund: view,
          'payment.status': 'refund_pending',
          'payment.refund': view,
          'pass.paymentStatus': 'refund_pending',
        },
      },
      {
        session,
      },
    );
  }
  webhookRefundsFindOne({ remote }) {
    return this.collection('refunds').findOne({
      providerRefundId: remote.id,
    });
  }
  webhookRefundsFindOne2({ remote }) {
    return this.collection('refunds').findOne({
      _id: remote.notes.nautica_refund_id,
    });
  }
  drainRefundsFindOneAndUpdate() {
    return this.collection('refunds').findOneAndUpdate(
      {
        $or: [
          {
            status: {
              $in: ['pending', 'unknown'],
            },
          },
          {
            status: 'processed',
            bankReference: {
              $exists: false,
            },
            processedAt: {
              $gt: new Date(Date.now() - 7 * 86400000).toISOString(),
            },
          },
        ],
        $expr: {
          $lte: [
            '$nextCheckAt',
            {
              $toLong: '$$NOW',
            },
          ],
        },
      },
      [
        {
          $set: {
            nextCheckAt: {
              $add: [
                {
                  $toLong: '$$NOW',
                },
                300000,
              ],
            },
          },
        },
      ],
      {
        returnDocument: 'after',
        sort: {
          nextCheckAt: 1,
        },
      },
    );
  }
}
