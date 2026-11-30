import { EmailOtpRepository } from '../repositories/queries/email-otp.js';
/** @file Account-bound email codes with keyed storage, shared cooldown, attempt budget and single use. */
import { randomInt, randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { ApiError } from '../errors.js';
import { emailVerified } from './email-proof.js';
export class EmailOtp {
  constructor(
    repo,
    {
      secret = process.env.EMAIL_OTP_SECRET ||
        process.env.MOBILE_OTP_SECRET ||
        process.env.ADMIN_MFA_ENCRYPTION_KEY ||
        '',
      now = () => Date.now(),
    } = {},
  ) {
    this.persistence = repo.repositories?.emailOtp || new EmailOtpRepository(repo.database || repo);
    this.repo = repo;
    this.now = now;
    this.key =
      secret.length >= 32
        ? createHmac('sha256', secret).update('nautica-email-otp-key-v1').digest()
        : null;
  }
  ready() {
    if (!this.key)
      throw new ApiError(
        503,
        'Verification email is temporarily unavailable. Please try again later.',
      );
  }
  hash(row, code) {
    return createHmac('sha256', this.key)
      .update(
        JSON.stringify(['email-code-v1', row.userId, row.email, row.version, row.nonce, code]),
      )
      .digest('hex');
  }
  async request(id, { enabled } = {}) {
    this.ready();
    if (!enabled)
      throw new ApiError(
        503,
        'Verification email is temporarily unavailable. Please try again later.',
      );
    return this.repo.transaction(async (session) => {
      const user = await this.persistence.requestUsersFindOneAndUpdate({
        id,
        session,
      });
      if (!user) throw new ApiError(401, 'Sign in to verify your email.');
      if (emailVerified(user)) return null;
      const old = await this.persistence.requestEmailCodesFindOne({
          id,
          session,
        }),
        now = this.now();
      if (old && now - new Date(old.sentAt).getTime() < 60000)
        throw new ApiError(429, 'Wait 60 seconds before requesting another email code.', {
          retryAfter: Math.min(
            60,
            Math.ceil((new Date(old.sentAt).getTime() + 60000 - now) / 1000),
          ),
        });
      const code = String(randomInt(1000000)).padStart(6, '0'),
        row = {
          _id: id,
          userId: id,
          email: user.email,
          version: user.authVersion || 0,
          nonce: randomBytes(16).toString('hex'),
          sentAt: new Date(now),
          expiresAt: new Date(now + 600000),
          attempts: 0,
        };
      row.codeHash = this.hash(row, code);
      await this.persistence.requestEmailCodesReplaceOne({
        id,
        row,
        session,
      });
      await this.persistence.requestEmailVerificationsDeleteMany({
        id,
        session,
      });
      return {
        email: user.email,
        code,
      };
    });
  }
  async verify(id, code) {
    this.ready();
    const bad = () =>
      new ApiError(
        400,
        'The email code is incorrect, expired or already used. Request a new code if needed.',
      );
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw bad();
    const success = await this.repo.transaction(async (session) => {
      const row = await this.persistence.verifyEmailCodesFindOne({
          id,
          session,
        }),
        user =
          row &&
          (await this.persistence.verifyUsersFindOne({
            id,
            session,
          }));
      if (
        !user ||
        new Date(row.expiresAt).getTime() <= this.now() ||
        row.attempts >= 5 ||
        row.email !== user.email ||
        row.version !== (user.authVersion || 0)
      )
        return false;
      if (
        !timingSafeEqual(Buffer.from(row.codeHash, 'hex'), Buffer.from(this.hash(row, code), 'hex'))
      ) {
        await this.persistence.verifyEmailCodesUpdateOne({
          id,
          session,
        });
        return false;
      }
      await this.persistence.verifyUsersUpdateOne({
        clockValue: this.now(),
        id,
        user,
        session,
      });
      await this.persistence.verifyEmailCodesDeleteOne({
        id,
        session,
      });
      await this.persistence.verifyEmailVerificationsDeleteMany({
        id,
        session,
      });
      await this.persistence.verifyOutboxUpdateMany({
        user,
        session,
      });
      return true;
    });
    if (!success) throw bad();
    return {
      ok: true,
    };
  }
}
