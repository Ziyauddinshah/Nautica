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
    const application = user.ownerApplication;
    if (['pending', 'approved', 'rejected', 'suspended', 'deleted'].includes(application?.status))
      return {
        status: application.status,
        canRegister: application.status === 'approved',
        canViewBookings: application.status === 'approved',
        canVerify: ['pending', 'approved', 'suspended'].includes(application.status),
        identityRequired: application.responsibilitiesVersion === 'owner-v2',
        revision: application.revision || 0,
        application: {
          businessName: application.businessName,
          operatingCity: application.operatingCity,
          experienceYears: application.experienceYears,
          decisionReason: application.decisionReason || '',
          appliedAt: application.appliedAt,
        },
      };
    const approved = Boolean(await this.persistence.boat(id, true, session));
    const applied =
      Boolean(application?.appliedAt) || Boolean(await this.persistence.boat(id, false, session));
    return {
      status: approved ? 'approved' : applied ? 'applicant' : 'none',
      canRegister: applied || approved,
      canViewBookings: approved,
      canVerify: applied || approved,
      legacy: applied || approved,
      revision: 0,
    };
  }
  async requireApplicant(id, session) {
    const access = await this.status(id, session);
    if (!access.canVerify)
      throw new ApiError(403, 'An active owner application is required for verification.');
    return access;
  }
  async requireRegistration(id, session) {
    const access = await this.status(id, session);
    if (!access.canRegister)
      throw new ApiError(403, 'Admin owner approval is required before managing boats.');
    return access;
  }
  async requireOperating(id, session) {
    if (session) await this.persistence.fence(id, session);
    const access = await this.status(id, session);
    if (!access.canRegister)
      throw new ApiError(409, 'This owner is not approved to accept new bookings.');
    if (access.identityRequired) {
      const user = await this.persistence.user(id, session),
        evidence = await this.persistence.identity(id, session);
      const normalize = (value) =>
        String(value || '')
          .normalize('NFKC')
          .trim()
          .replace(/\s+/g, ' ')
          .toLowerCase();
      if (
        !evidence?.identity?.expiresAt ||
        +new Date(evidence.identity.expiresAt) <= Date.now() ||
        normalize(evidence.identity.name) !== normalize(user.name)
      )
        throw new ApiError(
          409,
          'Current identity verification is required to accept new bookings.',
        );
    }
  }
  async apply(id, input) {
    if (input?.acceptResponsibilities !== true)
      throw new ApiError(400, 'Accept the boat-owner responsibilities to apply.');
    if (Object.keys(input).some((key) => /aadhaar|aadhar|uidai/i.test(key)))
      throw new ApiError(
        400,
        'Use hosted identity verification; do not submit Aadhaar numbers here.',
      );
    const businessName = typeof input.businessName === 'string' ? input.businessName.trim() : '';
    const operatingCity = typeof input.operatingCity === 'string' ? input.operatingCity.trim() : '';
    if (
      businessName.length < 2 ||
      businessName.length > 120 ||
      operatingCity.length < 2 ||
      operatingCity.length > 80 ||
      /[<>\x00-\x1f]/.test(businessName + operatingCity) ||
      [businessName, operatingCity].some((value) => value.replace(/\D/g, '').length === 12) ||
      !Number.isInteger(input.experienceYears) ||
      input.experienceYears < 0 ||
      input.experienceYears > 70
    )
      throw new ApiError(
        400,
        'Enter a business name, operating city and valid years of experience.',
      );
    return this.repo.transaction(async (session) => {
      const current = await this.status(id, session);
      if (['suspended', 'deleted'].includes(current.status))
        throw new ApiError(403, 'Owner access is suspended or archived. Contact an admin.');
      if (['pending', 'approved'].includes(current.status)) return current;
      const application = {
        status: 'pending',
        revision: current.revision + 1,
        businessName,
        operatingCity,
        experienceYears: input.experienceYears,
        appliedAt: new Date().toISOString(),
        responsibilitiesVersion: 'owner-v2',
      };
      await this.persistence.apply(id, application, session);
      await this.repo.activity?.record(
        {
          category: 'owner',
          action: 'owner.application_submitted',
          actor: 'user:' + id,
          entityId: id,
        },
        session,
      );
      return this.status(id, session);
    });
  }
  async list(query = {}) {
    const status = query.status || 'pending',
      offset = Number(query.offset || 0);
    if (
      !['pending', 'approved', 'rejected', 'suspended', 'deleted', 'applicant', 'all'].includes(
        status,
      ) ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > 100000
    )
      throw new ApiError(400, 'Invalid application filter or page.');
    const { rows, total } = await this.persistence.applications(status, offset);
    const applications = [];
    for (const row of rows) {
      const access = await this.status(row._id),
        proof = await this.repo.verification.status(row._id);
      applications.push({
        id: row._id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        ...access,
        verification: {
          email: proof.emailVerified,
          mobile: proof.mobileVerified,
          identity: proof.identityVerified,
        },
      });
    }
    return { applications, total, offset, limit: 50 };
  }
  async review(id, admin, input) {
    const action = { activate: 'approve', deactivate: 'suspend' }[input?.action] || input?.action;
    if (
      !['approve', 'reject', 'suspend', 'delete'].includes(action) ||
      !Number.isInteger(input.revision) ||
      typeof input.reason !== 'string' ||
      input.reason.trim().length < 10 ||
      input.reason.length > 1000
    )
      throw new ApiError(400, 'Choose an owner review action and enter a reason.');
    return this.repo.transaction(async (session) => {
      const current = await this.status(id, session),
        user = await this.persistence.user(id, session);
      if (current.revision !== input.revision)
        throw new ApiError(409, 'Owner application changed. Reload before reviewing.');
      if (
        (action === 'reject' && !['pending', 'applicant'].includes(current.status)) ||
        (action === 'suspend' &&
          !['approved', 'applicant', 'pending', 'rejected'].includes(current.status)) ||
        (action === 'approve' &&
          !['pending', 'rejected', 'suspended', 'applicant'].includes(current.status))
      )
        throw new ApiError(409, 'This owner review action is not available.');
      if (action === 'delete') {
        if (['none', 'deleted'].includes(current.status))
          throw new ApiError(409, 'No active owner profile to archive.');
        if (input.confirmId !== id)
          throw new ApiError(400, 'Type the owner ID to confirm archival.');
        const boats = await this.persistence.ownedBoats(id, session);
        await this.requireArchiveableBoats(boats, session);
        await this.persistence.archiveBoats(id, admin, input.reason.trim(), session);
        await this.persistence.auditArchivedBoats(boats, admin, input.reason.trim(), session);
      }
      if (action === 'approve') {
        if (input.verified !== true)
          throw new ApiError(400, 'Confirm that you reviewed the owner application.');
        await this.repo.verification.require(id, session);
        const evidence = await this.persistence.identity(id, session);
        const normalized = (value) =>
          String(value || '')
            .normalize('NFKC')
            .trim()
            .replace(/\s+/g, ' ')
            .toLowerCase();
        if (
          !evidence?.identity?.expiresAt ||
          +new Date(evidence.identity.expiresAt) <= Date.now() ||
          normalized(evidence.identity.name) !== normalized(user.name)
        )
          throw new ApiError(409, 'Verified identity is required before owner approval.');
      }
      const status = {
        approve: 'approved',
        reject: 'rejected',
        suspend: 'suspended',
        delete: 'deleted',
      }[action];
      const next = {
        ...(user.ownerApplication || {}),
        appliedAt: user.ownerApplication?.appliedAt || new Date().toISOString(),
        status,
        revision: current.revision + 1,
        decisionReason: input.reason.trim(),
        decidedAt: new Date().toISOString(),
        decidedBy: admin,
      };
      await this.persistence.apply(id, next, session);
      await this.persistence.audit(
        {
          _id: id + ':' + next.revision,
          userId: id,
          action:
            input.action === 'activate' || input.action === 'deactivate' ? input.action : action,
          actor: admin,
          at: next.decidedAt,
          reason: next.decisionReason,
          verified: action === 'approve',
        },
        session,
      );
      return this.status(id, session);
    });
  }
  async requireArchiveableBoats(boats, session) {
    if (
      await this.persistence.activeObligations(
        boats.map((boat) => boat._id),
        session,
      )
    )
      throw new ApiError(
        409,
        'Resolve upcoming journeys, active checkouts and pending cancellations or refunds before archival.',
      );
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
