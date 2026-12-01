/** @file Manual review inventory exposes declared details while preserving quarantine access rules. */
import React from 'react';
import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import AdminBoatDocuments from '../src/components/AdminBoatDocuments.jsx';
import { boatDocumentTypes } from '../src/domain/fleet.js';

test('admin can compare a current document and quarantined replacement without opening the replacement', () => {
  const boat = {
    id: 'BT-0123456789ABCDEF',
    documents: {
      insurance: {
        id: 'current-id',
        number: 'POLICY-OLD',
        issuer: 'Current insurer',
        issuedOn: '2025-01-01',
        expiresOn: '2099-01-01',
        scanStatus: 'clean',
        mime: 'application/pdf',
        size: 2048,
      },
    },
    pendingDocuments: {
      insurance: {
        id: 'pending-id',
        number: 'POLICY-NEW',
        issuer: 'Replacement insurer',
        issuedOn: '2026-01-01',
        expiresOn: '2099-02-01',
        scanStatus: 'quarantined',
        mime: 'image/png',
        size: 4096,
      },
    },
  };
  render(<AdminBoatDocuments boat={boat} />);
  const inventory = within(screen.getByRole('region', { name: 'All boat documents' }));
  for (const type of boatDocumentTypes)
    expect(inventory.getByRole('heading', { name: type.label })).toBeTruthy();
  for (const text of [
    'POLICY-OLD',
    'POLICY-NEW',
    'Current insurer',
    'Replacement insurer',
    '2025-01-01',
    '2026-01-01',
    '2099-01-01',
    '2099-02-01',
    'application/pdf',
    'image/png',
    '2 KB',
    '4 KB',
  ])
    expect(inventory.getByText(text)).toBeTruthy();
  const links = inventory.getAllByRole('link', { name: 'Review document manually' });
  expect(links).toHaveLength(1);
  expect(inventory.getByText('Clean').className).toContain('scan-status-clean');
  expect(links[0].getAttribute('href')).toBe(
    '/api/admin/fleet/BT-0123456789ABCDEF/documents/current-id',
  );
  expect(
    inventory.getByText(
      'File access is pending its safety check. Document details can be reviewed now.',
    ),
  ).toBeTruthy();
});

test('rejected or legacy unscanned files stay unavailable for download', () => {
  render(
    <AdminBoatDocuments
      boat={{
        id: 'BT-test',
        documents: {
          registration: { id: 'rejected', number: 'REJECTED', scanStatus: 'rejected' },
          ownership: { id: 'legacy', number: 'LEGACY' },
        },
      }}
    />,
  );
  expect(screen.getByText('REJECTED')).toBeTruthy();
  expect(screen.getByText('LEGACY')).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
});
