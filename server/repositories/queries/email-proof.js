import { digest } from '../../errors.js';
/** @file emailProof persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class EmailProofRepository extends MongoQueryRepository {
  requireUsersFindOne({ id, session }) {
    return this.collection('users').findOne(
      {
        _id: id,
      },
      session
        ? {
            session,
          }
        : {
            readConcern: {
              level: 'linearizable',
            },
            maxTimeMS: 5000,
          },
    );
  }
  requestUsersFindOne({ id }) {
    return this.collection('users').findOne({
      _id: id,
    });
  }
  requestEmailVerificationsReplaceOne({ id, token, user }) {
    return this.collection('email_verifications').replaceOne(
      {
        userId: id,
      },
      {
        _id: id,
        tokenHash: digest(token),
        userId: id,
        email: user.email,
        version: user.authVersion || 0,
        expiresAt: new Date(Date.now() + 900000),
      },
      {
        upsert: true,
      },
    );
  }
  requestEmailCodesDeleteMany({ id }) {
    return this.collection('email_codes').deleteMany({
      _id: id,
    });
  }
  verifyEmailVerificationsFindOne({ id, token, session }) {
    return this.collection('email_verifications').findOne(
      {
        _id: id,
        tokenHash: digest(token),
        userId: id,
        expiresAt: {
          $gt: new Date(),
        },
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
  verifyUsersUpdateOne({ id, user, session }) {
    return this.collection('users').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          verifiedEmail: user.email,
          emailVerifiedAt: new Date().toISOString(),
        },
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
  verifyEmailCodesDeleteMany({ id, session }) {
    return this.collection('email_codes').deleteMany(
      {
        _id: id,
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
