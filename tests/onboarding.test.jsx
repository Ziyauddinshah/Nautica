/** @file Low-friction private drafts, selectable amenities and assisted registration UX. */
import React, { useState } from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AmenityPicker from '../src/components/AmenityPicker.jsx';
import FleetPortal from '../src/components/FleetPortal.jsx';
import { types } from '../src/domain/booking.js';

test('amenities can be selected, customized and removed without losing legacy values', () => {
  function Example() {
    const [value, setValue] = useState(['Existing custom seat']);
    return <AmenityPicker value={value} onChange={setValue} />;
  }
  render(<Example />);
  fireEvent.change(screen.getByLabelText('Add an amenity'), { target: { value: 'Sunshade' } });
  expect(screen.getByRole('button', { name: 'Remove amenity: Sunshade' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Remove amenity: Existing custom seat' })).toBeTruthy();
  fireEvent.click(screen.getByText('Add a custom amenity'));
  fireEvent.change(screen.getByLabelText('Custom amenity'), { target: { value: 'Quiet cabin' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add amenity' }));
  expect(screen.getByRole('button', { name: 'Remove amenity: Quiet cabin' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Remove amenity: Sunshade' }));
  expect(screen.queryByRole('button', { name: 'Remove amenity: Sunshade' })).toBeNull();
});

test('an owner can save basic registration without documents or contact proof and request help', async () => {
  const user = { id: 'owner', name: 'Owner name', email: 'owner@example.test' };
  let saved, help;
  const boat = {
    id: 'BT-0123456789ABCDEF',
    status: 'draft',
    revision: 1,
    registrationStage: 'basic',
    details: {
      name: 'My boat',
      type: types[1],
      pier: 'Assi Ghat',
      capacity: 4,
      operatorName: user.name,
      amenities: [],
      fare: 0,
    },
    documents: {},
  };
  vi.mocked(fetch).mockImplementation(async (url, options = {}) => {
    if (url === '/api/owner/boats' && options.method === 'POST') {
      saved = JSON.parse(options.body);
      return Response.json({ boat });
    }
    if (url.endsWith('/assistance')) {
      help = JSON.parse(options.body);
      return Response.json({
        boat: {
          ...boat,
          revision: 2,
          assistance: { status: 'requested', reason: help.reason, notes: help.notes },
        },
      });
    }
    return Response.json({
      boats: [],
      total: 0,
      emailVerified: false,
      mobileVerified: false,
      registrationEligible: false,
    });
  });
  render(<FleetPortal user={user} onUser={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Add boat' }));
  expect(screen.queryByLabelText('Registration number')).toBeNull();
  expect(screen.queryByLabelText('Fare per group trip (INR)')).toBeNull();
  fireEvent.change(screen.getByLabelText('Boat name'), { target: { value: 'My boat' } });
  fireEvent.change(screen.getByLabelText('Declared passenger capacity'), {
    target: { value: '4' },
  });
  fireEvent.submit(screen.getByRole('button', { name: 'Save basic registration' }).closest('form'));
  await waitFor(() => expect(saved?.quick).toBe(true));
  const assistance = await screen.findByRole('button', { name: 'Request admin assistance' });
  fireEvent.submit(assistance.closest('form'));
  await screen.findByText('Verification pending — our team will help you activate your boat.');
  expect(help.revision).toBe(1);
  expect(screen.getByRole('button', { name: 'Submit for admin review' }).disabled).toBe(true);
  expect(
    screen.getAllByText('Save complete registration details before submitting for review.').length,
  ).toBeGreaterThan(0);
});

test('admin completes certificate metadata only after scanning, using the selected document identity', async () => {
  const { default: AdminBoatDocuments } = await import('../src/components/AdminBoatDocuments.jsx');
  const onComplete = vi.fn();
  const doc = {
    id: 'pending-doc',
    category: 'registration',
    metadataPending: true,
    scanStatus: 'quarantined',
    mime: 'application/pdf',
  };
  const { rerender } = render(
    <AdminBoatDocuments
      boat={{ id: 'BT-test', documents: { registration: doc } }}
      canComplete
      onComplete={onComplete}
    />,
  );
  expect(screen.getByRole('button', { name: 'Save reviewed document details' }).disabled).toBe(
    true,
  );
  expect(screen.queryByRole('link', { name: 'Review document manually' })).toBeNull();
  rerender(
    <AdminBoatDocuments
      boat={{ id: 'BT-test', documents: { registration: { ...doc, scanStatus: 'clean' } } }}
      canComplete
      onComplete={onComplete}
    />,
  );
  for (const [label, value] of [
    ['Document number', 'CERT-123'],
    ['Issuing authority', 'Verified issuer'],
    ['Issue date', '2025-01-01'],
    ['Expiry date', '2099-01-01'],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.submit(
    screen.getByRole('button', { name: 'Save reviewed document details' }).closest('form'),
  );
  expect(onComplete).toHaveBeenCalledWith({
    documentId: 'pending-doc',
    number: 'CERT-123',
    issuer: 'Verified issuer',
    issuedOn: '2025-01-01',
    expiresOn: '2099-01-01',
  });
});
