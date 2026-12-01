/** @file Admin completion of owner-uploaded certificate details after a clean scan. */
import { useState } from 'react';
import { boatDocumentTypes } from '../domain/fleet.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
export default function DocumentMetadataForm({ document, busy, onSave }) {
  const { t } = useI18n();
  const [fields, setFields] = useState({
    number: document.number || '',
    issuer: document.issuer || '',
    issuedOn: document.issuedOn || '',
    expiresOn: document.expiresOn || '',
  });
  const type = boatDocumentTypes.find((item) => item.id === document.category);
  return (
    <form
      className="fleet-details document-metadata-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ ...fields, documentId: document.id });
      }}
    >
      <h4>{t('Complete document details')}</h4>
      <p>
        {t(
          'Read the clean document and enter the real issuer, number and dates. Do not guess missing information.',
        )}
      </p>
      {Object.keys(fields).map((key) => (
        <label key={key}>
          {t(
            {
              number: 'Document number',
              issuer: 'Issuing authority',
              issuedOn: 'Issue date',
              expiresOn: 'Expiry date',
            }[key],
          )}
          <input
            disabled={busy || document.scanStatus !== 'clean'}
            required={key !== 'expiresOn' || type?.expiring}
            type={key.endsWith('On') ? 'date' : 'text'}
            minLength={key.endsWith('On') ? undefined : 2}
            maxLength={key === 'number' ? 100 : key === 'issuer' ? 160 : undefined}
            value={fields[key]}
            onChange={(event) => setFields({ ...fields, [key]: event.target.value })}
          />
        </label>
      ))}
      <button disabled={busy || document.scanStatus !== 'clean'}>
        {t('Save reviewed document details')}
      </button>
    </form>
  );
}
