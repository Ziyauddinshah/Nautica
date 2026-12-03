/** @file Admin approval is separate from boat review and requires actual identity evidence. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminOwnerApplications from '../src/components/AdminOwnerApplications.jsx';
import OwnerIdentityVerification from '../src/components/OwnerIdentityVerification.jsx';
test('admin can reject or suspend pending applications but cannot approve missing identity proof', async () => {
  const application = {
    id: 'owner-id',
    name: 'Applicant',
    email: 'owner@example.test',
    phone: '+919876543210',
    status: 'pending',
    revision: 1,
    application: { businessName: 'River Tours', operatingCity: 'Varanasi', experienceYears: 2 },
    verification: { email: true, mobile: true, identity: false },
  };
  let decision;
  vi.mocked(fetch).mockImplementation(async (path, options = {}) => {
    if (options.method === 'POST') {
      decision = JSON.parse(options.body);
      return Response.json({ status: 'rejected' });
    }
    return Response.json({ applications: [application], total: 1 });
  });
  render(<AdminOwnerApplications />);
  fireEvent.click(screen.getByRole('heading', { name: 'Boat owner operations' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Review owner application' }));
  fireEvent.change(screen.getByLabelText('Decision reason'), {
    target: { value: 'Please complete the identity verification.' },
  });
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.getByRole('button', { name: 'Approve owner' }).disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Deactivate owner access' }).disabled).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Reject owner application' }));
  await waitFor(() => expect(decision?.action).toBe('reject'));
  expect(decision.revision).toBe(1);
  expect(localStorage.length).toBe(0);
});
test('unconfigured identity verification never collects or claims to verify an Aadhaar number', async () => {
  vi.mocked(fetch).mockImplementation(async () =>
    Response.json({ identityEnabled: false, identityVerified: false, emailVerified: true }),
  );
  render(<OwnerIdentityVerification user={{ id: 'owner', emailVerified: true }} />);
  await screen.findByText(/Authorized identity verification is not available yet/);
  expect(screen.queryByRole('button', { name: 'Start Aadhaar verification' })).toBeNull();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByText('Identity verified')).toBeNull();
});

test('owner archival requires a reason and exact owner ID', async () => {
  let decision;
  vi.mocked(fetch).mockImplementation(async (_path, options = {}) => {
    if (options.method === 'POST') {
      decision = JSON.parse(options.body);
      return Response.json({ status: 'deleted' });
    }
    return Response.json({
      applications: [
        {
          id: 'owner-archive',
          name: 'Retired Owner',
          status: 'approved',
          revision: 4,
          verification: { email: true, mobile: true, identity: true },
        },
      ],
      total: 1,
    });
  });
  render(<AdminOwnerApplications />);
  fireEvent.click(screen.getByRole('heading', { name: 'Boat owner operations' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Review owner application' }));
  const button = screen.getByRole('button', { name: 'Delete owner access (archive)' });
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Decision reason'), {
    target: { value: 'Owner has retired from operations.' },
  });
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(/Type the ID to confirm deletion/), {
    target: { value: 'owner-archive' },
  });
  expect(button.disabled).toBe(false);
  fireEvent.click(button);
  await waitFor(() => expect(decision?.action).toBe('delete'));
  expect(decision.confirmId).toBe('owner-archive');
  expect(decision.revision).toBe(4);
});

test('suspended owner activation requires evidence acknowledgement and a resolution reason', async () => {
  let decision;
  vi.mocked(fetch).mockImplementation(async (_path, options = {}) => {
    if (options.method === 'POST') {
      decision = JSON.parse(options.body);
      return Response.json({ status: 'approved' });
    }
    return Response.json({
      applications: [
        {
          id: 'suspended-owner',
          name: 'Suspended Owner',
          status: 'suspended',
          revision: 5,
          verification: { email: true, mobile: true, identity: true },
        },
      ],
      total: 1,
    });
  });
  render(<AdminOwnerApplications />);
  fireEvent.click(screen.getByRole('heading', { name: 'Boat owner operations' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Review owner application' }));
  const button = screen.getByRole('button', { name: 'Activate owner access' });
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Decision reason'), {
    target: { value: 'Investigation resolved; all evidence reviewed.' },
  });
  expect(button.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(button.disabled).toBe(false);
  fireEvent.click(button);
  await waitFor(() => expect(decision?.action).toBe('activate'));
  expect(decision.revision).toBe(5);
  expect(decision.verified).toBe(true);
});

test('central owner workspace filters statuses server-side and clears the previous decision form', async () => {
  const requests = [];
  vi.mocked(fetch).mockImplementation(async (path) => {
    requests.push(path);
    const status = new URL(path, 'https://example.test').searchParams.get('status');
    return Response.json({
      applications:
        status === 'deleted'
          ? []
          : [
              {
                id: 'owner-' + status,
                name: 'Owner ' + status,
                status,
                revision: 2,
                verification: { email: true, mobile: true, identity: true },
                application: { decisionReason: 'Previous operational review completed.' },
              },
            ],
      total: status === 'deleted' ? 0 : 1,
    });
  });
  render(<AdminOwnerApplications />);
  expect(screen.getByRole('region', { name: 'Boat owner operations' })).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', { name: 'Review owner application' }));
  fireEvent.change(screen.getByLabelText('Decision reason'), {
    target: { value: 'Draft decision that must not cross owners.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Suspended / deactivated' }));
  await screen.findByText('Owner suspended');
  expect(screen.queryByLabelText('Decision reason')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Review owner application' }));
  expect(document.activeElement).toBe(
    screen.getByRole('region', { name: 'Owner access decision' }),
  );
  expect(requests.some((path) => path.includes('status=suspended'))).toBe(true);
  expect(
    screen.getByRole('button', { name: 'Suspended / deactivated' }).getAttribute('aria-pressed'),
  ).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Deleted / archived' }));
  await screen.findByText('No owners in this status.');
  expect(requests.some((path) => path.includes('status=deleted'))).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Legacy owner registrations' }));
  await screen.findByText('Owner applicant');
  expect(requests.some((path) => path.includes('status=applicant'))).toBe(true);
});
