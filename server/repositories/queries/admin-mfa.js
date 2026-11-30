import { digest } from '../../errors.js';
import { randomUUID } from 'node:crypto';
/** @file adminMfa persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class AdminMfaRepository extends MongoQueryRepository {
  auditSecurityEventsInsertOne({ clockValue, action, username, session }) {
    return this.collection('security_events').insertOne(
      {
        _id: randomUUID(),
        action,
        actor: digest(username),
        at: new Date(clockValue),
      },
      {
        session,
      },
    );
  }
  beginAdminsFindOne({ username }) {
    return this.collection('admins').findOne({
      _id: username,
    });
  }
  beginAdminChallengesInsertOne({ clockValue, token, username, user }) {
    return this.collection('admin_challenges').insertOne({
      _id: digest(token),
      userId: username,
      authVersion: user.authVersion || 0,
      mfaVersion: user.mfaVersion || 0,
      enrollment: !user.mfa?.secret,
      attempts: 0,
      expiresAt: new Date(clockValue + 300000),
    });
  }
  challengeAdminChallengesFindOne({ token, session }) {
    return this.collection('admin_challenges').findOne(
      {
        _id: digest(token),
      },
      {
        session,
      },
    );
  }
  challengeAdminsFindOne({ row, session }) {
    return this.collection('admins').findOne(
      {
        _id: row.userId,
      },
      {
        session,
      },
    );
  }
  setupAdminChallengesUpdateOne({ encryptedSecret, row, session }) {
    return this.collection('admin_challenges').updateOne(
      {
        _id: row._id,
      },
      {
        $set: {
          candidate: encryptedSecret,
        },
      },
      {
        session,
      },
    );
  }
  verifyAdminChallengesUpdateOne({ row, session }) {
    return this.collection('admin_challenges').updateOne(
      {
        _id: row._id,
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
  verifyAdminsUpdateOne({ user, session }) {
    return this.collection('admins').updateOne(
      {
        _id: user.id,
      },
      {
        $set: {
          mfa: user.mfa,
          mfaVersion: user.mfaVersion,
          authVersion: user.authVersion,
          mfaEnrollmentAllowed: false,
        },
      },
      {
        session,
      },
    );
  }
  verifySessionsDeleteMany({ user, session }) {
    return this.collection('sessions').deleteMany(
      {
        userId: user.id,
        role: 'admin',
      },
      {
        session,
      },
    );
  }
  verifyAdminsUpdateOne2({ user, session }) {
    return this.collection('admins').updateOne(
      {
        _id: user.id,
      },
      {
        $set: {
          mfa: user.mfa,
        },
      },
      {
        session,
      },
    );
  }
  verifyAdminChallengesDeleteOne({ row, session }) {
    return this.collection('admin_challenges').deleteOne(
      {
        _id: row._id,
      },
      {
        session,
      },
    );
  }
  statusAdminsFindOne({ username }) {
    return this.collection('admins').findOne({
      _id: username,
    });
  }
  statusSecurityEventsFind({ username }) {
    return this.collection('security_events')
      .find(
        {
          actor: digest(username),
        },
        {
          projection: {
            _id: 0,
            action: 1,
            at: 1,
          },
        },
      )
      .sort({
        at: -1,
      })
      .limit(10)
      .toArray();
  }
  rotateAdminsFindOne({ username, session }) {
    return this.collection('admins').findOne(
      {
        _id: username,
      },
      {
        session,
      },
    );
  }
  rotateAdminsUpdateOne({ recoveryHashes, username, factor, session }) {
    return this.collection('admins').updateOne(
      {
        _id: username,
      },
      {
        $set: {
          'mfa.recoveryHashes': recoveryHashes,
          ...(!factor.recovery
            ? {
                'mfa.lastStep': factor.step,
              }
            : {}),
        },
      },
      {
        session,
      },
    );
  }
  resetAdminsFindOne({ username, session }) {
    return this.collection('admins').findOne(
      {
        _id: username,
      },
      {
        session,
      },
    );
  }
  resetAdminsUpdateOne({ username, session }) {
    return this.collection('admins').updateOne(
      {
        _id: username,
      },
      {
        $unset: {
          mfa: '',
        },
        $set: {
          mfaEnrollmentAllowed: true,
        },
        $inc: {
          authVersion: 1,
          mfaVersion: 1,
        },
      },
      {
        session,
      },
    );
  }
  resetSessionsDeleteMany({ username, session }) {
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
  resetAdminChallengesDeleteMany({ username, session }) {
    return this.collection('admin_challenges').deleteMany(
      {
        userId: username,
      },
      {
        session,
      },
    );
  }
}
