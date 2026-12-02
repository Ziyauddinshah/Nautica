/** @file Admin-only fleet suspension and archival controls; the server checks obligations and revisions. */
import { useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
export default function AdminBoatLifecycle({ boat, busy, onAction }) {
  const { t } = useI18n();
  const [notes, setNotes] = useState(''),
    [confirmId, setConfirmId] = useState('');
  if (boat.status === 'deleted')
    return <p>{t('Archived boat. Booking and payment history is preserved.')}</p>;
  return (
    <details className="aftercare-panel">
      <summary>{t('Suspend or delete boat')}</summary>
      <p>
        {t(
          'Suspension stops new bookings. Deletion archives the boat and preserves history. Resolve active journeys and payments first.',
        )}
      </p>
      <label className="field">
        {t('Decision reason')}
        <textarea
          value={notes}
          minLength={10}
          maxLength={2000}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      <button
        className="outline"
        disabled={busy || notes.trim().length < 10 || boat.status === 'suspended'}
        onClick={() => onAction({ action: 'suspend', notes })}
      >
        {t('Suspend boat')}
      </button>
      <label className="field">
        {t('Type the ID to confirm deletion')}: {boat.id}
        <input
          value={confirmId}
          onChange={(e) => setConfirmId(e.target.value)}
          autoComplete="off"
        />
      </label>
      <button
        className="outline"
        disabled={busy || notes.trim().length < 10 || confirmId !== boat.id}
        onClick={() => onAction({ action: 'delete', notes, confirmId })}
      >
        {t('Delete boat (archive)')}
      </button>
    </details>
  );
}
