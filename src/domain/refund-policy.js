/** @file Public refund rules shared by checkout, policy pages and the server. Bump the version when wording or rules change. */
export function refundPolicy(cutoffHours = 24) {
  if (![0, 24].includes(cutoffHours)) throw new Error('Unsupported cancellation cutoff.');
  return {
    version: cutoffHours === 24 ? 'full-refund-v2' : 'full-refund-departure-v2',
    cutoffHours,
    refundPercent: 100,
    approvalRequired: true,
    effectiveDate: '2026-12-01',
  };
}
export const refundPolicySections = [
  [
    'Cancellation deadline',
    'Request cancellation from My account at least {{hours}} hours before the scheduled departure to be eligible for a full refund of the booking amount paid. The deadline uses the boarding pier’s local time and is shown with your booking. Requests after this deadline are not eligible under this voluntary cancellation policy.',
  ],
  [
    'Request and review',
    'Open My account, select your booking and submit a cancellation reason. Submitting a request pauses boarding; it does not cancel the booking or guarantee a refund. An admin reviews the request. You can track the decision and refund status in your account.',
  ],
  [
    'Refund processing',
    'After an eligible cancellation is approved, the refund is processed through the payment provider to the original payment method. Bank and provider processing times vary. A pending or approved request is not proof that funds have reached your account. Demo payments do not move money and do not create a real refund.',
  ],
  [
    'Payment or service problems',
    'If a payment is captured without a confirmed booking, or the operator cannot provide the booked service, contact support with your booking or payment reference for review. Do not submit a second payment while the first is being checked. These cases are assessed separately from voluntary cancellation.',
  ],
  [
    'Your rights and policy record',
    'The policy version accepted at checkout is saved with your booking. Later policy changes do not replace that booking’s recorded terms. This policy does not limit mandatory consumer rights or remedies available under applicable law. Keep your booking and payment references for any enquiry.',
  ],
];
