import { policyConsent } from '../domain/policy-consent.js';
import { PaymentAttemptRepository } from '../repositories/queries/payment-attempts.js';
/** @file Checkout validation, held-seat and provider-confirmation workflows using persistence repositories. */
import { safeCheckoutPayload } from '../domain/payment-record.js';
import { randomUUID } from 'node:crypto';
import { ApiError } from '../errors.js';
import { validateBooking, assertBookableDeparture } from '../domain/booking.js';
import { amounts, seatLayout } from '../../src/domain/booking.js';
const refundMessage =
  'Payment received but seats could not be confirmed. Contact support for a refund.';
export class PaymentAttemptService {
  constructor(repository) {
    this.persistence =
      repository.repositories?.paymentAttempts ||
      new PaymentAttemptRepository(repository.database || repository);
    this.repo = repository;
  }
  async owned(id, user) {
    if (typeof id !== 'string') throw new ApiError(404, 'Payment not found.');
    const row = await this.persistence.ownedPaymentsFindOne({
      id,
      user,
    });
    if (!row) throw new ApiError(404, 'Payment not found.');
    return row;
  }
  async reserve(input, user, mode) {
    const payload = safeCheckoutPayload(input, user.email),
      id = randomUUID(),
      repo = this.repo;
    return repo.transaction(async (session) => {
      await repo.emailProof.require(user.id, session);
      const boat = await repo.fleet.bookable(payload.boatId, payload.date, session),
        prepared = validateBooking(payload, user, [boat]);
      if (
        await this.persistence.reserveBookingsFindOne({
          input,
          session,
        })
      )
        throw new ApiError(409, 'This booking request was already used with different details.');
      const existing = await this.persistence.reservePaymentsFindOne({
        input,
        session,
      });
      if (existing) {
        if (existing.userId !== user.id || existing.requestHash !== prepared.hash)
          throw new ApiError(409, 'This booking request was already used with different details.');
        if (existing.orderId && existing.status === 'created' && existing.expires > Date.now())
          return {
            row: existing,
            existing: true,
          };
        throw new ApiError(409, 'This payment attempt has expired. Start a new booking.');
      }
      const acceptance = policyConsent(payload, repo.cancellations.policy, user);
      assertBookableDeparture(payload, boat);
      const trip = await repo.lockTrip(payload, session),
        booked = repo.occupied(trip, '', trip.touchedAt.getTime()),
        expires = trip.touchedAt.getTime() + 900000;
      if (trip.scheduleConflict)
        throw new ApiError(409, 'This boat has an overlapping journey. Choose another trip.');
      if (
        (mode === 'private' && booked.length) ||
        prepared.seats.some((seat) => booked.includes(seat))
      )
        throw new ApiError(
          409,
          'Some seats were just booked. Choose different seats before trying again.',
          {
            bookedSeats: booked,
          },
        );
      const seats =
        mode === 'private' ? seatLayout(prepared.boat).map((seat) => seat.id) : prepared.seats;
      for (const seat of seats)
        trip.occupied[seat] = {
          attemptId: id,
          expires,
        };
      await this.persistence.reserveInventoryUpdateOne({
        trip,
        session,
      });
      const row = {
        _id: id,
        userId: user.id,
        requestKey: input.requestKey,
        requestHash: prepared.hash,
        payload,
        cancellationPolicy: repo.cancellations.policy,
        policyAcceptance: acceptance,
        boat: {
          id: prepared.boat.id,
          name: prepared.boat.name,
          pier: prepared.boat.pier,
        },
        amount: amounts(prepared.boat, prepared.extras).total,
        currency: 'INR',
        provider: 'Razorpay',
        method: 'Razorpay',
        createdAt: trip.touchedAt.toISOString(),
        updatedAt: trip.touchedAt.toISOString(),
        status: 'creating',
        expires,
      };
      await this.persistence.reservePaymentsInsertOne({
        row,
        session,
      });
      await repo.activity?.record(
        {
          id: 'payment.attempt:' + id,
          category: 'payment',
          action: 'payment.attempt_created',
          actor: 'user:' + user.id,
          entityId: id,
          amount: row.amount,
        },
        session,
      );
      return {
        row,
        existing: false,
      };
    });
  }
  async creationUnknown(id) {
    return this.repo.transaction(async (session) => {
      const result = await this.persistence.creationUnknownPaymentsUpdateOne({ id, session });
      if (result.modifiedCount)
        await this.repo.activity?.record(
          {
            id: 'payment.uncertain:' + id,
            category: 'payment',
            action: 'payment.order_uncertain',
            actor: 'system',
            entityId: id,
          },
          session,
        );
      return result;
    });
  }
  async attachOrder(id, orderId) {
    await this.repo.transaction(async (session) => {
      const result = await this.persistence.attachOrderPaymentsUpdateOne({ id, orderId, session });
      if (result.modifiedCount)
        await this.repo.activity?.record(
          {
            id: 'payment.order:' + id,
            category: 'payment',
            action: 'payment.order_created',
            actor: 'provider:razorpay',
            entityId: id,
          },
          session,
        );
    });
    return this.get(id);
  }
  get(id) {
    return this.persistence.getPaymentsFindOne({
      id,
    });
  }
  findOrder(orderId) {
    return this.persistence.findOrderPaymentsFindOne({
      orderId,
    });
  }
  async recover(orderId, attemptId) {
    const row = await this.persistence.recoverPaymentsFindOne({
      attemptId,
    });
    if (!row) return null;
    await this.repo.transaction(async (session) => {
      const result = await this.persistence.recoverPaymentsUpdateOne({ row, orderId, session });
      if (result.modifiedCount)
        await this.repo.activity?.record(
          {
            id: 'payment.recovered:' + row._id,
            category: 'payment',
            action: 'payment.order_recovered',
            actor: 'provider:razorpay',
            entityId: row._id,
          },
          session,
        );
    });
    return this.get(row._id);
  }
  async confirm(row, paymentId, mode, provider) {
    const repo = this.repo;
    try {
      return await repo.transaction(async (session) => {
        const current = await this.persistence.confirmPaymentsFindOne({
          row,
          session,
        });
        if (current.bookingId)
          return (
            await this.persistence.confirmBookingsFindOne({
              current,
              session,
            })
          ).pass;
        if (current.refund || current.status === 'refund_required')
          throw new ApiError(409, refundMessage);
        const user = await this.persistence.confirmUsersFindOne({
          current,
          session,
        });
        if (!user) throw new ApiError(409, 'Booking owner no longer exists.');
        const prepared = validateBooking(current.payload, user, [
          await repo.fleet.bookable(current.payload.boatId, current.payload.date, session),
        ]);
        if (amounts(prepared.boat, prepared.extras).total !== current.amount)
          throw new ApiError(409, 'The fare changed before confirmation.');
        return repo.createBooking(
          current.payload,
          mode,
          user,
          {
            attemptId: current._id,
            paymentId,
            provider,
            cancellationPolicy: current.cancellationPolicy,
            policyAcceptance: current.policyAcceptance,
          },
          session,
        );
      });
    } catch (error) {
      if (error instanceof ApiError && [400, 409].includes(error.status)) {
        const confirmed = await repo.transaction(async (session) => {
          const latest = await this.persistence.confirmPaymentsFindOne2({
            row,
            session,
          });
          if (latest.bookingId)
            return (
              await this.persistence.confirmBookingsFindOne2({
                latest,
                session,
              })
            ).pass;
          if (latest.refund) return null;
          await this.persistence.confirmPaymentsUpdateOne({
            row,
            paymentId,
            session,
          });
          await repo.activity?.record(
            {
              id: 'payment.refund_required:' + row._id,
              category: 'payment',
              action: 'payment.refund_required',
              actor: 'provider:razorpay',
              entityId: row._id,
              amount: row.amount,
            },
            session,
          );
          return null;
        });
        if (confirmed) return confirmed;
        throw new ApiError(409, refundMessage);
      }
      throw error; // Unknown commits/outages must not be relabeled as seat conflicts or refunds.
    }
  }
  async recordFailure(row, remote) {
    await this.repo.transaction(async (session) => {
      const result = await this.persistence.recordFailurePaymentFailuresUpdateOne({
        remote,
        row,
        session,
      });
      if (result.upsertedCount)
        await this.repo.activity?.record(
          {
            id: 'payment.failed:' + remote.id,
            category: 'payment',
            action: 'payment.provider_failed',
            actor: 'provider:razorpay',
            entityId: row._id,
            amount: remote.amount,
          },
          session,
        );
    });
  }
  async attention() {
    return (await this.persistence.attentionPaymentsFind()).map((row) => ({
      id: row._id,
      orderId: row.orderId,
      paymentId: row.paymentId,
      status: row.status,
      amount: row.amount,
      currency: 'INR',
      name: row.payload.name,
      email: row.payload.email,
      phone: row.payload.phone,
    }));
  }
}
