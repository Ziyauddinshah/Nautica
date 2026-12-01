/** @file Owner-requested assistance enables audited admin completion, never automatic activation. */
import { useState } from 'react';
import { assistanceReasons } from '../domain/fleet.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
export default function RegistrationAssistance({ boat, admin, busy, onRequest }) {
  const { t } = useI18n(),
    [reason, setReason] = useState(assistanceReasons[0]),
    [notes, setNotes] = useState('');
  return (
    <section className="aftercare-panel" aria-label={t('Registration assistance')}>
      <h3>{t('Registration assistance')}</h3>
      {boat.assistance?.status === 'requested' ? (
        <>
          <p role="status">
            {t('Verification pending — our team will help you activate your boat.')}
          </p>
          <p>{t(boat.assistance.reason)}</p>
          {boat.assistance.notes && <p>{boat.assistance.notes}</p>}
          {admin && boat.ownerContact && (
            <dl>
              <div>
                <dt>{t('Owner / operator legal name')}</dt>
                <dd>{boat.ownerContact.name}</dd>
              </div>
              <div>
                <dt>{t('Email')}</dt>
                <dd>{boat.ownerContact.email}</dd>
              </div>
              <div>
                <dt>{t('Phone')}</dt>
                <dd>{boat.ownerContact.phone}</dd>
              </div>
            </dl>
          )}
          {admin && (
            <p>
              {t(
                'The owner requested help. You may complete details and upload available documents on their behalf. A different admin must approve the boat.',
              )}
            </p>
          )}
        </>
      ) : boat.status === 'approved' ? (
        <p>{t('This boat has completed admin approval.')}</p>
      ) : admin ? (
        <p>
          {t(
            'Owners can request assistance from their registration portal before an admin edits on their behalf.',
          )}
        </p>
      ) : (
        ['draft', 'rejected'].includes(boat.status) && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onRequest({ reason, notes });
            }}
          >
            <p>
              {t(
                'Missing documents? Save what you have and ask our team for help. No documents are required to request assistance.',
              )}
            </p>
            <label>
              {t('Help needed')}
              <select
                disabled={busy}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              >
                {assistanceReasons.map((item) => (
                  <option key={item} value={item}>
                    {t(item)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Notes for our team (optional)')}
              <textarea
                disabled={busy}
                maxLength={1000}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </label>
            <button disabled={busy}>{t('Request admin assistance')}</button>
          </form>
        )
      )}
    </section>
  );
}
