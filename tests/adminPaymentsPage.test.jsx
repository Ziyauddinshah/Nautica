/** @file Payment directory routing, filtering and authenticated refund workspace tests. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminPaymentsPage from '../src/components/AdminPaymentsPage.jsx';
import App from '../src/App.jsx';

test('payment route lists all records, filters and paginates, then opens existing refund operations', async () => {
  const requests = [];
  vi.mocked(fetch).mockImplementation(async (path) => {
    requests.push(path);
    if (path === '/api/admin/session') return Response.json({ username: 'finance-admin' });
    if (path.startsWith('/api/admin/payment-records')) {
      const url = new URL(path, 'https://example.test');
      return Response.json({
        payments: [
          {
            id: 'record-' + url.searchParams.get('offset'),
            reference: 'REF-' + url.searchParams.get('status'),
            amount: 50000,
            status: 'paid',
            method: 'UPI',
          },
        ],
        total: 51,
      });
    }
    if (path.startsWith('/api/admin/payment-failures'))
      return Response.json({ payments: [], total: 0 });
    if (path === '/api/admin/payment-attention') return Response.json({ payments: [] });
    if (path.startsWith('/api/admin/refunds'))
      return Response.json({ refunds: [], total: 0, providerConfigured: true });
    return Response.json({ error: 'Sign in' }, { status: 401 });
  });
  window.history.replaceState({}, '', '/admin/payments/');
  try {
    render(<App />);
    await screen.findByText('REF-all');
    expect(screen.getByRole('heading', { level: 1, name: 'Payment operations' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('record-50');
    fireEvent.click(screen.getByRole('button', { name: 'Failed / expired payments' }));
    await screen.findByText('REF-failed');
    expect(requests.some((path) => path.includes('status=failed&offset=0'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Provider failure events' }));
    await screen.findByText('No matching payment records.');
    expect(requests.some((path) => path.startsWith('/api/admin/payment-failures?'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Refund operations' }));
    await screen.findByRole('heading', { name: 'Refund administration' });
    await waitFor(() =>
      expect(requests.some((path) => path.startsWith('/api/admin/refunds?'))).toBe(true),
    );
    expect(requests.includes('/api/admin/payment-attention')).toBe(true);
  } finally {
    window.history.replaceState({}, '', '/');
  }
});

test('payment page never requests private records before admin authentication', async () => {
  const requests = [];
  vi.mocked(fetch).mockImplementation(async (path) => {
    requests.push(path);
    return Response.json({ error: 'Sign in' }, { status: 401 });
  });
  render(<AdminPaymentsPage />);
  await screen.findByRole('button', { name: 'Sign in as admin' });
  expect(requests).toEqual(['/api/admin/session']);
  expect(screen.queryByRole('table')).toBeNull();
});
