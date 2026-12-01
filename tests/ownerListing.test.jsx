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
test('owner sends only customer-facing fields and can propose updates while the approved listing remains live', () => {
  const action = vi.fn();
  render(
    <OwnerListingEditor
      boat={boat}
      admin={false}
      busy={false}
      base="/api/owner/boats"
      onAction={action}
    />,
  );
  fireEvent.change(screen.getByLabelText('Public description'), {
    target: { value: 'A clearer description of the reviewed boat.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send listing changes for review' }));
  expect(action.mock.calls[0][0]).toBe('listing');
  expect(action.mock.calls[0][1].details.description).toContain('clearer');
  expect(action.mock.calls[0][1].details.fare).toBeUndefined();
  expect(action.mock.calls[0][1].details.capacity).toBeUndefined();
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
  expect(screen.getByRole('button', { name: 'Publish listing changes' }).disabled).toBe(false);
  expect(screen.getByRole('img').getAttribute('src')).toContain('pending=1');
});
