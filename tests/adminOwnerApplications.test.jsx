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
  fireEvent.click(screen.getByText('Owner application approvals'));
  fireEvent.click(await screen.findByRole('button', { name: 'Review owner application' }));
  fireEvent.change(screen.getByLabelText('Decision reason'), {
    target: { value: 'Please complete the identity verification.' },
  });
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.getByRole('button', { name: 'Approve owner' }).disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Suspend owner access' }).disabled).toBe(false);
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
