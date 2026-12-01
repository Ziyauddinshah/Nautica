/** @file Policy consent rejects bypasses and records only server-authored acceptance evidence. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { policyConsent, activeRefundPolicy } from './domain/policy-consent.js';
import { safeCheckoutPayload } from './domain/payment-record.js';
const policy = activeRefundPolicy({});
test('acceptance must be explicit and match both active version and cutoff', () => {
  for (const consent of [
    undefined,
    {},
    { accepted: 'true', version: policy.version, cutoffHours: 24 },
    { accepted: true, version: 'full-refund-v1', cutoffHours: 24 },
    { accepted: true, version: policy.version, cutoffHours: 0 },
  ])
    assert.throws(() => policyConsent({ policyAcceptance: consent }, policy, { id: 'owner' }), {
      status: 400,
    });
  assert.notEqual(activeRefundPolicy({ CANCELLATION_CUTOFF_HOURS: '0' }).version, policy.version);
});
test('acceptance evidence has a server timestamp, account and policy snapshot; client evidence is ignored', () => {
  const input = {
    language: 'hi',
    policyAcceptance: {
      accepted: true,
      version: policy.version,
      cutoffHours: 24,
      userId: 'spoof',
      acceptedAt: '1900',
      policy: { refundPercent: 0 },
      private: 'SECRET',
    },
  };
  const payload = safeCheckoutPayload(input, 'owner@example.test');
  assert.deepEqual(payload.policyAcceptance, {
    accepted: true,
    version: policy.version,
    cutoffHours: 24,
  });
  const consent = policyConsent(payload, policy, { id: 'owner' }, new Date('2026-12-01T10:00:00Z'));
  assert.equal(consent.userId, 'owner');
  assert.equal(consent.acceptedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(consent.language, 'hi');
  assert.equal(consent.policy.refundPercent, 100);
  assert.ok(consent.textSnapshot[0].text.includes('24 hours'));
  assert.ok(!JSON.stringify(consent).includes('SECRET'));
});
