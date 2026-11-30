import { readUpload } from '../lib/upload.js';
/** @file Owner photo upload with explicit public-sharing consent, separate from legal documents. */
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
export default function ListingPhotoUpload({ boat, onUpload, disabled }) {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { t } = useI18n(),
    [file, setFile] = useState(null),
    [alt, setAlt] = useState(''),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function upload() {
    if (!file || busy || disabled) return;
    setBusy(true);
    setError('');
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Use a JPEG or PNG boat photo up to 5 MB.');
      const data = await readUpload(file);
      if (!mounted.current) return;
      await onUpload({ mime: file.type, data, alt, consent });
      if (!mounted.current) return;
      setFile(null);
      setConsent(false);
    } catch (e) {
      if (mounted.current) setError(e.message);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <fieldset className="photo-upload" aria-busy={busy}>
      <legend>{t('Public boat photo')}</legend>
      <p>
        {t(
          'Upload a real boat photo without people, identity documents or private information. Metadata is removed. A new review is required.',
        )}
      </p>
      {boat.hasPhoto && (
        <p>{t('A listing photo is saved. It is public only while the boat is approved.')}</p>
      )}
      <label>
        {t('Choose boat photo')}
        <input
          type="file"
          accept="image/png,image/jpeg"
          disabled={busy || disabled}
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
      </label>
      <label>
        {t('Photo description for screen readers')}
        <input value={alt} maxLength={160} onChange={(e) => setAlt(e.target.value)} />
      </label>
      <label className="fleet-check">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        {t(
          'I have publishing rights and confirm this photo contains no personal or private information.',
        )}
      </label>
      <button
        type="button"
        className="outline"
        disabled={busy || disabled || !file || !consent || alt.trim().length < 5}
        onClick={upload}
      >
        {t(busy ? 'Processing photo…' : 'Save photo for review')}
      </button>
      {error && <p role="alert">{t(error)}</p>}
    </fieldset>
  );
}
