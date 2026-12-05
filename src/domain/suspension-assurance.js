/** @file Shared suspension assurance choices; uploaded documents remain private. */
export const assuranceFields = [
  {
    id: 'issue',
    label: 'Issue acknowledged',
    options: [
      ['safety', 'Safety or equipment issue'],
      ['conduct', 'Staff conduct or customer complaint'],
      ['documents', 'Document or permit non-compliance'],
      ['operations', 'Trip timing or operational issue'],
      ['other', 'Other issue — explain below'],
    ],
  },
  {
    id: 'correction',
    label: 'Corrective action taken',
    options: [
      ['repair', 'Repair or replacement'],
      ['training', 'Staff training or disciplinary action'],
      ['renewal', 'Document renewal or correction'],
      ['procedure', 'Operating procedure changed'],
      ['combined', 'Combined corrective actions'],
    ],
  },
  {
    id: 'completion',
    label: 'Corrective action completion',
    options: [
      ['verified', 'Completed and independently checked'],
      ['completed', 'Completed; ready for admin review'],
      ['progress', 'Work is in progress'],
      ['scheduled', 'Work is scheduled'],
      ['not-started', 'Work has not started'],
    ],
  },
  {
    id: 'prevention',
    label: 'Plan to prevent recurrence',
    options: [
      ['checklist', 'Pre-departure safety checklist'],
      ['supervision', 'Supervisor checks and staff briefings'],
      ['maintenance', 'Scheduled maintenance and inspections'],
      ['expiry', 'Document expiry tracking and renewals'],
      ['combined', 'Combined monitoring and prevention plan'],
    ],
  },
  {
    id: 'evidence',
    label: 'Supporting evidence type',
    options: [
      ['repair', 'Repair invoice or service report'],
      ['training', 'Training or staff action record'],
      ['renewal', 'Renewed document or permit'],
      ['inspection', 'Inspection report or photographs'],
      ['other', 'Other supporting evidence — explain below'],
    ],
  },
];
export const assuranceDeclaration =
  'I acknowledge the reason for suspension, confirm that the stated corrective actions have been completed, and undertake to follow applicable safety rules and platform policies. I understand that repeated violations may result in further suspension or withdrawal of operating privileges on Nautica.';
export const completedAssurance = (value) => ['verified', 'completed'].includes(value);

export const assuranceRequired = (boat) =>
  boat?.status === 'suspended' || Boolean(boat?.suspension && !boat.suspension.resolvedAt);
export const assuranceEditable = (boat) =>
  assuranceRequired(boat) && !['approved', 'deleted'].includes(boat.status);
