/** @file emailOtp persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class EmailOtpRepository extends MongoQueryRepository {
  requestUsersFindOneAndUpdate({ id, session }) {
    return this.collection('users').findOneAndUpdate(
      {
        _id: id,
      },
      {
        $inc: {
          emailOtpFence: 1,
        },
      },
      {
        session,
        returnDocument: 'after',
      },
    );
  }
  requestEmailCodesFindOne({ id, session }) {
    return this.collection('email_codes').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  requestEmailCodesReplaceOne({ id, row, session }) {
    return this.collection('email_codes').replaceOne(
      {
        _id: id,
      },
      row,
      {
        upsert: true,
        session,
      },
    );
  }
  requestEmailVerificationsDeleteMany({ id, session }) {
    return this.collection('email_verifications').deleteMany(
      {
        userId: id,
      },
      {
        session,
      },
    );
  }
  verifyEmailCodesFindOne({ id, session }) {
    return this.collection('email_codes').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  verifyUsersFindOne({ id, session }) {
    return this.collection('users').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  verifyEmailCodesUpdateOne({ id, session }) {
    return this.collection('email_codes').updateOne(
      {
        _id: id,
      },
      {
        $inc: {
          attempts: 1,
        },
      },
      {
        session,
      },
    );
  }
  verifyUsersUpdateOne({ clockValue, id, user, session }) {
    return this.collection('users').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          verifiedEmail: user.email,
          emailVerifiedAt: new Date(clockValue).toISOString(),
        },
      },
      {
        session,
      },
    );
  }
  verifyEmailCodesDeleteOne({ id, session }) {
    return this.collection('email_codes').deleteOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  verifyEmailVerificationsDeleteMany({ id, session }) {
    return this.collection('email_verifications').deleteMany(
      {
        userId: id,
      },
      {
        session,
      },
    );
  }
  verifyOutboxUpdateMany({ user, session }) {
    return this.collection('outbox').updateMany(
      {
        status: 'verification_required',
        recipient: user.email,
      },
      {
        $set: {
          status: 'pending',
          nextAttemptAt: 0,
        },
      },
      {
        session,
      },
    );
  }
}
