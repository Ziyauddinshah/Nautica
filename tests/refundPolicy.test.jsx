/** @file Public policy consistency, bilingual information and explicit checkout consent. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PaymentForm, { emptyDraft } from '../src/components/PaymentForm.jsx';
import { PublicRefundPolicy, CompanyInformation } from '../src/components/PublicInformation.jsx';
import { refundPolicy } from '../src/domain/refund-policy.js';
import { boats, slots } from '../src/domain/booking.js';
import { I18nProvider } from '../src/i18n/I18nProvider.jsx';
const props = {
  paymentMode: 'razorpay',
  boat: boats[0],
  trip: { date: '2027-01-01', slot: slots[0], guests: 1, seats: ['01'], extras: ['safety'] },
  currency: 'INR',
  draft: {
    ...emptyDraft(),
    name: 'Guest Test',
    email: 'guest@example.test',
    phone: '+919876543210',
  },
  onDraft() {},
  onBack() {},
};
test('checkout blocks payment without consent and requires fresh consent when policy changes', () => {
  const onPay = vi.fn();
  const view = render(<PaymentForm {...props} onPay={onPay} cancellationPolicy={refundPolicy()} />);
  const checkbox = screen.getByRole('checkbox', { name: /I have read and accept/ });
  expect(checkbox.checked).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: /Pay with Razorpay/ }));
  expect(onPay).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toMatch(/Read and accept/);
  expect(document.activeElement).toBe(checkbox);
  fireEvent.click(checkbox);
  fireEvent.click(screen.getByRole('button', { name: /Pay with Razorpay/ }));
  expect(onPay.mock.calls[0][0].policyAcceptance).toEqual({
    accepted: true,
    version: refundPolicy().version,
    cutoffHours: 24,
  });
  view.rerender(<PaymentForm {...props} onPay={onPay} cancellationPolicy={refundPolicy(0)} />);
  expect(checkbox.checked).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: /Pay with Razorpay/ }));
  expect(onPay).toHaveBeenCalledTimes(1);
});
test('the public page uses server policy details and provides Hindi company and policy information', async () => {
  localStorage.setItem('nautica.language', 'hi');
  vi.mocked(fetch).mockImplementation(
    async () => new Response(JSON.stringify({ cancellationPolicy: refundPolicy() })),
  );
  render(
    <I18nProvider>
      <CompanyInformation />
      <PublicRefundPolicy />
    </I18nProvider>,
  );
  expect(screen.getByRole('heading', { name: 'हमारे बारे में' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'हमारी दृष्टि' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'हमारा मिशन' })).toBeTruthy();
  expect(await screen.findByText(/full-refund-v2/)).toBeTruthy();
  expect(screen.getByText(/कम से कम 24 घंटे/)).toBeTruthy();
});
test('unavailable public policy offers retry without showing guessed rules', async () => {
  vi.mocked(fetch).mockImplementation(async () => new Response('{}', { status: 503 }));
  render(<PublicRefundPolicy />);
  expect(
    await screen.findByText(
      'The current policy could not be loaded. Please try again before booking.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/full-refund-v2/)).toBeNull();
  vi.mocked(fetch).mockImplementation(
    async () => new Response(JSON.stringify({ cancellationPolicy: refundPolicy(0) })),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText(/full-refund-departure-v2/);
  expect(screen.getByText(/at least 0 hours/)).toBeTruthy();
});
