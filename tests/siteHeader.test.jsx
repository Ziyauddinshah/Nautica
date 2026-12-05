/** @file Shared navigation consistency, current-page semantics and sign-out interaction. */
import React from 'react';
import { test, expect, vi, afterEach } from 'vitest';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import SiteHeader from '../src/components/SiteHeader.jsx';
afterEach(() => window.history.replaceState({}, '', '/'));
const routes = [
  '/admin',
  '/admin/owners',
  '/admin/fleet',
  '/admin/payments',
  '/admin/health',
  '/admin/operations',
  '/admin/activity',
  '/',
];
test.each(routes.slice(0, -1))('admin navigation remains consistent on %s', (route) => {
  window.history.replaceState({}, '', route + '/');
  render(<SiteHeader admin signedIn />);
  const links = within(screen.getByRole('navigation', { name: 'Admin navigation' })).getAllByRole(
    'link',
  );
  expect(links.map((link) => link.getAttribute('href'))).toEqual(routes);
  expect(
    links
      .filter((link) => link.getAttribute('aria-current') === 'page')
      .map((link) => link.getAttribute('href')),
  ).toEqual([route]);
  expect(screen.getByRole('combobox', { name: 'Language' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Sign out' })).toHaveLength(1);
});
test('owner navigation marks the portal and sign-out waits for its handler', async () => {
  window.history.replaceState({}, '', '/owner');
  let finish;
  const onSignOut = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  render(<SiteHeader signedIn onSignOut={onSignOut} />);
  expect(screen.getByRole('link', { name: 'Boat owner portal' }).getAttribute('aria-current')).toBe(
    'page',
  );
  expect(screen.getByRole('link', { name: 'My account' }).getAttribute('href')).toBe('/account');
  const button = screen.getByRole('button', { name: 'Sign out' });
  fireEvent.click(button);
  expect(onSignOut).toHaveBeenCalledTimes(1);
  expect(button.disabled).toBe(true);
  finish();
  await waitFor(() => expect(button.disabled).toBe(false));
});
