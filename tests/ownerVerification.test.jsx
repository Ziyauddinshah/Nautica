/** @file Regression tests for owner verification behavior using isolated fixtures. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import OwnerVerification from '../src/components/OwnerVerification.jsx';
const user = {
  id: 'owner',
  name: 'Owner',
  phone: '+919876543210',
};
const json = (data) =>
  Response.json(
    'mobileEnabled' in data
      ? { emailVerified: true, registrationEligible: Boolean(data.mobileVerified), ...data }
      : data,
  );
test('mobile code controls require consent and send no Aadhaar data or client verification claims', async () => {
  let verified = false;
  const onStatus = vi.fn();
  vi.mocked(fetch).mockImplementation(async (path, options = {}) =>
    path.endsWith('/mobile/send')
      ? json({
          sent: true,
        })
      : path.endsWith('/mobile/verify')
        ? ((verified = true),
          json({
            verified: true,
          }))
        : json({
            mobileEnabled: true,
            identityEnabled: false,
            mobileVerified: verified,
            identityVerified: false,
          }),
  );
  render(<OwnerVerification user={user} onStatus={onStatus} />);
  await screen.findByText('Tick the SMS consent checkbox to enable sending a code.');
  expect(
    screen.getByRole('button', {
      name: 'Send verification code',
    }).disabled,
  ).toBe(true);
  expect(
    screen.queryByRole('textbox', {
      name: /Aadhaar number/i,
    }),
  ).toBeNull();
  fireEvent.click(
    screen.getByLabelText('I agree to receive an SMS code to verify this mobile number.'),
  );
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Send verification code',
    }),
  );
  await screen.findByLabelText('Six digit verification code');
  fireEvent.change(screen.getByLabelText('Six digit verification code'), {
    target: {
      value: '123456',
    },
  });
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Verify mobile',
    }),
  );
  await screen.findByText('Mobile number verified.');
  const sent = fetch.mock.calls.find(([path]) => path.endsWith('/mobile/send'));
  expect(JSON.parse(sent[1].body)).toEqual({
    phone: user.phone,
    consent: true,
  });
  const confirm = fetch.mock.calls.find(([path]) => path.endsWith('/mobile/verify'));
  expect(JSON.parse(confirm[1].body)).toEqual({
    code: '123456',
  });
  expect(localStorage.length).toBe(0);
  expect(onStatus).toHaveBeenLastCalledWith(true);
});
test('missing mobile proof cannot unlock registration even though external identity is optional', async () => {
  const onStatus = vi.fn();
  vi.mocked(fetch).mockResolvedValue(
    json({
      mobileEnabled: false,
      identityEnabled: false,
      mobileVerified: false,
      identityVerified: false,
    }),
  );
  render(<OwnerVerification user={user} onStatus={onStatus} />);
  await waitFor(() => expect(onStatus).toHaveBeenCalledWith(false));
  expect(screen.queryByRole('button', { name: 'Continue to identity verification' })).toBeNull();
  expect(
    screen.getByRole('button', {
      name: 'Send verification code',
    }).disabled,
  ).toBe(true);
});

test('send-code button stays visible and explains why email or consent is required', async () => {
  vi.mocked(fetch).mockResolvedValue(
    json({
      emailVerified: false,
      mobileEnabled: true,
      identityEnabled: false,
      mobileVerified: false,
      identityVerified: false,
    }),
  );
  const view = render(
    <OwnerVerification user={{ ...user, emailVerified: false }} onStatus={vi.fn()} />,
  );
  await screen.findByText('Verify your email first using the email verification panel above.');
  const button = screen.getByRole('button', { name: 'Send verification code' });
  expect(button.classList.contains('primary')).toBe(true);
  expect(button.getAttribute('aria-describedby')).toBe('mobile-action-help');
  expect(button.disabled).toBe(true);
  vi.mocked(fetch).mockResolvedValue(
    json({
      emailVerified: true,
      mobileEnabled: true,
      mobileVerified: false,
      identityEnabled: false,
    }),
  );
  view.rerender(<OwnerVerification user={{ ...user, emailVerified: true }} onStatus={vi.fn()} />);
  await screen.findByText('Tick the SMS consent checkbox to enable sending a code.');
  fireEvent.click(
    screen.getByLabelText('I agree to receive an SMS code to verify this mobile number.'),
  );
  expect(button.disabled).toBe(false);
});
test('failed status lookup keeps send-code visible and explains how to retry', async () => {
  vi.mocked(fetch).mockResolvedValue(
    new Response(JSON.stringify({ error: 'Unavailable' }), { status: 503 }),
  );
  render(<OwnerVerification user={user} onStatus={vi.fn()} />);
  await screen.findByText(
    'Unable to load verification options. Refresh verification status and try again.',
  );
  expect(screen.getByRole('button', { name: 'Send verification code' }).disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Refresh verification status' })).toBeTruthy();
});

test('verified email and mobile unlock registration without an identity provider or another required step', async () => {
  const onStatus = vi.fn();
  vi.mocked(fetch).mockResolvedValue(
    json({
      emailVerified: true,
      mobileEnabled: false,
      mobileVerified: true,
      identityEnabled: false,
      identityVerified: false,
      registrationEligible: true,
    }),
  );
  render(<OwnerVerification user={{ ...user, emailVerified: true }} onStatus={onStatus} />);
  await screen.findByText('Email and mobile verified. You can now add a boat.');
  expect(onStatus).toHaveBeenCalledWith(true);
  expect(screen.queryByRole('button', { name: 'Continue to identity verification' })).toBeNull();
  expect(screen.getByText('Change verified mobile number (optional)').closest('details').open).toBe(
    false,
  );
  expect(screen.getByText('Change verified mobile number (optional)')).toBeTruthy();
});

test.each([false, true])(
  'no external identity controls appear even with a configured provider (ready=%s)',
  async (ready) => {
    const onStatus = vi.fn();
    vi.mocked(fetch).mockResolvedValue(
      json({
        emailVerified: true,
        mobileEnabled: true,
        mobileVerified: ready,
        identityEnabled: true,
        identityVerified: false,
        registrationEligible: ready,
        identityRequired: false,
      }),
    );
    render(<OwnerVerification user={{ ...user, emailVerified: true }} onStatus={onStatus} />);
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(ready));
    expect(screen.queryByText(/external identity|government identity|Aadhaar/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continue to identity verification' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Check identity verification status' })).toBeNull();
    expect(fetch.mock.calls.some(([path]) => path.includes('/identity/'))).toBe(false);
  },
);
