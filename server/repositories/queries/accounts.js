import { fleetReviewFilter } from './fleet-review-filter.js';
import { journeyEndExpression } from './journey-end-expression.js';
import { digest } from '../../errors.js';
/** @file accounts persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class AccountRepository extends MongoQueryRepository {
  adminBookingFilter(query) {
    const filter = {};
    if (query.view === 'new')
      filter.createdAt = { $gte: new Date(Date.now() - 86400000).toISOString() };
    if (query.cancellation === 'requested') filter['cancellation.status'] = 'requested';
    if (query.cancellation === 'cancelled') filter.status = 'cancelled';
    for (const [key, column] of [
      ['boatId', 'boat.id'],
      ['date', 'trip.date'],
      ['slot', 'trip.slot'],
    ])
      if (query[key]) filter[column] = String(query[key]);
    if (query.q) {
      const term = String(query.q)
        .slice(0, 150)
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = ['id', 'customer.name', 'customer.email', 'customer.phone'].map((key) => ({
        [key]: {
          $regex: term,
          $options: 'i',
        },
      }));
    }
    return filter;
  }
  healthMetadataFindOne() {
    return this.collection('metadata').findOne(
      {
        _id: 'schema',
        state: 'ready',
        version: 1,
      },
      {
        readConcern: {
          level: 'linearizable',
        },
        maxTimeMS: 5000,
      },
    );
  }
  consumeLimitsLimitsFindOneAndUpdate({ id, limit }) {
    const fresh = {
      $lte: [
        {
          $ifNull: ['$expiresAt', new Date(0)],
        },
        '$$NOW',
      ],
    };
    return this.collection('limits').findOneAndUpdate(
      {
        _id: id,
      },
      [
        {
          $set: {
            count: {
              $cond: [
                fresh,
                1,
                {
                  $min: [
                    {
                      $add: ['$count', 1],
                    },
                    limit + 1,
                  ],
                },
              ],
            },
            expiresAt: {
              $cond: [
                fresh,
                {
                  $dateAdd: {
                    startDate: '$$NOW',
                    unit: 'minute',
                    amount: 15,
                  },
                },
                '$expiresAt',
              ],
            },
          },
        },
      ],
      {
        upsert: true,
        returnDocument: 'after',
      },
    );
  }
  newSessionSessionsInsertOne({ token, role, user, session }) {
    return this.collection('sessions').insertOne(
      {
        _id: digest(token),
        role,
        ...(role === 'admin'
          ? {
              mfa: true,
              mfaVersion: user.mfaVersion,
            }
          : {}),
        userId: user.id,
        version: user.authVersion || 0,
        expiresAt: new Date(Date.now() + 28800000),
      },
      {
        session,
      },
    );
  }
  registerUserUsersInsertOne({ user, session }) {
    return this.collection('users').insertOne(user, {
      session,
    });
  }
  loginUserUsersFindOne({ input }) {
    return this.collection('users').findOne({
      email: input.email.trim().toLowerCase(),
    });
  }
  loginUserUsersFindOneAndUpdate({ checked, session }) {
    return this.collection('users').findOneAndUpdate(
      {
        _id: checked._id,
        hash: checked.hash,
      },
      {
        $inc: {
          loginFence: 1,
        },
      },
      {
        session,
        returnDocument: 'after',
      },
    );
  }
  authenticateSessionsFindOne({ token, role, options }) {
    return this.collection('sessions').findOne(
      {
        _id: digest(token),
        role,
        expiresAt: {
          $gt: new Date(),
        },
      },
      options,
    );
  }
  authenticateRecordsFindOne({ role, session, options }) {
    return this.collection(role === 'user' ? 'users' : 'admins').findOne(
      {
        _id: session.userId,
      },
      options,
    );
  }
  logoutUserSessionsDeleteOne({ token }) {
    return this.collection('sessions').deleteOne({
      _id: digest(token),
      role: 'user',
    });
  }
  logoutAdminSessionsDeleteOne({ token }) {
    return this.collection('sessions').deleteOne({
      _id: digest(token),
      role: 'admin',
    });
  }
  setAdminAdminsUpdateOne({ username, salt, hash, session }) {
    return this.collection('admins').updateOne(
      {
        _id: username,
      },
      {
        $set: {
          id: username,
          salt,
          hash,
        },
        $setOnInsert: {
          mfaEnrollmentAllowed: true,
        },
        $inc: {
          authVersion: 1,
        },
      },
      {
        upsert: true,
        session,
      },
    );
  }
  setAdminSessionsDeleteMany({ username, session }) {
    return this.collection('sessions').deleteMany(
      {
        userId: username,
        role: 'admin',
      },
      {
        session,
      },
    );
  }
  changeUserPasswordUsersFindOne({ id }) {
    return this.collection('users').findOne({
      _id: id,
    });
  }
  changeUserPasswordUsersFindOne2({ id, session }) {
    return this.collection('users').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  updatePasswordUsersUpdateOne({ id, salt, hash, session }) {
    return this.collection('users').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          salt,
          hash,
        },
        $inc: {
          authVersion: 1,
        },
      },
      {
        session,
      },
    );
  }
  updatePasswordSessionsDeleteMany({ id, session }) {
    return this.collection('sessions').deleteMany(
      {
        userId: id,
        role: 'user',
      },
      {
        session,
      },
    );
  }
  updatePasswordResetsDeleteMany({ id, session }) {
    return this.collection('resets').deleteMany(
      {
        userId: id,
      },
      {
        session,
      },
    );
  }
  updatePasswordEmailVerificationsDeleteMany({ id, session }) {
    return this.collection('email_verifications').deleteMany(
      {
        userId: id,
      },
      {
        session,
      },
    );
  }
  updatePasswordEmailCodesDeleteMany({ id, session }) {
    return this.collection('email_codes').deleteMany(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  requestPasswordResetUsersFindOne({ email }) {
    return this.collection('users').findOne({
      email,
    });
  }
  requestPasswordResetResetsInsertOne({ token, user, expires }) {
    return this.collection('resets').insertOne({
      _id: digest(token),
      userId: user.id,
      version: user.authVersion || 0,
      expiresAt: new Date(expires),
    });
  }
  resetUserPasswordResetsFindOne({ input }) {
    return this.collection('resets').findOne({
      _id: digest(input.token),
      expiresAt: {
        $gt: new Date(),
      },
    });
  }
  resetUserPasswordUsersFindOne({ existing }) {
    return this.collection('users').findOne({
      _id: existing.userId,
    });
  }
  resetUserPasswordResetsFindOne2({ input, session }) {
    return this.collection('resets').findOne(
      {
        _id: digest(input.token),
        expiresAt: {
          $gt: new Date(),
        },
      },
      {
        session,
      },
    );
  }
  resetUserPasswordUsersFindOne2({ reset, session }) {
    return this.collection('users').findOne(
      {
        _id: reset.userId,
      },
      {
        session,
      },
    );
  }
  lockBoatDay({ input, session }) {
    return this.collection('maintenance').updateOne(
      { _id: 'boat-day:' + input.boatId + ':' + input.date },
      { $inc: { version: 1 } },
      { upsert: true, session },
    );
  }
  overlappingInventory({ input, slots, session }) {
    return this.collection('inventory')
      .find(
        { _id: { $in: slots.map((slot) => [input.boatId, input.date, slot].join('|')) } },
        { ...(session ? { session } : {}) },
      )
      .toArray();
  }
  lockTripInventoryFindOneAndUpdate({ input, session, tripId }) {
    return this.collection('inventory').findOneAndUpdate(
      {
        _id: tripId,
      },
      {
        $inc: {
          version: 1,
        },
        $currentDate: {
          touchedAt: true,
        },
        $setOnInsert: {
          boatId: input.boatId,
          date: input.date,
          slot: input.slot,
          occupied: {},
        },
      },
      {
        upsert: true,
        returnDocument: 'after',
        session,
      },
    );
  }
  availabilityInventoryFindOne({ input, tripId }) {
    return this.collection('inventory').findOne(
      {
        _id: tripId,
      },
      {
        readConcern: {
          level: 'linearizable',
        },
        maxTimeMS: 5000,
      },
    );
  }
  createBookingBookingsFindOne({ input, session }) {
    return this.collection('bookings').findOne(
      {
        requestKey: input.requestKey,
      },
      {
        session,
      },
    );
  }
  createBookingInventoryUpdateOne({ trip, session }) {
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
  createBookingBookingsInsertOne({ storedBooking, session }) {
    return this.collection('bookings').insertOne(storedBooking, {
      session,
    });
  }
  createBookingOutboxInsertOne({ record, audience, session }) {
    return this.collection('outbox').insertOne(
      {
        _id: record.id + ':' + audience,
        bookingId: record.id,
        audience,
        recipient: audience === 'customer' ? record.customer.email : null,
        status: 'pending',
        attempts: 0,
        nextAttemptAt: 0,
        leaseUntil: 0,
        createdAt: record.createdAt,
        messageId: `<${record.id}.${audience}@nautica.invalid>`,
      },
      {
        session,
      },
    );
  }
  createBookingSmsOutboxInsertOne({ record, audience, session }) {
    return this.collection('sms_outbox').insertOne(
      {
        _id: record.id + ':' + audience,
        bookingId: record.id,
        audience,
        recipient: audience === 'customer' ? record.customer.phone : null,
        status: 'pending',
        attempts: 0,
        nextAttemptAt: 0,
        leaseUntil: 0,
        createdAt: record.createdAt,
      },
      {
        session,
      },
    );
  }
  createBookingPaymentsUpdateOne({ receipt, record, session }) {
    return this.collection('payments').updateOne(
      {
        _id: receipt.attemptId,
      },
      {
        $set: {
          status: 'paid',
          bookingId: record.id,
          paymentId: receipt.paymentId,
        },
      },
      {
        session,
      },
    );
  }
  withPaymentRecordsPaymentsFind({ records, session }) {
    return this.collection('payments')
      .find(
        {
          bookingId: {
            $in: records.map((record) => record.id),
          },
          kind: 'booking_payment',
        },
        {
          session,
        },
      )
      .toArray();
  }
  smsNotificationsSmsOutboxFind({ ids, session }) {
    return this.collection('sms_outbox')
      .find(
        {
          bookingId: {
            $in: ids,
          },
        },
        {
          session,
          projection: {
            _id: 0,
            bookingId: 1,
            audience: 1,
            status: 1,
            event: 1,
            attempts: 1,
            sentAt: 1,
            deliveredAt: 1,
            acceptedAt: 1,
            batchId: 1,
          },
        },
      )
      .toArray();
  }
  notificationsForOutboxFind({ id, session }) {
    return this.collection('outbox')
      .find(
        {
          bookingId: id,
        },
        {
          session,
          projection: {
            _id: 0,
            audience: 1,
            status: 1,
            event: 1,
            attempts: 1,
            sentAt: 1,
            nextAttemptAt: 1,
          },
        },
      )
      .sort({
        audience: 1,
      })
      .toArray();
  }
  hasBookingBookingsFindOne({ id }) {
    return this.collection('bookings').findOne(
      {
        _id: id,
      },
      {
        projection: {
          _id: 1,
        },
      },
    );
  }
  userBookingBookingsFindOne({ id, userId, session }) {
    return this.collection('bookings').findOne(
      {
        _id: id,
        userId,
      },
      {
        session,
      },
    );
  }
  bookingHistoryBookingsAggregate({ userId, offset, session, now, view }) {
    const active = {
        $and: [
          {
            $gt: ['$__ends', now],
          },
          {
            $eq: ['$status', 'confirmed'],
          },
        ],
      },
      match =
        view === 'upcoming'
          ? {
              $expr: active,
            }
          : view === 'past'
            ? {
                $expr: {
                  $not: [active],
                },
              }
            : null,
      sort =
        view === 'upcoming'
          ? {
              __ends: 1,
              _id: 1,
            }
          : view === 'past'
            ? {
                __ends: -1,
                _id: -1,
              }
            : {
                createdAt: -1,
                _id: -1,
              };
    return this.collection('bookings')
      .aggregate(
        [
          {
            $match: {
              userId,
            },
          },
          {
            $set: {
              __ends: journeyEndExpression(),
            },
          },
          {
            $facet: {
              counts: [
                {
                  $group: {
                    _id: null,
                    all: {
                      $sum: 1,
                    },
                    upcoming: {
                      $sum: {
                        $cond: [active, 1, 0],
                      },
                    },
                  },
                },
              ],
              records: [
                ...(match
                  ? [
                      {
                        $match: match,
                      },
                    ]
                  : []),
                {
                  $sort: sort,
                },
                {
                  $skip: offset,
                },
                {
                  $limit: 50,
                },
              ],
            },
          },
        ],
        {
          session,
        },
      )
      .toArray();
  }
  userBookingsOutboxFind({ history, session }) {
    return this.collection('outbox')
      .find(
        {
          bookingId: {
            $in: history.records.map((record) => record.id),
          },
        },
        {
          session,
          projection: {
            _id: 0,
            bookingId: 1,
            audience: 1,
            status: 1,
            event: 1,
            sentAt: 1,
          },
        },
      )
      .toArray();
  }
  userBookingsPaymentsCountDocuments({ userId, session }) {
    return this.collection('payments').countDocuments(
      {
        userId,
        kind: {
          $ne: 'booking_payment',
        },
        status: {
          $nin: ['paid', 'demo_paid'],
        },
      },
      {
        session,
      },
    );
  }
  userBookingsPaymentsFind({ userId, history, session }) {
    return this.collection('payments')
      .find(
        {
          userId,
          kind: {
            $ne: 'booking_payment',
          },
          status: {
            $nin: ['paid', 'demo_paid'],
          },
          $or: [
            {
              expires: {
                $gt: history.now.getTime(),
              },
            },
            {
              status: 'refund_required',
            },
          ],
        },
        {
          session,
          projection: {
            _id: 1,
            amount: 1,
            status: 1,
            paymentId: 1,
            refund: 1,
          },
        },
      )
      .sort({
        expires: -1,
      })
      .limit(50)
      .toArray();
  }
  userPaymentsBookingsAggregate({ now, userId, offset }) {
    const active = {
        $and: [
          {
            $gt: ['$__ends', now],
          },
          {
            $eq: ['$record.status', 'confirmed'],
          },
        ],
      },
      pipeline = [
        {
          $match: {
            userId,
          },
        },
        {
          $lookup: {
            from: 'payments',
            localField: 'id',
            foreignField: 'bookingId',
            pipeline: [
              {
                $match: {
                  userId,
                  kind: 'booking_payment',
                },
              },
              {
                $project: {
                  _id: 0,
                  amount: 1,
                  currency: 1,
                  status: 1,
                  method: 1,
                  provider: 1,
                  reference: 1,
                  paidAt: 1,
                },
              },
            ],
            as: '__payment',
          },
        },
        {
          $set: {
            payment: {
              $mergeObjects: [
                '$payment',
                {
                  $ifNull: [
                    {
                      $arrayElemAt: ['$__payment', 0],
                    },
                    {},
                  ],
                },
              ],
            },
          },
        },
        {
          $unset: '__payment',
        },
        {
          $set: {
            __ends: journeyEndExpression(),
          },
        },
        {
          $project: {
            source: {
              $literal: 'booking',
            },
            record: '$$ROOT',
            __ends: 1,
            sortDate: {
              $ifNull: ['$payment.paidAt', '$createdAt'],
            },
          },
        },
        {
          $unionWith: {
            coll: 'payments',
            pipeline: [
              {
                $match: {
                  userId,
                  kind: {
                    $ne: 'booking_payment',
                  },
                  status: {
                    $nin: ['paid', 'demo_paid'],
                  },
                },
              },
              {
                $project: {
                  source: {
                    $literal: 'attempt',
                  },
                  record: '$$ROOT',
                  sortDate: {
                    $dateToString: {
                      date: {
                        $toDate: {
                          $subtract: ['$expires', 900000],
                        },
                      },
                      format: '%Y-%m-%dT%H:%M:%S.%LZ',
                    },
                  },
                },
              },
            ],
          },
        },
        {
          $facet: {
            count: [
              {
                $count: 'total',
              },
            ],
            counts: [
              {
                $match: {
                  source: 'booking',
                },
              },
              {
                $group: {
                  _id: null,
                  all: {
                    $sum: 1,
                  },
                  upcoming: {
                    $sum: {
                      $cond: [active, 1, 0],
                    },
                  },
                },
              },
            ],
            rows: [
              {
                $sort: {
                  sortDate: -1,
                  _id: -1,
                },
              },
              {
                $skip: offset,
              },
              {
                $limit: 50,
              },
            ],
          },
        },
      ];
    return this.collection('bookings')
      .aggregate(pipeline, {
        readConcern: {
          level: 'snapshot',
        },
      })
      .toArray();
  }
  receivedPaymentFilter() {
    return {
      status: {
        $in: [
          'paid',
          'refunded',
          'refund_pending',
          'refund_failed',
          'refund_attention',
          'refund_required',
        ],
      },
      currency: 'INR',
      amount: { $gte: 0 },
      provider: { $ne: 'Simulation' },
      verification: { $ne: 'demo' },
      reference: { $not: /^DEMO-/ },
    };
  }
  async adminActivity({ session }) {
    // MongoDB transactions require sequential commands on their shared session.
    const newBookings = await this.collection('bookings').countDocuments(
      this.adminBookingFilter({ view: 'new' }),
      { session },
    );
    const refundRequests = await this.collection('bookings').countDocuments(
      { 'cancellation.status': 'requested' },
      { session },
    );
    const fleetApprovals = await this.collection('boats').countDocuments(fleetReviewFilter(), {
      session,
    });
    const receipts = await this.collection('payments').countDocuments(
      this.receivedPaymentFilter(),
      { session },
    );
    const unbookedRefunds = await this.collection('payments').countDocuments(
      { status: 'refund_required', bookingId: null },
      { session },
    );
    return {
      newBookings,
      refundRequests: refundRequests + unbookedRefunds,
      fleetApprovals,
      receipts,
    };
  }
  async adminPaymentFailures({ session, offset }) {
    const rows = await this.collection('payment_failures')
      .find({}, { session, projection: { _id: 1, amount: 1, at: 1 } })
      .sort({ at: -1, _id: -1 })
      .skip(offset)
      .limit(50)
      .toArray();
    const total = await this.collection('payment_failures').countDocuments({}, { session });
    return { rows, total };
  }
  async adminReceivedPayments({ session, offset, scope = 'received' }) {
    const groups = {
      pending: ['creating', 'created', 'pending', 'authorized'],
      failed: ['failed', 'expired', 'cancelled'],
      uncertain: ['creation_unknown', 'unknown', 'manual_review'],
      refunds: [
        'refund_required',
        'refund_attention',
        'refund_pending',
        'refund_failed',
        'refunded',
      ],
      demo: ['demo_paid'],
    };
    const filter =
      scope === 'received'
        ? this.receivedPaymentFilter()
        : scope === 'all'
          ? {}
          : scope === 'pending'
            ? {
                status: { $in: groups.pending },
                $or: [{ expires: { $gt: Date.now() } }, { expires: { $exists: false } }],
              }
            : scope === 'failed'
              ? {
                  $or: [
                    { status: { $in: groups.failed } },
                    { status: { $in: ['creating', 'created'] }, expires: { $lte: Date.now() } },
                  ],
                }
              : { status: { $in: groups[scope] } };
    const rows = await this.collection('payments')
      .find(filter, {
        session,
        projection: {
          _id: 1,
          bookingId: 1,
          userId: 1,
          amount: 1,
          currency: 1,
          status: 1,
          method: 1,
          provider: 1,
          reference: 1,
          paymentId: 1,
          paidAt: 1,
          createdAt: 1,
          expires: 1,
          boat: 1,
          refund: 1,
        },
      })
      .sort({ createdAt: -1, _id: -1 })
      .skip(offset)
      .limit(50)
      .toArray();
    const total = await this.collection('payments').countDocuments(filter, { session });
    return { rows, total };
  }
  adminBookingsBookingsFind({ session, query, offset }) {
    const filter = this.adminBookingFilter(query);
    return this.collection('bookings')
      .find(filter, {
        session,
      })
      .sort({
        createdAt: -1,
        _id: -1,
      })
      .skip(offset)
      .limit(50)
      .toArray();
  }
  adminBookingsBookingsCountDocuments({ session, query }) {
    const filter = this.adminBookingFilter(query);
    return this.collection('bookings').countDocuments(filter, {
      session,
    });
  }
}

/** Read models used by application workflows, never exposed directly through HTTP. */
export class AccessRepository extends MongoQueryRepository {
  ownedPayment(requestKey, userId) {
    return this.collection('payments').findOne(
      { requestKey, userId },
      { readConcern: { level: 'linearizable' }, maxTimeMS: 5000 },
    );
  }
  ownedBooking(id, userId) {
    return this.collection('bookings').findOne({ _id: id, userId });
  }
  boardingBooking(id) {
    return this.collection('bookings').findOne({ _id: id });
  }
}
