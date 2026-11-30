/** @file Private catalogue diagnostics explain missing approval and scans without changing eligibility. */
import React from 'react';
import { test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import BoatPublicationStatus from '../src/components/BoatPublicationStatus.jsx';
import { boatDocumentTypes } from '../src/domain/fleet.js';
test('owner sees the actual categories blocking public listing, including approval and contact proof', () => {
  render(
    <BoatPublicationStatus
      contactVerified={false}
      boat={{ status: 'pending', documents: {}, photoScanStatus: 'quarantined' }}
    />,
  );
  expect(screen.getByText('This boat is not ready to appear in Explore Boats.')).toBeTruthy();
  expect(
    screen.getByText('An independent admin must approve the boat before it appears publicly.'),
  ).toBeTruthy();
  expect(
    screen.getByText('The owner must have verified email and a current verified mobile number.'),
  ).toBeTruthy();
  expect(screen.getByText('The uploaded boat photo needs a clean safety scan.')).toBeTruthy();
});
test('complete document metadata still needs clean scans before listing', () => {
  const documents = Object.fromEntries(
    boatDocumentTypes.map((type) => [type.id, { expiresOn: '2099-01-01', scanStatus: 'clean' }]),
  );
  documents.insurance.scanStatus = 'quarantined';
  const { rerender } = render(
    <BoatPublicationStatus contactVerified boat={{ status: 'approved', documents }} />,
  );
  expect(screen.getByText(/Safety scan required:/)).toBeTruthy();
  documents.insurance.scanStatus = 'clean';
  rerender(<BoatPublicationStatus contactVerified boat={{ status: 'approved', documents }} />);
  expect(
    screen.getByText(
      'Listing checks are complete. Refresh Explore Boats and check the selected filters.',
    ),
  ).toBeTruthy();
});

test('empty public catalogue explains publication checks and can refresh to show newly published boats', async () => {
  const { default: App } = await import('../src/App.jsx');
  const { boats } = await import('../src/domain/booking.js');
  const { fireEvent } = await import('@testing-library/react');
  const { vi } = await import('vitest');
  const mock = vi.mocked(fetch),
    fallback = mock.getMockImplementation();
  let loads = 0;
  mock.mockImplementation((url, options) =>
    url === '/api/boats'
      ? Promise.resolve(Response.json({ boats: ++loads === 1 ? [] : [boats[0]] }))
      : fallback(url, options),
  );
  render(<App />);
  await screen.findByText('No approved boats are available yet.');
  expect(screen.getByText(/Only approved boats with valid documents/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh boats' }));
  await screen.findByRole('heading', { name: boats[0].name });
  expect(loads).toBe(2);
});

test('resetting restrictive public filters reveals a published single-seat boat', async () => {
  const { default: App } = await import('../src/App.jsx');
  const { boats } = await import('../src/domain/booking.js');
  const { fireEvent } = await import('@testing-library/react');
  const { vi } = await import('vitest');
  const mock = vi.mocked(fetch),
    fallback = mock.getMockImplementation();
  mock.mockImplementation((url, options) =>
    url === '/api/boats'
      ? Promise.resolve(Response.json({ boats: [{ ...boats[0], capacity: 1 }] }))
      : fallback(url, options),
  );
  render(<App />);
  await screen.findByText(
    'No boats match these filters. Try another pier, fewer guests, or a different vessel type.',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Reset boat filters' }));
  await screen.findByRole('heading', { name: boats[0].name });
});
