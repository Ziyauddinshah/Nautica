/** @file Private listing readiness feedback; authoritative eligibility remains on the server. */
import { registrationDocumentIssues } from '../domain/fleet.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
export default function BoatPublicationStatus({ boat, contactVerified }) {
  const { t } = useI18n();
  const issues = registrationDocumentIssues({ ...boat, requiresCleanScan: true });
  const photoPending = boat.photoScanStatus && boat.photoScanStatus !== 'clean';
  const blocked =
    boat.registrationStage === 'basic' ||
    boat.status !== 'approved' ||
    issues.length > 0 ||
    photoPending ||
    contactVerified === false;
  return (
    <section className="aftercare-panel" aria-label={t('Explore Boats visibility')}>
      <h3>{t('Explore Boats visibility')}</h3>
      <p>
        {t(
          blocked
            ? 'This boat is not ready to appear in Explore Boats.'
            : contactVerified === true
              ? 'Listing checks are complete. Refresh Explore Boats and check the selected filters.'
              : 'Document checks are complete. Reload boat details to confirm current owner verification.',
        )}
      </p>
      <ul>
        {boat.registrationStage === 'basic' && (
          <li>{t('Complete operating details with an admin before activation.')}</li>
        )}
        {boat.status !== 'approved' && (
          <li>{t('An independent admin must approve the boat before it appears publicly.')}</li>
        )}
        {contactVerified === false && (
          <li>{t('The owner must have verified email and a current verified mobile number.')}</li>
        )}
        {issues.map((issue) => (
          <li key={issue.id}>
            {t(
              issue.reason === 'missing'
                ? 'Missing document: {{document}}'
                : issue.reason === 'metadata'
                  ? 'Admin must complete document details: {{document}}'
                  : issue.reason === 'scan'
                    ? 'Safety scan required: {{document}}'
                    : 'Update validity dates: {{document}}',
              { document: t(issue.label) },
            )}
          </li>
        ))}
        {photoPending && <li>{t('The uploaded boat photo needs a clean safety scan.')}</li>}
      </ul>
      <p>
        {t(
          'Uploading files or submitting for review does not publish a boat. Safety checks and approval are still required.',
        )}
      </p>
    </section>
  );
}
