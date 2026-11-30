import { EmailProofRepository } from '../repositories/queries/email-proof.js';
/** @file Account-bound email proof with expiring hashed tokens and transactional single use. */
import { randomBytes } from 'node:crypto';
import { ApiError } from '../errors.js';
import { emailVerified } from '../domain/accounts.js';
export { emailVerified } from '../domain/accounts.js';
export class EmailProof {
  constructor(repo) {
    this.persistence =
      repo.repositories?.emailProof || new EmailProofRepository(repo.database || repo);
    this.repo = repo;
  }
  async require(id, session) {
    const user = await this.persistence.requireUsersFindOne({
      id,
      session,
    });
    if (!emailVerified(user))
      throw new ApiError(403, 'Verify your email address before booking or registering a boat.');
    return user;
  }
  async request(id, { enabled, siteOrigin } = {}) {
    if (!enabled || !siteOrigin)
      throw new ApiError(
        503,
        'Verification email is temporarily unavailable. Please try again later.',
      );
    const user = await this.persistence.requestUsersFindOne({
      id,
    });
    if (!user || emailVerified(user)) return null;
    const token = randomBytes(32).toString('hex');
    await this.persistence.requestEmailVerificationsReplaceOne({
      id,
      token,
      user,
    });
    await this.persistence.requestEmailCodesDeleteMany({
      id,
    });
    const link = new URL('/verify-email', siteOrigin);
    link.hash = 'token=' + token;
    return {
      email: user.email,
      link: link.href,
    };
  }
  async verify(id, token) {
    const bad = () =>
      new ApiError(
        400,
        'This verification link is invalid or expired. Sign in and request a new link.',
      );
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw bad();
    return this.repo.transaction(async (session) => {
      const proof = await this.persistence.verifyEmailVerificationsFindOne({
        id,
        token,
        session,
      });
      const user =
        proof &&
        (await this.persistence.verifyUsersFindOne({
          id,
          session,
        }));
      if (!user || user.email !== proof.email || (user.authVersion || 0) !== proof.version)
        throw bad();
      await this.persistence.verifyUsersUpdateOne({
        id,
        user,
        session,
      });
      await this.persistence.verifyEmailVerificationsDeleteMany({
        id,
        session,
      });
      await this.persistence.verifyEmailCodesDeleteMany({
        id,
        session,
      });
      await this.persistence.verifyOutboxUpdateMany({
        user,
        session,
      });
      return {
        ok: true,
      };
    });
  }
}
