/** @file Listing changes stay pending and photo publication requires a clean scan. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import OwnerListingEditor from '../src/components/OwnerListingEditor.jsx';
const boat = {
  id: 'BT-0123456789ABCDEF',
  revision: 5,
  status: 'approved',
  details: {
    description: 'The current reviewed boat description.',
    boardingInstructions: 'Meet at the designated pier.',
    amenities: ['Life jackets'],
    fare: 100000,
    capacity: 6,
  },
};
test('owner maintenance offers only photo upload, without public-text or pricing controls', () => {
  render(
    <OwnerListingEditor
      boat={boat}
      admin={false}
      busy={false}
      base="/api/owner/boats"
      onAction={vi.fn()}
    />,
  );
  expect(screen.getByLabelText('Choose boat photo')).toBeTruthy();
  expect(screen.queryByLabelText('Public description')).toBeNull();
  expect(screen.queryByLabelText('Boarding instructions')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Send listing changes for review' })).toBeNull();
});
test('admin cannot open or publish an unscanned proposed photo', () => {
  const pending = {
    id: 'proposal',
    details: boat.details,
    hasPhoto: true,
    photoScanStatus: 'quarantined',
    photoAlt: 'Boat beside the pier',
  };
  const action = vi.fn();
  const view = render(
    <OwnerListingEditor
      boat={{ ...boat, pendingListing: pending }}
      admin
      busy={false}
      base="/api/admin/fleet"
      onAction={action}
    />,
  );
  fireEvent.change(screen.getByLabelText('Review notes'), {
    target: { value: 'Reviewed the public details.' },
  });
  expect(screen.getByRole('button', { name: 'Publish listing changes' }).disabled).toBe(true);
  expect(screen.queryByRole('img')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Scan proposed photo' }));
  expect(action).toHaveBeenCalledWith('listing-scan', {});
  view.rerender(
    <OwnerListingEditor
      boat={{ ...boat, pendingListing: { ...pending, photoScanStatus: 'clean' } }}
      admin
      busy={false}
      base="/api/admin/fleet"
      onAction={action}
    />,
  );
  expect(screen.getByRole('button', { name: 'Publish listing changes' }).disabled).toBe(true);
  fireEvent.click(
    screen.getByRole('checkbox', {
      name: 'I verified this photo shows the correct boat and contains no private information.',
    }),
  );
  expect(screen.getByRole('button', { name: 'Publish listing changes' }).disabled).toBe(false);
  expect(screen.getByRole('img').getAttribute('src')).toContain('pending=1');
});

test('owner document maintenance includes only certificates that expired before today', async () => {
  const { expiredDocumentCategories, ownerMaintenance } = await import(
    '../src/domain/owner-maintenance.js'
  );
  const record = {
    status: 'approved',
    documents: {
      insurance: { expiresOn: '2026-12-01' },
      fitness: { expiresOn: '2026-12-02' },
      registration: { expiresOn: null },
    },
  };
  expect(ownerMaintenance(record)).toBe(true);
  expect(expiredDocumentCategories(record, '2026-12-02').map((type) => type.id)).toEqual([
    'insurance',
  ]);
});
