import { Activity } from './activity.js';
import { OwnerAccess } from './owner-access.js';
import { overlappingSlots } from '../../src/domain/schedule.js';
import { assertBookableDeparture } from '../domain/booking.js';
import { policyConsent } from '../domain/policy-consent.js';
import { AccountRepository, AccessRepository } from '../repositories/queries/accounts.js';
import { EmailOtp } from './email-otp.js';
import { EmailProof } from './email-proof.js';
import {
  derivePassword,
  customerHashOptions,
  passwordMatchesAsync,
  PasswordPolicy,
} from '../security/passwords.js';
/** @file Application workflows for accounts, sessions, booking inventory and history; persistence is delegated to query repositories. */
import { Operations } from './operations.js';
import { AdminMfa } from './admin-mfa.js';
import { DocumentReminders } from './document-reminders.js';
import { Cancellations } from './cancellations.js';
import { OwnerVerification } from './owner-verification.js';
import { BoatRegistry } from './fleet.js';
import { saveBookingPayment } from './payment-records.js';
import { historyView, journeyEnd, journeyDeparture, paymentRow } from '../domain/history.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { ApiError, digest } from '../errors.js';
import { tripInfo, validateBooking, buildBookingRecord } from '../domain/booking.js';
import { profile, passwordValid, publicUser } from '../domain/accounts.js';
import { seatLayout } from '../../src/domain/booking.js';
import { bookingView, paymentView, passView } from '../views.js';
const badReset = () =>
  new ApiError(400, 'This reset link is invalid or expired. Request a new one.');
const conflict = (booked) =>
  new ApiError(409, 'Some seats were just booked. Choose different seats before trying again.', {
    bookedSeats: booked,
  });
const tripKey = (input) => [input.boatId, input.date, input.slot].join('|');
const offsetOf = (query) => Math.max(0, Math.min(1000000, parseInt(query.offset) || 0));
export class ApplicationService {
  constructor(database, { repositories = {} } = {}) {
    this.repositories = repositories;
    this.persistence = repositories.accounts || new AccountRepository(database);
    this.access = repositories.access || new AccessRepository(database);
    this.database = database;
    this.config = database.config;
    this.kind = 'mongodb';
    this.activity = new Activity(this);
    this.emailProof = new EmailProof(this);
    this.emailOtp = new EmailOtp(this);
    this.passwordPolicy = new PasswordPolicy({
      required: Boolean(this.config?.production),
    });
    this.ops = new Operations(this);
    this.mfa = new AdminMfa(this);
    this.cancellations = new Cancellations(this);
    this.reminders = new DocumentReminders(this);
    this.verification = new OwnerVerification(this);
    this.ownerAccess = new OwnerAccess(this);
    this.fleet = new BoatRegistry(this);
  }
  async paymentStatus(key, user, now = Date.now()) {
    if (typeof key !== 'string' || !/^[a-f0-9-]{36}$/i.test(key))
      throw new ApiError(400, 'Invalid payment request.');
    const row = await this.access.ownedPayment(key, user.id);
    if (!row) return { status: 'not_found', serverNow: now };
    const booking = row.bookingId ? await this.access.ownedBooking(row.bookingId, user.id) : null;
    return {
      status: booking ? (booking.status === 'confirmed' ? 'confirmed' : 'cancelled') : row.status,
      serverNow: now,
      ...(Number.isFinite(row.expires) ? { expires: row.expires } : {}),
      ...(booking
        ? {
            booking: passView({
              ...booking.pass,
              boat: booking.boat,
              bookingStatus: booking.status,
              cancellationPending: booking.cancellation?.status === 'requested',
            }),
          }
        : {}),
    };
  }
  async verifyBoarding(input, now = Date.now()) {
    const record =
      typeof input?.bookingId === 'string'
        ? await this.access.boardingBooking(input.bookingId)
        : null;
    const end = record && journeyEnd(record);
    let valid = Boolean(
      end &&
        now >= +journeyDeparture(record) - 1800000 &&
        now <= +end &&
        record &&
        record.status === 'confirmed' &&
        record.cancellation?.status !== 'requested' &&
        record.payment.status === 'paid' &&
        record.boat.id === input.boatId &&
        record.trip.date === input.date &&
        record.trip.slot === input.slot,
    );
    if (valid)
      try {
        await this.fleet.bookable(record.boat.id, record.trip.date);
      } catch {
        valid = false;
      }
    return {
      valid,
      bookingStatus: record?.status || 'not_found',
      seats: valid ? record.trip.seats : [],
    };
  }
  /** Retry database work only. Never put provider calls or message sends in this callback. */
  async transaction(work) {
    return this.database.transaction(work);
  }
  async health() {
    const row = await this.persistence.healthMetadataFindOne();
    if (!row) throw new ApiError(503, 'Service is temporarily unavailable.');
  }
  async consumeLimits(category, ip, identifier = '') {
    const keys = [
      {
        id: category + ':ip:' + digest(ip || ''),
        limit:
          category === 'activity-audit'
            ? 2000
            : category === 'email-verification'
              ? 3
              : category === 'payment-status'
                ? 60
                : ['owner-otp-send', 'owner-identity'].includes(category)
                  ? 10
                  : category === 'forgot'
                    ? 5
                    : category === 'register'
                      ? 10
                      : category === 'admin-login'
                        ? 5
                        : 15,
      },
    ];
    if (identifier)
      keys.push({
        id: category + ':account:' + digest(identifier),
        limit:
          category === 'activity-audit'
            ? 2000
            : category === 'email-verification'
              ? 3
              : category === 'payment-status'
                ? 60
                : ['owner-otp-send', 'owner-identity'].includes(category)
                  ? 3
                  : category === 'forgot'
                    ? 3
                    : category === 'register'
                      ? 10
                      : 15,
      });
    for (const { id, limit } of keys) {
      const row = await this.persistence.consumeLimitsLimitsFindOneAndUpdate({
        id,
        limit,
      });
      if (row.count > limit)
        throw new ApiError(429, 'Too many attempts. Try again after 15 minutes.');
    }
  }
  async newSession(user, session, role = 'user') {
    if (role === 'admin' && (!user.factorVerified || !user.mfa?.secret))
      throw new ApiError(401, 'Two-factor authentication is required.');
    const token = randomBytes(32).toString('hex');
    await this.persistence.newSessionSessionsInsertOne({
      token,
      role,
      user,
      session,
    });
    await this.activity.record(
      {
        category: 'account',
        action: 'session.created',
        actor: role + ':' + user.id,
        entityId: user.id,
      },
      session,
    );
    return role === 'user'
      ? {
          token,
          user: publicUser(user),
        }
      : {
          token,
          username: user.id,
        };
  }
  async registerUser(input) {
    const fields = profile(input);
    if (!passwordValid(input.password))
      throw new ApiError(400, 'Choose a password between 12 and 256 characters.');
    await this.passwordPolicy.check(input.password);
    const salt = randomBytes(16).toString('hex'),
      hash = (await derivePassword(input.password, salt, customerHashOptions)).toString('hex');
    const user = {
      _id: randomUUID(),
      ...fields,
      salt,
      hash,
      authVersion: 0,
      created_at: new Date().toISOString(),
    };
    user.id = user._id;
    try {
      return await this.transaction(async (session) => {
        await this.persistence.registerUserUsersInsertOne({
          user,
          session,
        });
        await this.activity.record(
          {
            category: 'account',
            action: 'user.registered',
            actor: 'user:' + user.id,
            entityId: user.id,
          },
          session,
        );
        return this.newSession(user, session);
      });
    } catch (error) {
      if (error.code === 11000)
        throw new ApiError(
          409,
          'Unable to create an account with those details. Try signing in instead.',
        );
      throw error;
    }
  }
  async loginUser(input) {
    if (
      !input ||
      typeof input.email !== 'string' ||
      typeof input.password !== 'string' ||
      input.email.length > 150 ||
      input.password.length > 256
    )
      throw new ApiError(400, 'Enter a valid email and password.');
    const checked = await this.persistence.loginUserUsersFindOne({
      input,
    });
    if (!(await passwordMatchesAsync(checked, input.password)))
      throw new ApiError(401, 'Invalid email or password.');
    return this.transaction(async (session) => {
      const current = await this.persistence.loginUserUsersFindOneAndUpdate({
        checked,
        session,
      });
      if (!current) throw new ApiError(401, 'Invalid email or password.');
      return this.newSession(current, session);
    });
  }
  async authenticate(token, role) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))
      throw new ApiError(
        401,
        role === 'user'
          ? 'Sign in to access your account and book seats.'
          : 'Sign in as an administrator.',
      );
    const options = {
      readConcern: {
        level: 'linearizable',
      },
      maxTimeMS: 5000,
    };
    const session = await this.persistence.authenticateSessionsFindOne({
      token,
      role,
      options,
    });
    const user =
      session &&
      (await this.persistence.authenticateRecordsFindOne({
        role,
        session,
        options,
      }));
    if (!user || (user.authVersion || 0) !== session.version)
      throw new ApiError(401, 'Your session has expired. Please sign in again.');
    if (role === 'admin') {
      this.mfa.ready();
      if (!session.mfa || !user.mfa?.secret || session.mfaVersion !== user.mfaVersion)
        throw new ApiError(401, 'Two-factor authentication is required.');
      this.mfa.box.open(user.mfa.secret, user.id);
    }
    return role === 'user' ? publicUser(user) : user.id;
  }
  authenticateUser(token) {
    return this.authenticate(token, 'user');
  }
  authenticateAdmin(token) {
    return this.authenticate(token, 'admin');
  }
  logoutUser(token) {
    return this.persistence.logoutUserSessionsDeleteOne({
      token,
    });
  }
  logoutAdmin(token) {
    return this.persistence.logoutAdminSessionsDeleteOne({
      token,
    });
  }
  async setAdmin(username, password) {
    if (!/^[a-zA-Z0-9_.@-]{3,80}$/.test(username) || !passwordValid(password))
      throw new Error('Use a valid username and a 12–256 character password.');
    await this.passwordPolicy.check(password);
    const salt = randomBytes(16).toString('hex'),
      hash = (await derivePassword(password, salt)).toString('hex');
    await this.transaction(async (session) => {
      await this.persistence.setAdminAdminsUpdateOne({
        username,
        salt,
        hash,
        session,
      });
      await this.persistence.setAdminSessionsDeleteMany({
        username,
        session,
      });
    });
  }
  async loginAdmin(username, password) {
    return this.mfa.begin(username, password);
  }
  async changeUserPassword(id, input) {
    if (
      !input ||
      typeof input.currentPassword !== 'string' ||
      input.currentPassword.length > 256 ||
      !passwordValid(input.newPassword)
    )
      throw new ApiError(
        400,
        'Enter your current password and a new password of 12–256 characters.',
      );
    const checked = await this.persistence.changeUserPasswordUsersFindOne({
      id,
    });
    if (!(await passwordMatchesAsync(checked, input.currentPassword)))
      throw new ApiError(401, 'Current password is incorrect.');
    await this.passwordPolicy.check(input.newPassword);
    if (input.currentPassword === input.newPassword)
      throw new ApiError(400, 'Choose a different new password.');
    await this.transaction(async (session) => {
      const user = await this.persistence.changeUserPasswordUsersFindOne2({
        id,
        session,
      });
      if (!user || user.hash !== checked.hash)
        throw new ApiError(401, 'Current password is incorrect.');
      await this.updatePassword(id, input.newPassword, session);
    });
  }
  async updatePassword(id, password, session) {
    const salt = randomBytes(16).toString('hex'),
      hash = (await derivePassword(password, salt, customerHashOptions)).toString('hex');
    await this.persistence.updatePasswordUsersUpdateOne({
      id,
      salt,
      hash,
      session,
    });
    await this.persistence.updatePasswordSessionsDeleteMany({
      id,
      session,
    });
    await this.persistence.updatePasswordResetsDeleteMany({
      id,
      session,
    });
    await this.persistence.updatePasswordEmailVerificationsDeleteMany({
      id,
      session,
    });
    await this.persistence.updatePasswordEmailCodesDeleteMany({
      id,
      session,
    });
  }
  async requestPasswordReset(input, { enabled = false, siteOrigin = '' } = {}) {
    const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
    if (email.length > 150 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))
      throw new ApiError(400, 'Enter a valid email address.');
    if (!enabled || !siteOrigin) return null;
    const user = await this.persistence.requestPasswordResetUsersFindOne({
      email,
    });
    if (!user) return null;
    const token = randomBytes(32).toString('hex'),
      expires = Date.now() + 900000;
    await this.persistence.requestPasswordResetResetsInsertOne({
      token,
      user,
      expires,
    });
    const url = new URL('/reset-password', siteOrigin);
    url.hash = 'token=' + token;
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      token,
      link: url.href,
      expires,
    };
  }
  async resetUserPassword(input) {
    if (!input || typeof input.token !== 'string' || !/^[a-f0-9]{64}$/.test(input.token))
      throw badReset();
    if (!passwordValid(input.newPassword))
      throw new ApiError(400, 'Choose a password between 12 and 256 characters.');
    const existing = await this.persistence.resetUserPasswordResetsFindOne({
      input,
    });
    const owner =
      existing &&
      (await this.persistence.resetUserPasswordUsersFindOne({
        existing,
      }));
    if (!owner || (owner.authVersion || 0) !== existing.version) throw badReset();
    await this.passwordPolicy.check(input.newPassword);
    await this.transaction(async (session) => {
      const reset = await this.persistence.resetUserPasswordResetsFindOne2({
        input,
        session,
      });
      const user =
        reset &&
        (await this.persistence.resetUserPasswordUsersFindOne2({
          reset,
          session,
        }));
      if (!user || (user.authVersion || 0) !== reset.version) throw badReset();
      await this.updatePassword(user.id, input.newPassword, session);
    });
  }
  occupied(trip, exclude = '', now = Date.now()) {
    return Object.entries(trip?.occupied || {})
      .filter(
        ([, value]) => value.bookingId || (value.expires > now && value.attemptId !== exclude),
      )
      .map(([id]) => id)
      .sort();
  }
  async lockTrip(input, session) {
    await this.persistence.lockBoatDay({ input, session });
    const trip = await this.persistence.lockTripInventoryFindOneAndUpdate({
      input,
      session,
      tripId: tripKey(input),
    });
    trip.scheduleConflict = await this.scheduleConflict(input, session);
    return trip;
  }
  async scheduleConflict(input, session) {
    const rows = await this.persistence.overlappingInventory({
      input,
      slots: overlappingSlots(input.slot),
      session,
    });
    return rows.some((row) => this.occupied(row).length > 0);
  }
  async availability(input) {
    const boat = tripInfo(input, [await this.fleet.bookable(input.boatId, input.date)]);
    const trip = await this.persistence.availabilityInventoryFindOne({
      input,
      tripId: tripKey(input),
    });
    const scheduleConflict = await this.scheduleConflict(input);
    const occupied = this.occupied(trip);
    const bookedSeats = scheduleConflict ? seatLayout(boat).map((seat) => seat.id) : occupied;
    const departure = journeyDeparture({ boat, trip: input });
    return {
      boatId: boat.id,
      date: input.date,
      slot: input.slot,
      bookedSeats,
      heldSeats: occupied.filter((seat) => !trip.occupied[seat].bookingId),
      confirmedSeats: occupied.filter((seat) => Boolean(trip.occupied[seat].bookingId)),
      remaining: boat.capacity - bookedSeats.length,
      scheduleConflict,
      departureAt: departure?.toISOString() || null,
      hasDeparted: !departure || +departure <= Date.now(),
    };
  }
  async createBooking(input, mode = 'seats', user, receipt = null, session = null) {
    if (!receipt?.attemptId) await this.emailProof.require(user.id, session);
    if (!session)
      return this.transaction((tx) => this.createBooking(input, mode, user, receipt, tx));
    const existing = await this.persistence.createBookingBookingsFindOne({
      input,
      session,
    });
    const boat = existing?.boat || (await this.fleet.bookable(input.boatId, input.date, session));
    const prepared = validateBooking(input, user, [boat]);
    if (existing) {
      if (existing.userId !== user?.id || existing.requestHash !== prepared.hash)
        throw new ApiError(409, 'This booking request was already used with different details.');
      return existing.pass;
    }
    if (!receipt?.attemptId) policyConsent(input, this.cancellations.policy, user);
    assertBookableDeparture(input, boat, Boolean(receipt?.attemptId));
    const trip = await this.lockTrip(input, session),
      booked = this.occupied(trip, receipt?.attemptId, trip.touchedAt.getTime());
    if (trip.scheduleConflict)
      throw new ApiError(409, 'This boat has an overlapping journey. Choose another trip.');
    if ((mode === 'private' && booked.length) || prepared.seats.some((id) => booked.includes(id)))
      throw conflict(booked);
    const record = buildBookingRecord(input, mode, user, receipt, [boat]);
    record.cancellationPolicy = receipt?.cancellationPolicy || this.cancellations.policy;
    record.pass.bookingStatus = record.status;
    const reserved =
      mode === 'private' ? seatLayout(prepared.boat).map((seat) => seat.id) : prepared.seats;
    for (const seat of reserved)
      trip.occupied[seat] = {
        bookingId: record.id,
      };
    await this.persistence.createBookingInventoryUpdateOne({
      trip,
      session,
    });
    const storedBooking = {
      _id: record.id,
      ...record,
      userId: user?.id || null,
      requestKey: input.requestKey,
      requestHash: prepared.hash,
    };
    await this.persistence.createBookingBookingsInsertOne({
      storedBooking,
      session,
    });
    for (const audience of ['customer', 'admin'])
      await this.persistence.createBookingOutboxInsertOne({
        record,
        audience,
        session,
      });
    if (this.smsEnabled)
      for (const audience of this.smsAdminEnabled ? ['customer', 'admin'] : ['customer'])
        await this.persistence.createBookingSmsOutboxInsertOne({
          record,
          audience,
          session,
        });
    if (receipt)
      await this.persistence.createBookingPaymentsUpdateOne({
        receipt,
        record,
        session,
      });
    await saveBookingPayment(this, storedBooking, session, {
      attemptId: receipt?.attemptId,
      providerVerified: Boolean(receipt),
    });
    await this.activity.record(
      {
        id: 'booking.created:' + record.id,
        category: 'booking',
        action: 'booking.created',
        actor: 'user:' + user.id,
        entityId: record.id,
      },
      session,
    );
    await this.activity.record(
      {
        id: 'payment.confirmed:' + record.id,
        category: 'payment',
        action: receipt ? 'payment.confirmed' : 'payment.demo_recorded',
        actor: receipt ? 'provider:razorpay' : 'user:' + user.id,
        entityId: receipt?.attemptId || record.id,
        amount: storedBooking.payment.amount,
      },
      session,
    );
    return record.pass;
  }
  async withPaymentRecords(records, session) {
    if (!records.length) return records;
    const receipts = await this.persistence.withPaymentRecordsPaymentsFind({
      records,
      session,
    });
    const byBooking = new Map(receipts.map((receipt) => [receipt.bookingId, receipt]));
    return records.map((record) => {
      const receipt = byBooking.get(record.id);
      return receipt && receipt.userId === (record.userId || null)
        ? {
            ...record,
            payment: {
              ...record.payment,
              ...paymentView({
                ...receipt.summary,
                ...receipt,
              }),
            },
          }
        : record;
    });
  }
  async smsNotifications(ids, session) {
    const jobs = await this.persistence.smsNotificationsSmsOutboxFind({
      ids,
      session,
    });
    return jobs.map((job) => ({
      ...job,
      channel: 'sms',
      retryable: job.status === 'failed' && !job.batchId,
    }));
  }
  async notificationsFor(id, session) {
    const email = await this.persistence.notificationsForOutboxFind({
      id,
      session,
    });
    return [...email, ...(await this.smsNotifications([id], session))];
  }
  async hasBooking(id) {
    return Boolean(
      await this.persistence.hasBookingBookingsFindOne({
        id,
      }),
    );
  }
  async userBooking(userId, id) {
    return this.transaction(async (session) => {
      const record = await this.persistence.userBookingBookingsFindOne({
        id,
        userId,
        session,
      });
      if (!record) throw new ApiError(404, 'Booking not found.');
      const [enriched] = await this.withPaymentRecords([record], session);
      return bookingView(enriched, {
        notifications: await this.notificationsFor(id, session),
      });
    });
  }
  async bookingHistory(userId, query, session) {
    const view = historyView(query),
      offset = offsetOf(query),
      now = new Date();
    const [result] = await this.persistence.bookingHistoryBookingsAggregate({
      userId,
      offset,
      session,
      now,
      view,
    });
    const counts = {
      all: result.counts[0]?.all || 0,
      upcoming: result.counts[0]?.upcoming || 0,
    };
    counts.past = counts.all - counts.upcoming;
    return {
      now,
      records: result.records,
      counts,
      total: view === 'all' ? counts.all : counts[view],
      offset,
    };
  }
  async nextJourney(userId) {
    return this.transaction(async (session) => {
      const history = await this.bookingHistory(
          userId,
          {
            view: 'upcoming',
          },
          session,
        ),
        record = history.records[0];
      if (!record) return null;
      const view = bookingView((await this.withPaymentRecords([record], session))[0]);
      return {
        ...view,
        journeyState: +journeyDeparture(record) <= +history.now ? 'in_progress' : 'upcoming',
        departureAt: journeyDeparture(record).toISOString(),
        endsAt: record.__ends.toISOString(),
      };
    });
  }
  async userBookings(userId, query = {}) {
    return this.transaction(async (session) => {
      const history = await this.bookingHistory(userId, query, session),
        bookings = [];
      const jobs = history.records.length
        ? await this.persistence.userBookingsOutboxFind({
            history,
            session,
          })
        : [];
      const sms = await this.smsNotifications(
        history.records.map((record) => record.id),
        session,
      );
      for (const record of await this.withPaymentRecords(history.records, session)) {
        const view = bookingView(record, {
          notifications: [
            ...jobs.filter((job) => job.bookingId === record.id),
            ...sms.filter((job) => job.bookingId === record.id),
          ],
        });
        view.journeyState =
          record.status !== 'confirmed' || !record.__ends || record.__ends <= history.now
            ? 'previous'
            : +journeyDeparture(record) <= history.now.getTime()
              ? 'in_progress'
              : 'upcoming';
        bookings.push(view);
      }
      const attemptCount = await this.persistence.userBookingsPaymentsCountDocuments({
        userId,
        session,
      });
      const attempts = await this.persistence.userBookingsPaymentsFind({
        userId,
        history,
        session,
      });
      const payments = attempts.map((row) => ({
        id: row._id,
        amount: row.amount,
        currency: 'INR',
        status: [
          'refund_required',
          'refund_pending',
          'refunded',
          'refund_failed',
          'refund_attention',
        ].includes(row.status)
          ? row.status
          : 'pending',
        reference: row.paymentId,
        ...(row.refund
          ? {
              refund: row.refund,
            }
          : {}),
      }));
      return {
        bookings,
        payments,
        counts: history.counts,
        paymentTotal: history.counts.all + attemptCount,
        total: history.total,
        upcoming: history.counts.upcoming,
        offset: history.offset,
        limit: 50,
      };
    });
  }
  async userPayments(userId, query = {}) {
    const offset = offsetOf(query),
      now = new Date();
    // Snapshot reads outside a transaction allow unionWith while keeping one read timestamp.
    const [result] = await this.persistence.userPaymentsBookingsAggregate({
      now,
      userId,
      offset,
    });
    const counts = {
      all: result.counts[0]?.all || 0,
      upcoming: result.counts[0]?.upcoming || 0,
    };
    counts.past = counts.all - counts.upcoming;
    return {
      payments: result.rows.map((row) => paymentRow(row.record, row.source)),
      counts,
      total: result.count[0]?.total || 0,
      paymentTotal: result.count[0]?.total || 0,
      offset,
      limit: 50,
    };
  }
  async adminActivity() {
    return this.transaction((session) => this.persistence.adminActivity({ session }));
  }
  async adminPaymentFailures(query = {}) {
    const offset = offsetOf(query);
    return this.transaction(async (session) => {
      const { rows, total } = await this.persistence.adminPaymentFailures({ session, offset });
      return {
        total,
        offset,
        limit: 50,
        payments: rows.map((row) => ({
          id: row._id,
          reference: row._id,
          bookingId: null,
          amount: row.amount,
          currency: 'INR',
          status: 'failed',
          method: 'Razorpay',
          createdAt: row.at || null,
          boat: null,
        })),
      };
    });
  }
  async adminPaymentRecords(query = {}) {
    const scope = query.status || 'all';
    if (!['all', 'received', 'pending', 'failed', 'uncertain', 'refunds', 'demo'].includes(scope))
      throw new ApiError(400, 'Invalid payment status filter.');
    return this.adminReceivedPayments(query, scope);
  }
  async adminReceivedPayments(query = {}, scope = 'received') {
    const offset = offsetOf(query);
    return this.transaction(async (session) => {
      const { rows, total } = await this.persistence.adminReceivedPayments({
        session,
        offset,
        scope,
      });
      return {
        total,
        offset,
        limit: 50,
        payments: rows.map((row) => ({
          id: row._id,
          bookingId: row.bookingId || null,
          amount: row.amount,
          currency: 'INR',
          status: row.status,
          checkoutExpired:
            ['creating', 'created'].includes(row.status) &&
            Number.isFinite(row.expires) &&
            row.expires <= Date.now(),
          method: row.method || row.provider || 'Status unavailable',
          reference: row.reference || row.paymentId || null,
          createdAt: row.paidAt || row.createdAt || null,
          boat: row.boat ? { name: row.boat.name, pier: row.boat.pier } : null,
        })),
      };
    });
  }
  async adminBookings(query = {}) {
    return this.transaction(async (session) => {
      const records = await this.persistence.adminBookingsBookingsFind({
        session,
        query,
        offset: offsetOf(query),
      });
      return {
        bookings: await this.withPaymentRecords(records, session),
        total: await this.persistence.adminBookingsBookingsCountDocuments({
          session,
          query,
        }),
        offset: offsetOf(query),
        limit: 50,
      };
    });
  }
}
