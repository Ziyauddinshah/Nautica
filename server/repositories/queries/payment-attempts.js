/** @file paymentAttempts persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class PaymentAttemptRepository extends MongoQueryRepository {
  ownedPaymentsFindOne({ id, user }) {
    return this.collection('payments').findOne({
      _id: id,
      userId: user.id,
    });
  }
  reserveBookingsFindOne({ input, session }) {
    return this.collection('bookings').findOne(
      {
        requestKey: input.requestKey,
      },
      {
        session,
      },
    );
  }
  reservePaymentsFindOne({ input, session }) {
    return this.collection('payments').findOne(
      {
        requestKey: input.requestKey,
      },
      {
        session,
      },
    );
  }
  reserveInventoryUpdateOne({ trip, session }) {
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
  reservePaymentsInsertOne({ row, session }) {
    return this.collection('payments').insertOne(row, {
      session,
    });
  }
  creationUnknownPaymentsUpdateOne({ id, session }) {
    return this.collection('payments').updateOne(
      {
        _id: id,
        status: 'creating',
      },
      {
        $set: {
          status: 'creation_unknown',
        },
      },
      { session },
    );
  }
  attachOrderPaymentsUpdateOne({ id, orderId, session }) {
    return this.collection('payments').updateOne(
      {
        _id: id,
        status: 'creating',
      },
      {
        $set: {
          orderId,
          status: 'created',
        },
      },
      { session },
    );
  }
  getPaymentsFindOne({ id }) {
    return this.collection('payments').findOne({
      _id: id,
    });
  }
  findOrderPaymentsFindOne({ orderId }) {
    return this.collection('payments').findOne({
      orderId,
    });
  }
  recoverPaymentsFindOne({ attemptId }) {
    return this.collection('payments').findOne({
      _id: attemptId,
      status: {
        $in: ['creating', 'creation_unknown'],
      },
    });
  }
  recoverPaymentsUpdateOne({ row, orderId, session }) {
    return this.collection('payments').updateOne(
      {
        _id: row._id,
        orderId: {
          $exists: false,
        },
      },
      {
        $set: {
          orderId,
          status: 'created',
        },
      },
      { session },
    );
  }
  confirmPaymentsFindOne({ row, session }) {
    return this.collection('payments').findOne(
      {
        _id: row._id,
      },
      {
        session,
      },
    );
  }
  confirmBookingsFindOne({ current, session }) {
    return this.collection('bookings').findOne(
      {
        _id: current.bookingId,
      },
      {
        session,
      },
    );
  }
  confirmUsersFindOne({ current, session }) {
    return this.collection('users').findOne(
      {
        _id: current.userId,
      },
      {
        session,
      },
    );
  }
  confirmPaymentsFindOne2({ row, session }) {
    return this.collection('payments').findOne(
      {
        _id: row._id,
      },
      {
        session,
      },
    );
  }
  confirmBookingsFindOne2({ latest, session }) {
    return this.collection('bookings').findOne(
      {
        _id: latest.bookingId,
      },
      {
        session,
      },
    );
  }
  confirmPaymentsUpdateOne({ row, paymentId, session }) {
    return this.collection('payments').updateOne(
      {
        _id: row._id,
        status: {
          $ne: 'paid',
        },
      },
      {
        $set: {
          status: 'refund_required',
          paymentId,
        },
      },
      {
        session,
      },
    );
  }
  recordFailurePaymentFailuresUpdateOne({ remote, row, session }) {
    return this.collection('payment_failures').updateOne(
      {
        _id: remote.id,
      },
      {
        $setOnInsert: {
          orderId: row.orderId,
          userId: row.userId,
          at: new Date(),
          amount: remote.amount,
          currency: 'INR',
        },
      },
      {
        upsert: true,
        session,
      },
    );
  }
  attentionPaymentsFind() {
    return this.collection('payments')
      .find({
        status: 'refund_required',
      })
      .sort({
        expires: -1,
      })
      .limit(100)
      .toArray();
  }
}
