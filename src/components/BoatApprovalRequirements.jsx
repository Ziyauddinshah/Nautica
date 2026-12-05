import { assuranceRequired } from '../domain/suspension-assurance.js';
/** @file Explains approval gates shared by initial review and suspended-boat reactivation. */
import { fleetChecks, registrationDocumentIssues } from '../domain/fleet.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
export function approvalBlockers(boat, checks, notes, busy = false) {
  const blockers = [];
  if (
    assuranceRequired(boat) &&
    (boat.suspension?.assurance?.review?.status !== 'approved' ||
      !boat.suspension.assurance.files?.length ||
      boat.suspension.assurance.files.some((file) => file.scanStatus !== 'clean'))
  )
    blockers.push({
      id: 'assurance',
      message: 'Owner assurance must be submitted, scanned clean and approved before reactivation.',
    });
  if (busy) blockers.push({ id: 'busy', message: 'Wait for the current action to finish.' });
  if (boat.registrationStage === 'basic')
    blockers.push({
      id: 'details',
      message: 'Save complete registration details before approval.',
    });
  for (const [key, label] of fleetChecks)
    if (checks[key] !== true)
      blockers.push({ id: key, message: 'Complete review check: {{item}}', item: label });
  if (notes.trim().length < 10)
    blockers.push({ id: 'notes', message: 'Enter at least 10 characters of review notes.' });
  if (notes.length > 2000)
    blockers.push({ id: 'notes-long', message: 'Review notes must be at most 2000 characters.' });
  for (const issue of registrationDocumentIssues({ ...boat, requiresCleanScan: true }))
    blockers.push({
      id: 'document-' + issue.id,
      message: {
        missing: 'Missing document: {{item}}',
        metadata: 'Complete document details: {{item}}',
        scan: 'Safety scan required: {{document}}',
        invalid: 'Check expiry: {{document}}',
      }[issue.reason],
      item: issue.label,
    });
  if (boat.photoScanStatus && boat.photoScanStatus !== 'clean')
    blockers.push({ id: 'photo', message: 'The current boat photo must pass its safety scan.' });
  return blockers;
}
export default function BoatApprovalRequirements({ blockers }) {
  const { t } = useI18n();
  return (
    <div
      id="approval-requirements"
      role="status"
      aria-live="polite"
      className={blockers.length ? 'submission-blockers' : 'approval-notice'}
    >
      <strong>
        {t(blockers.length ? 'Approval is blocked by:' : 'All approval requirements are ready.')}
      </strong>
      {!!blockers.length && (
        <ul>
          {blockers.map((blocker) => (
            <li key={blocker.id}>
              {t(blocker.message, { item: t(blocker.item || ''), document: t(blocker.item || '') })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
