/** @file Approval explanations preserve required review, expiry and quarantine gates. */
import { test, expect } from 'vitest';
import { approvalBlockers } from '../src/components/BoatApprovalRequirements.jsx';
import { boatDocumentTypes, fleetChecks } from '../src/domain/fleet.js';
const reviewed = Object.fromEntries(fleetChecks.map(([id]) => [id, true]));
const boat = {
  status: 'suspended',
  suspension: {
    id: 'cycle',
    assurance: { review: { status: 'approved' }, files: [{ scanStatus: 'clean' }] },
  },
  registrationStage: 'complete',
  documents: Object.fromEntries(
    boatDocumentTypes.map((type) => [type.id, { scanStatus: 'clean', expiresOn: '2099-12-31' }]),
  ),
};
test('complete review enables reactivation, while expired or unscanned documents explain the block', () => {
  expect(approvalBlockers(boat, reviewed, 'All originals independently reviewed.')).toEqual([]);
  const expired = {
    ...boat,
    documents: { ...boat.documents, insurance: { scanStatus: 'clean', expiresOn: '2000-01-01' } },
  };
  expect(
    approvalBlockers(expired, reviewed, 'Originals reviewed.').some(
      (item) => item.id === 'document-insurance' && item.message.includes('expiry'),
    ),
  ).toBe(true);
  expect(
    approvalBlockers(
      { ...boat, photoScanStatus: 'quarantined' },
      reviewed,
      'Originals reviewed.',
    ).some((item) => item.id === 'photo'),
  ).toBe(true);
  expect(
    approvalBlockers(boat, { ...reviewed, independence: false }, 'Originals reviewed.').some(
      (item) => item.id === 'independence',
    ),
  ).toBe(true);
});
