/** @file Privacy-preserving business events and durable request intents; no raw bodies or query values. */
import { randomUUID } from 'node:crypto';
import { ActivityRepository } from '../repositories/queries/activity.js';
import { ApiError } from '../errors.js';
const categories = [
  'account',
  'booking',
  'payment',
  'refund',
  'fleet',
  'owner',
  'security',
  'operations',
  'delivery',
  'report',
];
const words = new Set(
  'api user admin owner boats boat fleet bookings booking payments payment-records payment-failures payment-attention refunds refund register login logout session password forgot-password reset-password email request verify request-code verify-code mfa setup recovery security application owner-applications verification mobile identity status config order razorpay webhook cancellation cancel withdraw approve reject suspend delete activate deactivate review photos photo documents document-metadata submit scan listing listing-review listing-scan renewals operations instances retire acknowledge delivery retry audit history next-journey availability boarding assistance activity-events service-health assurance assurance-scan assurance-review assurance-file'.split(
    ' ',
  ),
);
const reference = (value) =>
  typeof value === 'string' &&
  /^(?:[a-f0-9-]{36}|BT-[A-F0-9]{16}|NTC-[A-F0-9]{12}|RF-[a-f0-9]{32})$/.test(value)
    ? value
    : null;
export function activityRequest(method, pathname) {
  if (
    !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) &&
    !(method === 'GET' && pathname.startsWith('/api/admin/'))
  )
    return null;
  if (!pathname.startsWith('/api/')) return null;
  const parts = pathname.split('/').filter(Boolean);
  const route =
    '/' +
    parts
      .map((part) => (words.has(part) ? part : ':id'))
      .join('/')
      .slice(0, 500);
  const category =
    method === 'GET'
      ? 'report'
      : pathname.includes('refund') || pathname.includes('cancellation')
        ? 'refund'
        : pathname.includes('payment')
          ? 'payment'
          : pathname.includes('fleet') || pathname.includes('/owner/boats')
            ? 'fleet'
            : pathname.includes('owner')
              ? 'owner'
              : pathname.includes('booking')
                ? 'booking'
                : pathname.includes('operations')
                  ? 'operations'
                  : 'security';
  return {
    category,
    action: method === 'GET' ? 'report.accessed' : 'request.' + method.toLowerCase(),
    route,
    entityId: parts.map(reference).find(Boolean) || null,
    resourceIds: parts.map(reference).filter(Boolean).slice(0, 5),
  };
}
export class Activity {
  constructor(repo) {
    this.persistence = new ActivityRepository(repo.database || repo);
  }
  async record(
    { id = randomUUID(), category, action, actor = 'system', entityId = null, amount, ...ignored },
    session,
  ) {
    if (!categories.includes(category) || !/^[a-zA-Z0-9_.-]{1,100}$/.test(action))
      throw new Error('Invalid activity event.');
    const event = {
      _id: id,
      category,
      action,
      actor: String(actor).slice(0, 160),
      entityId: typeof entityId === 'string' ? entityId.slice(0, 160) : null,
      at: new Date(),
      status: 'recorded',
    };
    if (Number.isSafeInteger(amount) && amount >= 0)
      Object.assign(event, { amount, currency: 'INR' });
    await this.persistence.record(event, session);
  }
  async begin(method, pathname) {
    const values = activityRequest(method, pathname);
    if (!values) return null;
    const id = randomUUID();
    await this.persistence.record({
      _id: id,
      ...values,
      actor: 'anonymous',
      requestId: id,
      at: new Date(),
      status: 'started',
    });
    return id;
  }
  identify(id, actor) {
    return id ? this.persistence.identify(id, String(actor).slice(0, 160)) : Promise.resolve();
  }
  finish(id, httpStatus, entityId) {
    return id
      ? this.persistence.finish(id, {
          status: httpStatus >= 400 ? 'failed' : 'succeeded',
          httpStatus,
          completedAt: new Date(),
          ...(reference(entityId) ? { entityId } : {}),
        })
      : Promise.resolve();
  }
  async list(query = {}, { excludeRequestId } = {}) {
    const category = query.category || 'all',
      outcome = query.outcome || 'all',
      offset = Number(query.offset || 0),
      q = typeof query.q === 'string' ? query.q.trim() : '';
    if (
      !['all', ...categories].includes(category) ||
      !['all', 'started', 'succeeded', 'failed', 'recorded'].includes(outcome) ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > 1000000 ||
      q.length > 100
    )
      throw new ApiError(400, 'Invalid activity filter.');
    const day = (value, end = false) => {
      if (!value) return null;
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value
      )
        throw new ApiError(400, 'Invalid activity date.');
      return new Date(Date.parse(value) - 19800000 + (end ? 86400000 : 0));
    };
    const from = day(query.from),
      to = day(query.to, true);
    if (from && to && from >= to) throw new ApiError(400, 'Invalid activity date range.');
    return this.persistence.list({ category, outcome, offset, q, from, to, excludeRequestId });
  }
}
