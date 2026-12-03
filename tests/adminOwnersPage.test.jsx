/** @file Dedicated owner page routing, authentication and complete-directory defaults. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App.jsx';
import AdminOwnersPage from '../src/components/AdminOwnersPage.jsx';

test('dedicated owner route defaults to all owners and retains lifecycle actions and pagination', async () => {
  const requests = [];
  vi.mocked(fetch).mockImplementation(async (path, options = {}) => {
    requests.push(path);
    if (path === '/api/admin/session') return Response.json({ username: 'owner-admin' });
    if (path.startsWith('/api/admin/owner-applications')) {
      const url = new URL(path, 'https://example.test');
      const offset = Number(url.searchParams.get('offset'));
      return Response.json({
        applications: [
          {
            id: 'owner-' + offset,
            name: 'Owner ' + offset,
            status: 'approved',
            revision: 1,
            verification: { email: true, mobile: true, identity: true },
          },
        ],
        total: 51,
      });
    }
    return Response.json({ error: 'Sign in' }, { status: 401 });
  });
  window.history.replaceState({}, '', '/admin/owners/');
  try {
    render(<App />);
    await screen.findByText('Owner 0');
    expect(screen.getByRole('heading', { level: 1, name: 'Boat owner operations' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'All boat owners' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(requests.some((path) => path.includes('status=all'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Review owner application' }));
    expect(screen.getByRole('button', { name: 'Deactivate owner access' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete owner access (archive)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Owner 50');
    expect(requests.some((path) => path.includes('offset=50'))).toBe(true);
    expect(screen.queryByLabelText('Decision reason')).toBeNull();
  } finally {
    window.history.replaceState({}, '', '/');
  }
});

test('owner page loads no directory before admin sign-in and removes records after logout', async () => {
  let signedIn = false;
  const requests = [];
  vi.mocked(fetch).mockImplementation(async (path, options = {}) => {
    requests.push(path);
    if (path === '/api/admin/session') return Response.json({ error: 'Sign in' }, { status: 401 });
    if (path === '/api/admin/login') {
      signedIn = true;
      return Response.json({ username: 'admin' });
    }
    if (path === '/api/admin/logout') {
      signedIn = false;
      return Response.json({ ok: true });
    }
    if (path.startsWith('/api/admin/owner-applications') && signedIn)
      return Response.json({
        applications: [
          {
            id: 'private-owner',
            name: 'Private Owner',
            status: 'pending',
            revision: 1,
            verification: { email: false, mobile: false, identity: false },
          },
        ],
        total: 1,
      });
    return Response.json({ error: 'Sign in' }, { status: 401 });
  });
  render(<AdminOwnersPage />);
  await screen.findByRole('button', { name: 'Sign in as admin' });
  expect(requests.some((path) => path.includes('owner-applications'))).toBe(false);
  fireEvent.change(screen.getByLabelText('Admin username'), { target: { value: 'admin' } });
  fireEvent.change(screen.getByLabelText('Admin password'), {
    target: { value: 'test-password-long' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in as admin' }));
  await screen.findByText('Private Owner');
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  await waitFor(() => expect(screen.queryByText('Private Owner')).toBeNull());
  expect(signedIn).toBe(false);
});
