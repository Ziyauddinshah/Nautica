/** @file Customer-to-owner application gates and role-aware navigation, without caching personal roles. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import OwnerPortal, { OwnerAccessLink } from '../src/components/OwnerPortal.jsx';
const user = { id: 'customer-one', name: 'Customer One', email: 'customer@example.test' };
const json = (data) => new Response(JSON.stringify(data));
test('customers must explicitly apply before the fleet screen or owner API requests are opened', async () => {
  vi.mocked(fetch).mockImplementation(async (path, options = {}) => {
    if (path === '/api/owner/application')
      return json(
        options.method === 'POST'
          ? { status: 'pending', canRegister: false, canViewBookings: false, canVerify: true }
          : { status: 'none', canRegister: false, canViewBookings: false },
      );
    return json({ boats: [], total: 0 });
  });
  render(<OwnerPortal user={user} onUser={vi.fn()} />);
  const submit = await screen.findByRole('button', { name: 'Start owner application' });
  expect(submit.disabled).toBe(true);
  expect(fetch.mock.calls.some(([path]) => path.startsWith('/api/owner/boats'))).toBe(false);
  fireEvent.change(screen.getByLabelText('Operating city'), { target: { value: 'Varanasi' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(submit);
  await screen.findByRole('heading', { name: 'Owner application pending admin approval' });
  expect(fetch.mock.calls.some(([path]) => path.startsWith('/api/owner/boats'))).toBe(false);
  const application = fetch.mock.calls.find(
    ([path, options]) => path === '/api/owner/application' && options.method === 'POST',
  );
  expect(JSON.parse(application[1].body)).toEqual({
    acceptResponsibilities: true,
    businessName: user.name,
    operatingCity: 'Varanasi',
    experienceYears: 0,
  });
  expect(screen.queryByText('Bookings for my approved boats')).toBeNull();
  expect(localStorage.length).toBe(0);
});
test('approved-owner navigation never shows another account’s privileges when the account changes', async () => {
  vi.mocked(fetch).mockImplementation(async () =>
    json({ status: 'approved', canRegister: true, canViewBookings: true }),
  );
  const view = render(<OwnerAccessLink user={user} />);
  await screen.findByRole('link', { name: 'Owner dashboard' });
  vi.mocked(fetch).mockImplementation(() => new Promise(() => {}));
  view.rerender(<OwnerAccessLink user={{ ...user, id: 'other-customer' }} />);
  expect(screen.queryByRole('link', { name: 'Owner dashboard' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Become a boat owner' }).getAttribute('href')).toBe(
    '/owner',
  );
});
