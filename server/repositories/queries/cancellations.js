import { refundView } from '../../aftercare/policy.js';
import { randomUUID } from 'node:crypto';
/** @file cancellations persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class CancellationRepository extends MongoQueryRepository {
  auditFinancialAuditInsertOne({ action, actor, reference, extra, session }) {
    return this.collection('financial_audit').insertOne(
      {
        _id: randomUUID(),
        action,
        actor,
        reference,
        at: new Date().toISOString(),
        ...extra,
      },
      {
        session,
      },
    );
  }
  requestBookingsFindOneAndUpdate({ id, user, session }) {
    return this.collection('bookings').findOneAndUpdate(
      {
        _id: id,
        userId: user.id,
      },
      {
        $currentDate: {
          cancellationCheckedAt: true,
        },
      },
      {
        session,
        returnDocument: 'after',
      },
    );
  }
  requestBookingsUpdateOne({ id, record, session }) {
    return this.collection('bookings').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          cancellation: record.cancellation,
          cancellationPolicy: record.cancellationPolicy,
          'pass.cancellationPending': true,
        },
      },
      {
        session,
      },
    );
  }
  withdrawBookingsFindOne({ id, user, session }) {
    return this.collection('bookings').findOne(
      {
        _id: id,
        userId: user.id,
      },
      {
        session,
      },
    );
  }
  withdrawBookingsUpdateOne({ id, record, session }) {
    return this.collection('bookings').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          cancellation: record.cancellation,
          'pass.cancellationPending': false,
        },
      },
      {
        session,
      },
    );
  }
  createRefundRefundsFindOne({ payment, session }) {
    return this.collection('refunds').findOne(
      {
        paymentRecordId: payment._id,
      },
      {
        session,
      },
    );
  }
  createRefundRefundsInsertOne({ row, session }) {
    return this.collection('refunds').insertOne(row, {
      session,
    });
  }
  createRefundPaymentsUpdateOne({ payment, simulated, verified, row, session }) {
    return this.collection('payments').updateOne(
      {
        _id: payment._id,
      },
      {
        $set: {
          status: simulated ? 'demo_refunded' : verified ? 'refund_pending' : 'refund_attention',
          refund: refundView({
            ...row,
            id: row._id,
          }),
        },
      },
      {
        session,
      },
    );
  }
  decideBookingsFindOne({ id, session }) {
    return this.collection('bookings').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  decideBookingsUpdateOne({ id, record, session }) {
    return this.collection('bookings').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          cancellation: record.cancellation,
          'pass.cancellationPending': false,
        },
      },
      {
        session,
      },
    );
  }
  decidePaymentsFindOne({ id, session }) {
    return this.collection('payments').findOne(
      {
        bookingId: id,
        kind: 'booking_payment',
      },
      {
        session,
      },
    );
  }
  decideInventoryUpdateOne({ trip, session }) {
    return this.collection('inventory').updateOne(
      {
        _id: trip._id,
      },
      {
        $set: {
          occupied: trip.occupied,
        },
      },
      {
        session,
      },
    );
  }
  decideBookingsUpdateOne2({ id, record, session }) {
    return this.collection('bookings').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          status: record.status,
          cancellation: record.cancellation,
          refund: record.refund,
          payment: record.payment,
          pass: record.pass,
        },
      },
      {
        session,
      },
    );
  }
  decideRecordsUpdateMany({ name, id, session }) {
    return this.collection(name).updateMany(
      {
        bookingId: id,
        kind: {
          $ne: 'notice',
        },
        status: {
          $in: ['pending', 'failed'],
        },
      },
      {
        $set: {
          status: 'suppressed',
        },
      },
      {
        session,
      },
    );
  }
  refundUnbookedPaymentsFindOne({ id, session }) {
    return this.collection('payments').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  refundUnbookedRefundsFindOne({ id, session }) {
    return this.collection('refunds').findOne(
      {
        paymentRecordId: id,
      },
      {
        session,
      },
    );
  }
  refundUnbookedInventoryUpdateOne({ hold, session }) {
    return this.collection('inventory').updateOne(
      {
        _id: hold._id,
      },
      {
        $set: {
          occupied: hold.occupied,
        },
      },
      {
        session,
      },
    );
  }
  auditForRefundRefundsFindOne({ id }) {
    return this.collection('refunds').findOne({
      _id: id,
    });
  }
  auditForRefundFinancialAuditFind({ id, row }) {
    return this.collection('financial_audit')
      .find(
        {
          reference: {
            $in: [id, ...(row.bookingId ? [row.bookingId] : [])],
          },
        },
        {
          projection: {
            _id: 0,
            action: 1,
            actor: 1,
            reference: 1,
            at: 1,
            reason: 1,
            amount: 1,
            generation: 1,
            providerRefundId: 1,
          },
        },
      )
      .sort({
        at: -1,
        _id: -1,
      })
      .limit(200)
      .toArray();
  }
  listRefundsRefundsFind({ session, offset }) {
    return this.collection('refunds')
      .find(
        {},
        {
          session,
        },
      )
      .sort({
        createdAt: -1,
        _id: 1,
      })
      .skip(offset)
      .limit(50)
      .toArray();
  }
  listRefundsRefundsCountDocuments({ session }) {
    return this.collection('refunds').countDocuments(
      {},
      {
        session,
      },
    );
  }
}
