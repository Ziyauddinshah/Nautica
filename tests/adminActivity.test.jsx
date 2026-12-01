/** @file Admin work queues separate financial receipts from action queues and handle unavailable data. */
import React, { useState } from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminActivity from '../src/components/AdminActivity.jsx';
const json = (data) => new Response(JSON.stringify(data));
function Workspace({ expired = () => {} }) {
  const [view, onView] = useState('bookings');
  return <AdminActivity view={view} onView={onView} refresh={0} onExpired={expired} />;
}
test('queues use database totals, fleet review deep links and a separately paginated real-payment ledger', async () => {
  vi.mocked(fetch).mockImplementation(async (path) => {
    if (path === '/api/admin/activity')
      return json({ newBookings: 53, refundRequests: 4, fleetApprovals: 1, receipts: 51 });
    if (path.startsWith('/api/admin/fleet?'))
      return json({
        boats: [{ id: 'BT-TEST', details: { name: 'Review vessel', pier: 'Assi Ghat' } }],
        total: 1,
      });
    return json({
      payments: [
        {
          id: String(path),
          bookingId: 'NTC-PAID',
          reference: 'pay_real',
          amount: 120000,
          method: 'Razorpay',
          status: 'paid',
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
      total: 51,
    });
  });
  render(<Workspace />);
  await screen.findByRole('button', { name: /New bookings.*53/ });
  fireEvent.click(screen.getByRole('button', { name: /Fleet approval requests.*1/ }));
  expect((await screen.findByRole('link', { name: 'Review boat' })).getAttribute('href')).toBe(
    '/admin/fleet?boat=BT-TEST',
  );
  expect(fetch.mock.calls.some(([path]) => path.includes('status=pending'))).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /Payments received.*51/ }));
  await screen.findByText('pay_real');
  expect(screen.queryByText('Review vessel')).toBeNull();
  expect(screen.getByText('₹1,200.00')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() =>
    expect(fetch.mock.calls.some(([path]) => path === '/api/admin/payments?offset=50')).toBe(true),
  );
  expect(localStorage.length).toBe(0);
});
test('unavailable counts are not presented as zero and an expired admin session triggers sign out', async () => {
  const expired = vi.fn();
  vi.mocked(fetch).mockImplementation(async () => new Response('{}', { status: 401 }));
  render(<Workspace expired={expired} />);
  await screen.findByText('Queue counts are unavailable.');
  expect(expired).toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /New bookings/ }).textContent).toContain('—');
});
