/** @file Server-controlled owner capabilities derived from applications and independently approved boats. */
import { OwnerAccessRepository } from '../repositories/queries/owner-access.js';
import { ApiError } from '../errors.js';
export class OwnerAccess {
  constructor(repo) {
    this.repo = repo;
    this.persistence = new OwnerAccessRepository(repo.database || repo);
  }
  async status(id, session) {
    const user = await this.persistence.user(id, session);
    if (!user) throw new ApiError(401, 'Sign in to continue.');
    if (await this.persistence.boat(id, true, session))
      return { status: 'approved', canRegister: true, canViewBookings: true };
    const applied =
      Boolean(user.ownerApplication?.appliedAt) ||
      Boolean(await this.persistence.boat(id, false, session));
    return { status: applied ? 'applicant' : 'none', canRegister: applied, canViewBookings: false };
  }
  async requireApplicant(id, session) {
    const access = await this.status(id, session);
    if (!access.canRegister)
      throw new ApiError(403, 'Apply to become a boat owner before registering a boat.');
    return access;
  }
  async apply(id, input) {
    if (input?.acceptResponsibilities !== true)
      throw new ApiError(400, 'Accept the boat-owner responsibilities to apply.');
    return this.repo.transaction(async (session) => {
      await this.status(id, session);
      await this.persistence.apply(
        id,
        { appliedAt: new Date().toISOString(), responsibilitiesVersion: 'owner-v1' },
        session,
      );
      return this.status(id, session);
    });
  }
  async bookings(id, query = {}) {
    const offset = Number(query.offset || 0);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000)
      throw new ApiError(400, 'Invalid page.');
    return this.repo.transaction(async (session) => {
      if (!(await this.status(id, session)).canViewBookings)
        throw new ApiError(403, 'An approved boat is required to view owner bookings.');
      const { rows, total } = await this.persistence.bookings(id, offset, session);
      return {
        total,
        offset,
        limit: 50,
        bookings: rows.map((row) => ({
          id: row.id,
          status: row.status,
          boat: { id: row.boat.id, name: row.boat.name, pier: row.boat.pier },
          trip: {
            date: row.trip.date,
            slot: row.trip.slot,
            guests: row.trip.guests,
            seats: row.trip.seats,
          },
          passenger: { name: row.customer.name, phone: row.customer.phone },
          payment: { amount: row.payment.amount, currency: 'INR', status: row.payment.status },
        })),
      };
    });
  }
}
