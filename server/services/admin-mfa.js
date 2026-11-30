import { AdminMfaRepository } from '../repositories/queries/admin-mfa.js';
import { passwordMatchesAsync } from '../security/passwords.js';
/** @file Admin password challenges, encrypted TOTP enrollment, recovery codes and trusted reset. */
import { randomBytes } from 'node:crypto';
import { ApiError, digest } from '../errors.js';
import { base32, matchingStep, secretBox, normalizeAuthenticatorCode } from '../security/totp.js';
const restart = () =>
  new ApiError(401, 'This admin sign-in is no longer active. Start sign in again.', {
    publicCode: 'ADMIN_MFA_RESTART',
  });
const viewId = (token) => digest('admin-view:' + token);
const bad = () => new ApiError(401, 'The verification code is incorrect, expired or already used.');
export class AdminMfa {
  constructor(repo, { key = process.env.ADMIN_MFA_ENCRYPTION_KEY, now = () => Date.now() } = {}) {
    this.persistence = repo.repositories?.adminMfa || new AdminMfaRepository(repo.database || repo);
    this.repo = repo;
    this.box = secretBox(key);
    this.now = now;
    this.configured = this.box.configured;
  }
  ready() {
    if (!this.configured)
      throw new ApiError(503, 'Admin authentication is temporarily unavailable.', {
        publicCode: 'ADMIN_AUTH_UNAVAILABLE',
      });
  }
  async audit(action, username, session) {
    await this.persistence.auditSecurityEventsInsertOne({
      clockValue: this.now(),
      action,
      username,
      session,
    });
  }
  async password(user, value) {
    if (typeof value !== 'string' || value.length > 256) return false;
    return passwordMatchesAsync(user, value, {});
  }
  async begin(username, password) {
    this.ready();
    const user = await this.persistence.beginAdminsFindOne({
      username,
    });
    if (!(await this.password(user, password))) {
      await this.audit('admin_password_failed', username);
      throw new ApiError(401, 'Invalid admin username or password.');
    }
    if (!user.mfa?.secret && !user.mfaEnrollmentAllowed)
      throw new ApiError(
        403,
        'Admin security setup is required. Contact your system administrator.',
      );
    const token = randomBytes(32).toString('hex');
    await this.persistence.beginAdminChallengesInsertOne({
      clockValue: this.now(),
      token,
      username,
      user,
    });
    return {
      challengeToken: token,
      viewId: viewId(token),
      serverTime: new Date(this.now()).toISOString(),
      expiresAt: new Date(this.now() + 300000).toISOString(),
      mfaRequired: true,
      enrollmentRequired: !user.mfa?.secret,
    };
  }
  async subject(token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return '';
    const row = await this.persistence.challengeAdminChallengesFindOne({ token });
    return row?.userId || '';
  }
  async challenge(token, session) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw restart();
    const row = await this.persistence.challengeAdminChallengesFindOne({
      token,
      session,
    });
    if (
      !row ||
      !(row.expiresAt instanceof Date) ||
      !(row.expiresAt.getTime() > this.now()) ||
      !Number.isInteger(row.attempts) ||
      row.attempts < 0 ||
      row.attempts >= 5
    )
      throw restart();
    const user = await this.persistence.challengeAdminsFindOne({
      row,
      session,
    });
    if (
      !user ||
      (user.authVersion || 0) !== row.authVersion ||
      (user.mfaVersion || 0) !== row.mfaVersion
    )
      throw restart();
    return {
      row,
      user,
    };
  }
  async setup(token) {
    this.ready();
    return this.repo.transaction(async (session) => {
      const { row, user } = await this.challenge(token, session);
      if (!row.enrollment || user.mfa?.secret || !user.mfaEnrollmentAllowed) throw bad();
      const secret = row.candidate
        ? this.box.open(row.candidate, user.id)
        : base32(randomBytes(20));
      if (!row.candidate)
        await this.persistence.setupAdminChallengesUpdateOne({
          encryptedSecret: this.box.seal(secret, user.id),
          row,
          session,
        });
      return {
        secret,
        viewId: viewId(token),
        serverTime: new Date(this.now()).toISOString(),
        uri:
          'otpauth://totp/' +
          encodeURIComponent('Nautica:' + user.id) +
          '?' +
          new URLSearchParams({
            secret,
            issuer: 'Nautica',
            algorithm: 'SHA1',
            digits: '6',
            period: '30',
          }),
        expiresAt: row.expiresAt,
      };
    });
  }
  recovery(username, codes) {
    return codes.map((code) => digest(username + ':' + code.replaceAll('-', '').toLowerCase()));
  }
  newCodes() {
    return Array.from(
      {
        length: 8,
      },
      () => randomBytes(16).toString('hex').match(/.{8}/g).join('-'),
    );
  }
  factor(user, code, secret) {
    const step = matchingStep(secret, code, this.now(), user.mfa?.lastStep ?? -1);
    if (step !== null)
      return {
        step,
      };
    const normalized =
      typeof code === 'string' ? code.replaceAll('-', '').trim().toLowerCase() : '';
    if (!/^[a-f0-9]{32}$/.test(normalized)) return null;
    const hash = digest(user.id + ':' + normalized);
    return user.mfa?.recoveryHashes?.includes(hash)
      ? {
          recovery: hash,
        }
      : null;
  }
  async verify(token, input) {
    this.ready();
    if (input?.viewId !== undefined && input.viewId !== viewId(token)) throw restart();
    const result = await this.repo.transaction(async (session) => {
      const { row, user } = await this.challenge(token, session);
      const secret = row.enrollment
        ? row.candidate && this.box.open(row.candidate, user.id)
        : user.mfa?.secret && this.box.open(user.mfa.secret, user.id);
      const code = normalizeAuthenticatorCode(input?.code);
      const factor =
        secret &&
        (row.enrollment
          ? (() => {
              const step = matchingStep(secret, code, this.now());
              return step === null
                ? null
                : {
                    step,
                  };
            })()
          : this.factor(user, code, secret));
      if (!factor) {
        await this.persistence.verifyAdminChallengesUpdateOne({
          row,
          session,
        });
        await this.audit('admin_mfa_failed', user.id, session);
        return null;
      }
      let recoveryCodes;
      if (row.enrollment) {
        if (user.mfa?.secret || !user.mfaEnrollmentAllowed) throw bad();
        recoveryCodes = this.newCodes();
        user.authVersion = (user.authVersion || 0) + 1;
        user.mfaVersion = (user.mfaVersion || 0) + 1;
        user.mfa = {
          secret: this.box.seal(secret, user.id),
          lastStep: factor.step,
          recoveryHashes: this.recovery(user.id, recoveryCodes),
          enabledAt: new Date(this.now()),
        };
        await this.persistence.verifyAdminsUpdateOne({
          user,
          session,
        });
        await this.persistence.verifySessionsDeleteMany({
          user,
          session,
        });
        await this.audit('admin_mfa_enabled', user.id, session);
      } else {
        if (factor.recovery) {
          user.mfa.recoveryHashes = user.mfa.recoveryHashes.filter(
            (hash) => hash !== factor.recovery,
          );
          await this.audit('admin_recovery_used', user.id, session);
        } else user.mfa.lastStep = factor.step;
        await this.persistence.verifyAdminsUpdateOne2({
          user,
          session,
        });
      }
      await this.persistence.verifyAdminChallengesDeleteOne({
        row,
        session,
      });
      await this.audit('admin_mfa_login', user.id, session);
      const loggedIn = await this.repo.newSession(
        {
          ...user,
          factorVerified: true,
        },
        session,
        'admin',
      );
      return {
        ...loggedIn,
        ...(recoveryCodes
          ? {
              recoveryCodes,
            }
          : {}),
      };
    });
    if (!result) throw bad();
    return result;
  }
  async status(username) {
    const user = await this.persistence.statusAdminsFindOne({
      username,
    });
    return {
      enabled: Boolean(user?.mfa?.secret),
      recoveryCodesRemaining: user?.mfa?.recoveryHashes?.length || 0,
      enabledAt: user?.mfa?.enabledAt,
      recentEvents: await this.persistence.statusSecurityEventsFind({
        username,
      }),
    };
  }
  async rotate(username, input) {
    this.ready();
    const result = await this.repo.transaction(async (session) => {
      const user = await this.persistence.rotateAdminsFindOne({
        username,
        session,
      });
      if (!(await this.password(user, input?.password))) return null;
      const factor = this.factor(user, input?.code, this.box.open(user.mfa.secret, username));
      if (!factor) {
        await this.audit('admin_mfa_failed', username, session);
        return null;
      }
      const codes = this.newCodes();
      await this.persistence.rotateAdminsUpdateOne({
        recoveryHashes: this.recovery(username, codes),
        username,
        factor,
        session,
      });
      await this.audit('admin_recovery_rotated', username, session);
      return {
        recoveryCodes: codes,
      };
    });
    if (!result) throw bad();
    return result;
  }
  // Trusted server-console recovery only; never exposed through an HTTP endpoint.
  async reset(username, password) {
    this.ready();
    return this.repo.transaction(async (session) => {
      const user = await this.persistence.resetAdminsFindOne({
        username,
        session,
      });
      if (!(await this.password(user, password)))
        throw new ApiError(401, 'Invalid admin username or password.');
      await this.persistence.resetAdminsUpdateOne({
        username,
        session,
      });
      await this.persistence.resetSessionsDeleteMany({
        username,
        session,
      });
      await this.persistence.resetAdminChallengesDeleteMany({
        username,
        session,
      });
      await this.audit('admin_mfa_reset', username, session);
    });
  }
}
