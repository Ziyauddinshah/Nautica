/** @file Owners propose presentation changes while the reviewed listing and existing trips remain active. */
import { useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import ListingPhotoUpload from './ListingPhotoUpload.jsx';
import ScanStatus from './ScanStatus.jsx';
export default function OwnerListingEditor({ boat, admin, busy, onAction, base }) {
  const { t } = useI18n();
  const pending = boat.pendingListing;
  const [notes, setNotes] = useState(''),
    [verified, setVerified] = useState(false);
  const save = (photo) => onAction('listing', { photo });
  return (
    <section
      className="aftercare-panel listing-editor"
      aria-labelledby={'listing-editor-' + boat.id}
    >
      <h3 id={'listing-editor-' + boat.id}>{t('Submit boat photo for review')}</h3>
      <p>
        {t(
          'Owners may submit boat photos and replacements for expired documents only. Photos become public only after admin verification and approval.',
        )}
      </p>
      {!pending && boat.listingReview && (
        <p role="status">
          {t(
            boat.listingReview.status === 'approved'
              ? 'Listing changes approved'
              : 'Listing changes rejected',
          )}
          : {boat.listingReview.notes}
        </p>
      )}
      {pending && (
        <p className="demo-note" role="status">
          {t('Listing changes awaiting review')}
        </p>
      )}
      {!admin && <ListingPhotoUpload boat={boat} disabled={busy} onUpload={save} />}
      {pending?.hasPhoto && (
        <p>
          {t('Proposed photo')}: <ScanStatus status={pending.photoScanStatus} />
        </p>
      )}
      {pending?.hasPhoto && pending.photoScanStatus === 'clean' && (
        <img
          className="review-photo"
          src={`${base}/${boat.id}/photos?pending=1&revision=${boat.revision}`}
          alt={pending.photoAlt}
        />
      )}
      {admin && pending && (
        <>
          {pending.hasPhoto && (
            <button
              className="outline"
              disabled={busy || pending.photoScanStatus === 'clean'}
              onClick={() => onAction('listing-scan', {})}
            >
              {t('Scan proposed photo')}
            </button>
          )}
          <label>
            {t('Review notes')}
            <textarea
              value={notes}
              maxLength={2000}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
          <label className="policy-consent">
            <input
              type="checkbox"
              checked={verified}
              onChange={(event) => setVerified(event.target.checked)}
            />
            {t('I verified this photo shows the correct boat and contains no private information.')}
          </label>
          <div className="listing-review-actions">
            <button
              className="primary"
              disabled={
                busy ||
                !verified ||
                !pending.hasPhoto ||
                boat.status !== 'approved' ||
                notes.trim().length < 10 ||
                (pending.hasPhoto && pending.photoScanStatus !== 'clean')
              }
              onClick={() => onAction('listing-review', { action: 'approve', notes, verified })}
            >
              {t('Publish listing changes')}
            </button>
            <button
              className="outline"
              disabled={busy || notes.trim().length < 10}
              onClick={() => onAction('listing-review', { action: 'reject', notes })}
            >
              {t('Reject listing changes')}
            </button>
          </div>
        </>
      )}
      {!admin && (
        <p>
          {t(
            'Only expired certificates can be replaced below. Contact an admin to change other boat information.',
          )}
        </p>
      )}
    </section>
  );
}
