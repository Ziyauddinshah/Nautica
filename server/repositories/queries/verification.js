/** @file verification persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class VerificationRepository extends MongoQueryRepository {
  statusOwnerVerificationsFindOne({ userId }) {
    return this.collection('owner_verifications').findOne({
      _id: userId,
    });
  }
  statusUsersFindOne({ userId }) {
    return this.collection('users').findOne({
      _id: userId,
    });
  }
  requireOwnerVerificationsFindOne({ userId, session }) {
    return this.collection('owner_verifications').findOne(
      {
        _id: userId,
      },
      {
        session,
      },
    );
  }
  requireUsersFindOne({ userId, session }) {
    return this.collection('users').findOne(
      {
        _id: userId,
      },
      {
        session,
      },
    );
  }
  requireUsersUpdateOne({ userId, session }) {
    return this.collection('users').updateOne(
      {
        _id: userId,
      },
      {
        $inc: {
          ownerRegistrationFence: 1,
        },
      },
      {
        session,
      },
    );
  }
  requireOwnerVerificationsUpdateOne({ userId, session }) {
    return this.collection('owner_verifications').updateOne(
      {
        _id: userId,
      },
      {
        $inc: {
          fence: 1,
        },
      },
      {
        session,
      },
    );
  }
  sendCodeMobileChallengesFindOne({ userId, session }) {
    return this.collection('mobile_challenges').findOne(
      {
        _id: userId,
      },
      {
        session,
      },
    );
  }
  sendCodeMobileChallengesReplaceOne({ codeHash, userId, id, phone, now, session }) {
    return this.collection('mobile_challenges').replaceOne(
      {
        _id: userId,
      },
      {
        _id: userId,
        id,
        phone,
        hash: codeHash,
        attempts: 0,
        status: 'sending',
        expiresAt: new Date(now + 300000),
        nextSendAt: now + 60000,
      },
      {
        session,
        upsert: true,
      },
    );
  }
  sendCodeMobileChallengesUpdateOne({ userId, id }) {
    return this.collection('mobile_challenges').updateOne(
      {
        _id: userId,
        id,
        status: 'sending',
      },
      {
        $set: {
          status: 'sent',
        },
      },
    );
  }
  sendCodeMobileChallengesUpdateOne2({ userId, id }) {
    return this.collection('mobile_challenges').updateOne(
      {
        _id: userId,
        id,
      },
      {
        $set: {
          status: 'failed',
        },
        $unset: {
          hash: '',
        },
      },
    );
  }
  verifyCodeMobileChallengesFindOne({ userId, session }) {
    return this.collection('mobile_challenges').findOne(
      {
        _id: userId,
      },
      {
        session,
      },
    );
  }
  verifyCodeMobileChallengesUpdateOne({ userId, row, session }) {
    return this.collection('mobile_challenges').updateOne(
      {
        _id: userId,
        id: row.id,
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
  verifyCodeMobileChallengesUpdateOne2({ userId, row, session }) {
    return this.collection('mobile_challenges').updateOne(
      {
        _id: userId,
        id: row.id,
      },
      {
        $set: {
          status: 'used',
        },
        $unset: {
          hash: '',
        },
      },
      {
        session,
      },
    );
  }
  verifyCodeUsersUpdateOne({ userId, row, session }) {
    return this.collection('users').updateOne(
      {
        _id: userId,
      },
      {
        $set: {
          phone: row.phone,
        },
      },
      {
        session,
      },
    );
  }
  verifyCodeOwnerVerificationsUpdateOne({ userId, row, session }) {
    return this.collection('owner_verifications').updateOne(
      {
        _id: userId,
      },
      {
        $set: {
          mobile: {
            phone: row.phone,
            verifiedAt: new Date(),
            consentVersion: 'owner-mobile-v1',
            expiresAt: new Date(Date.now() + 180 * 86400000),
          },
        },
        $inc: {
          fence: 1,
        },
      },
      {
        upsert: true,
        session,
      },
    );
  }
  startIdentityOwnerVerificationsFindOne({ userId, session }) {
    return this.collection('owner_verifications').findOne(
      {
        _id: userId,
      },
      {
        session,
      },
    );
  }
  startIdentityOwnerVerificationsUpdateOne({ userId, id, input, session }) {
    return this.collection('owner_verifications').updateOne(
      {
        _id: userId,
      },
      {
        $set: {
          identityRequest: {
            id,
            method: input.method,
            startedAt: new Date(),
            status: 'starting',
            consentVersion: 'owner-identity-v1',
          },
        },
        $inc: {
          fence: 1,
        },
      },
      {
        session,
        upsert: true,
      },
    );
  }
  startIdentityOwnerVerificationsUpdateOne2({ userId, id, result }) {
    return this.collection('owner_verifications').updateOne(
      {
        _id: userId,
        'identityRequest.id': id,
      },
      {
        $set: {
          'identityRequest.providerId': result.id,
          'identityRequest.status': 'pending',
        },
      },
    );
  }
  finishIdentityOwnerVerificationsFindOne({ userId }) {
    return this.collection('owner_verifications').findOne({
      _id: userId,
    });
  }
  finishIdentityOwnerVerificationsFindOne2({ userId, session }) {
    return this.collection('owner_verifications').findOne(
      {
        _id: userId,
      },
      {
        session,
      },
    );
  }
  finishIdentityUsersFindOne({ userId, session }) {
    return this.collection('users').findOne(
      {
        _id: userId,
      },
      {
        session,
      },
    );
  }
  finishIdentityOwnerVerificationsUpdateOne({ userId, result, request, expiresAt, session }) {
    return this.collection('owner_verifications').updateOne(
      {
        _id: userId,
      },
      {
        $set: {
          identity: {
            name: result.name.trim(),
            method: result.method,
            reference: request.providerId,
            consentVersion: request.consentVersion,
            consentedAt: request.startedAt,
            verifiedAt: new Date(),
            expiresAt,
          },
          'identityRequest.status': 'verified',
        },
        $inc: {
          fence: 1,
        },
      },
      {
        session,
      },
    );
  }
}
