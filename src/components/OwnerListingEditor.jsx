/** @file Owners propose presentation changes while the reviewed listing and existing trips remain active. */
import { useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { listingFields, listingTextFields } from '../domain/listing-fields.js';
import AmenityPicker from './AmenityPicker.jsx';
import ListingPhotoUpload from './ListingPhotoUpload.jsx';
import ScanStatus from './ScanStatus.jsx';
const labels = {
  description: 'Public description',
  boardingInstructions: 'Boarding instructions',
  accessibilityNotes: 'Accessibility notes',
  safetyNotes: 'Safety notes',
  descriptionHi: 'Hindi description',
  boardingInstructionsHi: 'Hindi boarding instructions',
  accessibilityNotesHi: 'Hindi accessibility notes',
  safetyNotesHi: 'Hindi safety notes',
};
export default function OwnerListingEditor({ boat, admin, busy, onAction, base }) {
  const { t } = useI18n();
  const pending = boat.pendingListing;
  const [details, setDetails] = useState({ ...boat.details, ...pending?.details }),
    [notes, setNotes] = useState('');
  const save = (photo) =>
    onAction('listing', {
      details: Object.fromEntries(
        listingFields.map((key) => [key, details[key] ?? (key === 'amenities' ? [] : '')]),
      ),
      ...(photo ? { photo } : {}),
    });
  return (
    <section
      className="aftercare-panel listing-editor"
      aria-labelledby={'listing-editor-' + boat.id}
    >
      <h3 id={'listing-editor-' + boat.id}>{t('Update customer-facing listing')}</h3>
      <p>
        {t(
          'Update your photo, description, amenities and boarding information without taking the current listing offline. Changes become public after admin review.',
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
      {!admin && (
        <>
          <div className="fleet-details">
            {listingTextFields.map((key) => (
              <label key={key}>
                {t(labels[key])}
                <textarea
                  value={details[key] || ''}
                  maxLength={key.startsWith('description') ? 1500 : 600}
                  onChange={(event) =>
                    setDetails((previous) => ({ ...previous, [key]: event.target.value }))
                  }
                  disabled={busy}
                />
              </label>
            ))}
          </div>
          <AmenityPicker
            value={details.amenities || []}
            disabled={busy}
            onChange={(amenities) => setDetails((previous) => ({ ...previous, amenities }))}
          />
          <button className="primary" disabled={busy} onClick={() => save()}>
            {t('Send listing changes for review')}
          </button>
          <ListingPhotoUpload boat={boat} disabled={busy} onUpload={save} />
        </>
      )}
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
          <h4>{t('Proposed public details')}</h4>
          <dl>
            {listingTextFields.map((key) => (
              <div key={key}>
                <dt>{t(labels[key])}</dt>
                <dd>{pending.details[key] || '—'}</dd>
              </div>
            ))}
            <dt>{t('Amenities')}</dt>
            <dd>{(pending.details.amenities || []).join(', ') || '—'}</dd>
          </dl>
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
          <div className="listing-review-actions">
            <button
              className="primary"
              disabled={
                busy ||
                notes.trim().length < 10 ||
                (pending.hasPhoto && pending.photoScanStatus !== 'clean')
              }
              onClick={() => onAction('listing-review', { action: 'approve', notes })}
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
            'Use the document renewal section below to replace certificates. Pricing, capacity and registration identity require the full registration review.',
          )}
        </p>
      )}
    </section>
  );
}
