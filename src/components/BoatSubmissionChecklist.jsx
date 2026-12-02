/** @file Explains every submission blocker next to the action; the backend remains authoritative. */
import { useI18n } from '../i18n/I18nProvider.jsx';
export function submissionBlockers({
  boat,
  admin,
  ownerVerified,
  declaration,
  busy,
  documentIssues,
}) {
  return [
    ...(busy ? [{ id: 'busy', message: 'Wait for the current action to finish.' }] : []),
    ...(boat.registrationStage === 'basic'
      ? [
          {
            id: 'details',
            message: 'Save complete registration details before submitting for review.',
            target: 'registration-details',
          },
        ]
      : []),
    ...((!admin && !ownerVerified) ||
    (admin && boat.ownerVerification?.registrationEligible === false)
      ? [
          {
            id: 'contacts',
            message: 'The owner must verify email and mobile before this boat can be submitted.',
            target: 'owner-contact-status',
          },
        ]
      : []),
    ...(!declaration
      ? [
          {
            id: 'declaration',
            message: admin
              ? 'Accept the admin submission declaration below. Saving changes clears it, so accept it after the last change.'
              : 'Tick the authorization declaration to submit.',
            target: 'boat-authority-declaration',
          },
        ]
      : []),
    ...documentIssues.map((issue) => ({
      id: issue.id,
      document: issue.label,
      target: 'boat-documents-' + boat.id,
      message:
        issue.reason === 'missing'
          ? 'Missing: {{document}}'
          : issue.reason === 'metadata'
            ? 'Scan the file, then save its number, issuer and dates in document review: {{document}}'
            : issue.reason === 'scan'
              ? 'Safety scan required: {{document}}'
              : 'Check expiry: {{document}}',
    })),
  ];
}
export default function BoatSubmissionChecklist({ blockers }) {
  const { t } = useI18n();
  return (
    <div
      id="submission-blockers"
      className={blockers.length ? 'submission-blockers' : 'approval-notice'}
      role="status"
      aria-live="polite"
    >
      <strong>
        {t(
          blockers.length ? 'Submission is blocked by:' : 'All submission requirements are ready.',
        )}
      </strong>
      {blockers.length > 0 && (
        <ul>
          {blockers.map((blocker) => (
            <li key={blocker.id}>
              {blocker.target ? (
                <a
                  href={'#' + blocker.target}
                  onClick={() => {
                    const element = document.getElementById(blocker.target);
                    if (element?.tagName === 'DETAILS') element.open = true;
                  }}
                >
                  {t(blocker.message, { document: t(blocker.document || '') })}
                </a>
              ) : (
                t(blocker.message)
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
