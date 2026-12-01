import DocumentMetadataForm from './DocumentMetadataForm.jsx';
import ScanStatus from './ScanStatus.jsx';
/** @file Admin document inventory for manual review; file access remains enforced by the server. */
import { boatDocumentTypes } from '../domain/fleet.js';
import { useI18n } from '../i18n/I18nProvider.jsx';

export default function AdminBoatDocuments({
  boat,
  canComplete = false,
  busy = false,
  onComplete,
}) {
  const { t, locale } = useI18n();
  const value = (text) => text || t('Not recorded');
  function documentCard(document, stage) {
    return (
      <article key={document.id + stage} className="aftercare-panel">
        <p>
          <strong>{t(stage)}</strong>
        </p>
        <dl>
          {[
            ['Document number', document.number],
            ['Issuing authority', document.issuer],
            ['Issue date', document.issuedOn],
            ['Expiry date', document.expiresOn || t('No expiry recorded')],
            ['File type', document.mime],
            [
              'File size',
              Number.isFinite(document.size)
                ? new Intl.NumberFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', {
                    maximumFractionDigits: 1,
                  }).format(document.size / 1024) + ' KB'
                : null,
            ],
            ['Safety scan status', <ScanStatus status={document.scanStatus} />],
            ['Last safety scan', document.scannedAt],
          ].map(([label, text]) => (
            <div key={label}>
              <dt>{t(label)}</dt>
              <dd>{value(text)}</dd>
            </div>
          ))}
        </dl>
        {document.scanStatus === 'clean' ? (
          <a
            className="outline document-review-link"
            href={`/api/admin/fleet/${boat.id}/documents/${document.id}`}
          >
            {t('Review document manually')}
          </a>
        ) : (
          <p>
            {t('File access is pending its safety check. Document details can be reviewed now.')}
          </p>
        )}
        {document.metadataPending && <p>{t('Document details are pending admin review.')}</p>}
        {document.metadataPending && canComplete && onComplete && (
          <DocumentMetadataForm
            key={document.id}
            document={document}
            busy={busy}
            onSave={onComplete}
          />
        )}
      </article>
    );
  }
  return (
    <section
      className="aftercare-panel"
      id={'admin-documents-' + boat.id}
      tabIndex={-1}
      aria-label={t('All boat documents')}
    >
      <h3>{t('All boat documents')}</h3>
      <p>
        {t(
          'Check the issuer, document details and validity manually. A safety scan does not verify authenticity or legal approval.',
        )}
      </p>
      {boatDocumentTypes.map((type) => {
        const current = boat.documents?.[type.id],
          replacement = boat.pendingDocuments?.[type.id];
        return (
          <section key={type.id}>
            <h4>{t(type.label)}</h4>
            {current ? documentCard(current, 'Current document') : <p>{t('Missing')}</p>}
            {replacement && documentCard(replacement, 'Replacement awaiting review')}
          </section>
        );
      })}
    </section>
  );
}
