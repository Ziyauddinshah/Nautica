/** @file Every disabled-submission condition is visible and uses the same readiness model. */
import React from 'react';
import { test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import BoatSubmissionChecklist, {
  submissionBlockers,
} from '../src/components/BoatSubmissionChecklist.jsx';
const state = {
  boat: {
    id: 'BT-test',
    registrationStage: 'complete',
    ownerVerification: { registrationEligible: true },
  },
  admin: true,
  ownerVerified: false,
  declaration: true,
  busy: false,
  documentIssues: [],
};
test('admin sees all simultaneous blockers rather than one reason masking the others', () => {
  const blockers = submissionBlockers({
    ...state,
    declaration: false,
    boat: {
      ...state.boat,
      registrationStage: 'basic',
      ownerVerification: { registrationEligible: false },
    },
    documentIssues: [
      { id: 'insurance', label: 'Insurance', reason: 'metadata' },
      { id: 'survey', label: 'Survey certificate', reason: 'missing' },
    ],
  });
  expect(blockers.length).toBe(5);
  render(<BoatSubmissionChecklist blockers={blockers} />);
  expect(
    screen.getByRole('link', { name: /Save complete registration/ }).getAttribute('href'),
  ).toBe('#registration-details');
  expect(screen.getByRole('link', { name: /owner must verify email and mobile/ })).toBeTruthy();
  expect(screen.getByRole('link', { name: /Saving changes clears it/ }).getAttribute('href')).toBe(
    '#boat-authority-declaration',
  );
  expect(screen.getByRole('link', { name: /Scan the file, then save its number/ })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Missing: Survey certificate' })).toBeTruthy();
});
test('saved complete details and valid documents still require the admin declaration after a change', () => {
  expect(submissionBlockers(state)).toEqual([]);
  const blockers = submissionBlockers({ ...state, declaration: false });
  expect(blockers.map((item) => item.id)).toEqual(['declaration']);
  const view = render(<BoatSubmissionChecklist blockers={blockers} />);
  expect(screen.getByText('Submission is blocked by:')).toBeTruthy();
  view.rerender(<BoatSubmissionChecklist blockers={[]} />);
  expect(screen.getByText('All submission requirements are ready.')).toBeTruthy();
});
