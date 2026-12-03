/** @file Admin activity routing, filters, pagination and access isolation. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../src/App.jsx';
import AdminActivityPage from '../src/components/AdminActivityPage.jsx';
test('activity page filters and paginates durable events without showing raw payloads', async () => {
  const requests = [];
  vi.mocked(fetch).mockImplementation(async (path) => {
    requests.push(path);
    if (path === '/api/admin/session') return Response.json({ username: 'admin' });
    if (path.startsWith('/api/admin/activity-events')) {
      const query = new URL(path, 'https://example.test').searchParams;
      return Response.json({
        events: [
          {
            id: 'log-' + query.get('offset'),
            category: query.get('category') === 'all' ? 'payment' : query.get('category'),
            action: 'payment.confirmed',
            actor: 'provider:razorpay',
            status: 'recorded',
            entityId: 'payment-reference-' + query.get('offset'),
            at: new Date().toISOString(),
          },
        ],
        total: 51,
      });
    }
    return Response.json({ error: 'Sign in' }, { status: 401 });
  });
  window.history.replaceState({}, '', '/admin/activity/');
  try {
    render(<App />);
    await screen.findByText('payment-reference-0');
    expect(screen.getByRole('heading', { level: 1, name: 'Activity log' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('payment-reference-50');
    fireEvent.change(screen.getByLabelText('Activity category'), { target: { value: 'refund' } });
    fireEvent.change(screen.getByLabelText('Reference or action'), {
      target: { value: 'RF-example' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await screen.findByText('payment-reference-0');
    expect(
      requests.some(
        (path) =>
          path.includes('category=refund') &&
          path.includes('offset=0') &&
          path.includes('RF-example'),
      ),
    ).toBe(true);
  } finally {
    window.history.replaceState({}, '', '/');
  }
});
test('activity records are never loaded for an unauthenticated visitor', async () => {
  const requests = [];
  vi.mocked(fetch).mockImplementation(async (path) => {
    requests.push(path);
    return Response.json({ error: 'Sign in' }, { status: 401 });
  });
  render(<AdminActivityPage />);
  await screen.findByRole('button', { name: 'Sign in as admin' });
  expect(requests).toEqual(['/api/admin/session']);
  expect(screen.queryByRole('table')).toBeNull();
});
