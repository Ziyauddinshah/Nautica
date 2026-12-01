/** @file Delivery eligibility, notice freshness and verified-recipient policy, independent of HTTP. */
import { DeliveryRecordRepository } from '../repositories/delivery-records.js';
import { emailVerified } from '../domain/accounts.js';
export class DeliveryRecordsService {
  constructor(application, repository = new DeliveryRecordRepository(application.database)) {
    this.application = application;
    this.repository = repository;
  }
  async record(job, channel) {
    let record;
    if (job.notice?.event === 'boat_approved') {
      const boat = await this.repository.boat(job.boatId);
      const approval = job.notice.approval;
      if (
        !approval ||
        !boat ||
        boat.status !== 'approved' ||
        boat.ownerId !== approval.ownerId ||
        boat.review?.at !== approval.approvedAt ||
        (job.audience === 'owner' && job.recipientUserId !== boat.ownerId)
      )
        return { notice: job.notice, suppress: true };
      record = { notice: job.notice, userId: boat.ownerId };
    } else if (job.notice?.event === 'boat_assistance_requested') {
      const boat = await this.repository.boat(job.boatId),
        assistance = job.notice.assistance;
      if (
        !boat ||
        !assistance ||
        boat.ownerId !== assistance.ownerId ||
        boat.assistance?.status !== 'requested' ||
        boat.assistance.requestedAt !== assistance.requestedAt ||
        (job.audience === 'owner' && job.recipientUserId !== boat.ownerId)
      )
        return { notice: job.notice, suppress: true };
      record = { notice: job.notice, userId: boat.ownerId };
    } else {
      record =
        job.kind === 'notice'
          ? await this.application.reminders.message(job, channel)
          : await this.repository.booking(job.bookingId);
    }
    if (
      channel !== 'email' ||
      !record ||
      record.suppress ||
      (job.kind !== 'notice' && record.status === 'cancelled') ||
      job.audience === 'admin'
    )
      return record;
    const recipient = record.recipientOverride || job.recipient;
    let expected = record.userId || job.recipientUserId;
    if (!expected && job.bookingId)
      expected = (await this.repository.booking(job.bookingId))?.userId;
    if (!expected && job.boatId) expected = (await this.repository.boat(job.boatId))?.ownerId;
    const user =
      typeof recipient === 'string' && expected
        ? await this.repository.recipient(expected, recipient.toLowerCase())
        : null;
    return emailVerified(user) ? record : { holdForVerification: true };
  }
}
