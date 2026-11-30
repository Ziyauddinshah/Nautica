/** @file paymentRecords persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class PaymentRecordRepository extends MongoQueryRepository {
  saveBookingPaymentPaymentsFindOne({ attemptId, session }) {
    return this.collection('payments').findOne(
      {
        _id: attemptId,
      },
      {
        session,
      },
    );
  }
  saveBookingPaymentPaymentsFindOne2({ booking, session }) {
    return this.collection('payments').findOne(
      {
        $or: [
          {
            bookingId: booking.id,
          },
          {
            requestKey: booking.requestKey,
          },
        ],
      },
      {
        session,
      },
    );
  }
  saveBookingPaymentPaymentsUpdateOne({ existing, fields, session }) {
    return this.collection('payments').updateOne(
      {
        _id: existing._id,
      },
      {
        $set: fields,
      },
      {
        session,
      },
    );
  }
  saveBookingPaymentPaymentsInsertOne({ booking, fields, session }) {
    return this.collection('payments').insertOne(
      {
        _id: 'booking:' + booking.id,
        requestKey: booking.requestKey,
        ...fields,
      },
      {
        session,
      },
    );
  }
  async *backfillPaymentRecordsBookingsFind({}) {
    yield* this.collection('bookings').find(
      {},
      {
        projection: {
          _id: 1,
        },
      },
    );
  }
  backfillPaymentRecordsBookingsFindOne({ item, session }) {
    return this.collection('bookings').findOne(
      {
        _id: item._id,
      },
      {
        session,
      },
    );
  }
}
