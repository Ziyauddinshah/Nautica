/** @file Activity policy excludes secrets and preserves explicit HTTP/domain semantics. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activityRequest, Activity } from './services/activity.js';
import { deliveryActivity } from './services/delivery-activity.js';
test('request records redact unrecognized path values and omit public reads', () => {
  assert.equal(activityRequest('GET', '/api/boats'), null);
  const value = activityRequest('POST', '/api/user/reset-password/PRIVATE_SECRET');
  assert.equal(value.route, '/api/user/reset-password/:id');
  assert.ok(!JSON.stringify(value).includes('PRIVATE_SECRET'));
  assert.equal(activityRequest('GET', '/api/admin/payments').category, 'report');
});
test('business event allowlist excludes raw credentials and contents and validates filters', async () => {
  const activity = new Activity({ collection() {} });
  const saved = [];
  activity.persistence = {
    record: async (event) => saved.push(event),
    list: async (values) => values,
  };
  await activity.record({
    id: 'event',
    category: 'payment',
    action: 'payment.confirmed',
    actor: 'provider:razorpay',
    entityId: 'payment-id',
    amount: 10000,
    password: 'PRIVATE_PASSWORD',
    data: 'PRIVATE_DOCUMENT',
  });
  assert.equal(saved[0].amount, 10000);
  assert.ok(!JSON.stringify(saved).includes('PRIVATE_'));
  await assert.rejects(activity.list({ category: 'invalid' }), { status: 400 });
  await assert.rejects(activity.list({ from: '2026-02-30' }), { status: 400 });
  const day = await activity.list({ from: '2026-12-03', to: '2026-12-03' });
  assert.equal(day.from.toISOString(), '2026-12-02T18:30:00.000Z');
  assert.equal(day.to.toISOString(), '2026-12-03T18:30:00.000Z');
});
test('notification events exclude recipient details and ignore obsolete fenced results', async () => {
  const events = [],
    audit = deliveryActivity({ record: async (event) => events.push(event) }, 'sms');
  const job = {
    _id: 'private@example.test',
    attempts: 1,
    bookingId: 'NTC-123456789012',
    recipient: '+919999999999',
    text: 'PRIVATE_OTP',
    leaseToken: 'PRIVATE_LEASE',
  };
  await audit(job, 'accepted', { modifiedCount: 0 });
  assert.equal(events.length, 0);
  await audit(job, 'delivered', { modifiedCount: 1 });
  assert.equal(events[0].action, 'sms.delivered');
  assert.ok(!JSON.stringify(events).includes('private@example.test'));
  assert.ok(!JSON.stringify(events).includes('PRIVATE_'));
});
