/** @file Email verification requires explicit account confirmation and does not consume a link on page load. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import VerifyEmail, { EmailVerificationNotice } from '../src/components/EmailVerification.jsx';
import { consumeVerificationToken } from '../src/lib/resetLink.js';
const user = { id: 'user', email: 'guest@example.test', emailVerified: false };
test('verification fragment is removed before React mounts and is never stored', () => {
  const replaceState = vi.fn();
  const token = 'a'.repeat(64);
  expect(
    consumeVerificationToken(
      { pathname: '/verify-email', hash: '#token=' + token },
      { replaceState },
    ),
  ).toBe(token);
  expect(replaceState).toHaveBeenCalledWith(null, '', '/verify-email');
  expect(localStorage.length).toBe(0);
});
test('opening a verification page does not submit proof; explicit confirmation refreshes the account', async () => {
  const onUser = vi.fn();
  vi.mocked(fetch).mockImplementation(async (path) =>
    Response.json(
      path === '/api/user/session' ? { user: { ...user, emailVerified: true } } : { ok: true },
    ),
  );
  render(<VerifyEmail user={user} token={'b'.repeat(64)} onUser={onUser} />);
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Confirm email verification' }));
  await waitFor(() => expect(onUser).toHaveBeenCalledWith({ ...user, emailVerified: true }));
  expect(localStorage.length).toBe(0);
});
test('verification notices request a code without a client-selected recipient', async () => {
  vi.mocked(fetch).mockResolvedValue(Response.json({ ok: true }));
  render(<EmailVerificationNotice user={user} />);
  fireEvent.click(screen.getByRole('button', { name: 'Send email code' }));
  await screen.findByText(/Email code requested/);
  expect(fetch.mock.calls[0][0]).toBe('/api/user/email/request-code');
  expect(fetch.mock.calls[0][1].body).toBe('{}');
});

test('email code confirmation refreshes the parent account and keeps codes out of storage', async () => {
  const onUser = vi.fn();
  vi.mocked(fetch).mockImplementation(async (path) =>
    Response.json(
      path === '/api/user/session' ? { user: { ...user, emailVerified: true } } : { ok: true },
    ),
  );
  render(<EmailVerificationNotice user={user} onUser={onUser} />);
  fireEvent.change(screen.getByLabelText('Six-digit email code'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify email code' }));
  await waitFor(() => expect(onUser).toHaveBeenCalledWith({ ...user, emailVerified: true }));
  expect(fetch.mock.calls.find(([path]) => path === '/api/user/email/verify-code')[1].body).toBe(
    JSON.stringify({ code: '123456' }),
  );
  expect(localStorage.length).toBe(0);
  expect(screen.queryByLabelText('Six-digit email code')).toBeNull();
});
test('a signup code already sent shows a resend cooldown instead of repeatedly requesting emails', async () => {
  vi.mocked(fetch).mockResolvedValue(
    new Response(
      JSON.stringify({
        error: 'Wait 60 seconds before requesting another email code.',
        retryAfter: 42,
      }),
      { status: 429 },
    ),
  );
  render(<EmailVerificationNotice user={user} />);
  fireEvent.click(screen.getByRole('button', { name: 'Send email code' }));
  await screen.findByText(
    'A code was recently sent. Check the newest email before requesting another.',
  );
  expect(screen.getByRole('button', { name: 'Resend email code' }).disabled).toBe(true);
  expect(screen.getByText('You can resend after 42 seconds.')).toBeTruthy();
});

test('email code on the owner page unlocks the separate SMS action without opening a link', async () => {
  const { default: OwnerVerification } = await import('../src/components/OwnerVerification.jsx');
  const initial = { ...user, name: 'Owner', phone: '+919876543210' },
    onStatus = vi.fn();
  let proved = false;
  vi.mocked(fetch).mockImplementation(async (path) => {
    if (path === '/api/user/email/verify-code') proved = true;
    return Response.json(
      path === '/api/user/session'
        ? { user: { ...initial, emailVerified: true } }
        : path === '/api/owner/verification'
          ? {
              emailVerified: proved,
              registrationEligible: false,
              mobileEnabled: true,
              identityEnabled: false,
              mobileVerified: false,
              identityVerified: false,
            }
          : { ok: true, sent: true },
    );
  });
  function Flow() {
    const [account, setAccount] = React.useState(initial);
    return (
      <>
        <EmailVerificationNotice user={account} onUser={setAccount} />
        <OwnerVerification user={account} onStatus={onStatus} />
      </>
    );
  }
  render(<Flow />);
  await screen.findByText('Verify your email first using the email verification panel above.');
  fireEvent.click(
    screen.getByLabelText('I agree to receive an SMS code to verify this mobile number.'),
  );
  expect(screen.getByRole('button', { name: 'Send verification code' }).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Six-digit email code'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify email code' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Send verification code' }).disabled).toBe(false),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
  await screen.findByLabelText('Six digit verification code');
  expect(fetch.mock.calls.some(([path]) => path === '/api/owner/verification/mobile/send')).toBe(
    true,
  );
  expect(localStorage.length).toBe(0);
});
