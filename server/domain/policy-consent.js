/** @file Strict policy consent validation and server-authored acceptance evidence. */
import { ApiError } from '../errors.js';
import { refundPolicy, refundPolicySections } from '../../src/domain/refund-policy.js';
export function policyConsent(input, policy, user, now = new Date()) {
  const consent = input?.policyAcceptance;
  if (
    consent?.accepted !== true ||
    consent.version !== policy.version ||
    consent.cutoffHours !== policy.cutoffHours
  )
    throw new ApiError(400, 'Read and accept the current refund policy before booking.');
  return {
    accepted: true,
    version: policy.version,
    cutoffHours: policy.cutoffHours,
    acceptedAt: now.toISOString(),
    userId: user?.id || null,
    language: input.language === 'hi' ? 'hi' : 'en',
    policy: { ...policy },
    textSnapshot: refundPolicySections.map(([title, text]) => ({
      title,
      text: text.replaceAll('{{hours}}', String(policy.cutoffHours)),
    })),
  };
}
export function activeRefundPolicy(env = process.env) {
  return refundPolicy(Number(String(env.CANCELLATION_CUTOFF_HOURS ?? '').trim() || 24));
}
