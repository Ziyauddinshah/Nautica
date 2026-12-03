/** @file Authenticated admin decisions on owner accounts; boat approval remains a separate workflow. */
import { useEffect, useState } from 'react';
import { request } from '../lib/api.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
export default function AdminOwnerApplications({ refresh = 0, onExpired = () => {} }) {
  const { t } = useI18n();
  const [data, setData] = useState(null),
    [status, setStatus] = useState('pending'),
    [offset, setOffset] = useState(0),
    [revision, setRevision] = useState(0),
    [selected, setSelected] = useState(null),
    [reason, setReason] = useState(''),
    [confirmId, setConfirmId] = useState(''),
    [verified, setVerified] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    setSelected(null);
    setReason('');
    setVerified(false);
  }, [status, offset]);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    request('/api/admin/owner-applications?' + new URLSearchParams({ status, offset }), {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted)
          setData({ applications: result.applications || [], total: result.total || 0 });
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          if (e.status === 401) onExpired();
        }
      });
    return () => controller.abort();
  }, [status, offset, revision, refresh]);
  async function act(action) {
    setBusy(true);
    setError('');
    try {
      await request(
        '/api/admin/owner-applications/' + encodeURIComponent(selected.id) + '/review',
        {
          method: 'POST',
          body: { action, revision: selected.revision, reason, verified, confirmId },
        },
      );
      setSelected(null);
      setReason('');
      setVerified(false);
      setRevision((value) => value + 1);
    } catch (e) {
      setError(e.message);
      if (e.status === 401) onExpired();
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="admin-detail" id="owner-applications">
      <summary>{t('Owner application approvals')}</summary>
      <p>
        {t(
          'Approve the person separately from their boats. Reject an application or suspend owner access without disabling customer bookings.',
        )}
      </p>
      <label className="field">
        {t('Owner application status')}
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setOffset(0);
          }}
        >
          {['pending', 'approved', 'rejected', 'suspended', 'deleted', 'all'].map((value) => (
            <option key={value} value={value}>
              {t(value)}
            </option>
          ))}
        </select>
      </label>
      <button
        className="outline"
        onClick={() => {
          setSelected(null);
          setReason('');
          setVerified(false);
          setRevision((value) => value + 1);
        }}
      >
        {t('Refresh applications')}
      </button>
      {error && (
        <p role="alert" className="error">
          {t(error)}
        </p>
      )}
      {!data ? (
        <p role="status">{t('Loading…')}</p>
      ) : (
        <>
          <p>
            {data.total} {t('owner applications')}
          </p>
          <div className="admin-fleet-queue">
            {data.applications.map((application) => (
              <article className="account-booking" key={application.id}>
                <h3>{application.name}</h3>
                <p>
                  {application.email} · {application.phone}
                </p>
                <p>
                  {application.application?.businessName} · {application.application?.operatingCity}
                </p>
                <p>
                  {t('Experience in years')}: {application.application?.experienceYears ?? '—'} ·{' '}
                  {t(application.status)}
                </p>
                <p>
                  {t('Email')}: {t(application.verification.email ? 'Verified' : 'Not verified')} ·{' '}
                  {t('Mobile')}: {t(application.verification.mobile ? 'Verified' : 'Not verified')}{' '}
                  · {t('Identity')}:{' '}
                  {t(application.verification.identity ? 'Verified' : 'Not verified')}
                </p>
                <button
                  className="outline"
                  onClick={() => {
                    setSelected(application);
                    setConfirmId('');
                    setReason('');
                    setVerified(false);
                  }}
                >
                  {t('Review owner application')}
                </button>
              </article>
            ))}
          </div>
          <div className="admin-pagination">
            <button
              disabled={!offset}
              onClick={() => setOffset((value) => Math.max(0, value - 50))}
            >
              {t('Previous')}
            </button>
            <span>
              {t('Page')} {Math.floor(offset / 50) + 1}
            </span>
            <button
              disabled={offset + 50 >= data.total}
              onClick={() => setOffset((value) => value + 50)}
            >
              {t('Next')}
            </button>
          </div>
        </>
      )}
      {selected && (
        <section>
          <h3>
            {t('Review owner application')}: {selected.name}
          </h3>
          <label className="field">
            {t('Decision reason')}
            <textarea
              required
              minLength={10}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <label className="policy-consent">
            <input
              type="checkbox"
              checked={verified}
              onChange={(event) => setVerified(event.target.checked)}
            />
            {t('I reviewed the application and its verified email, mobile and identity evidence.')}
          </label>
          {(!selected.verification.email ||
            !selected.verification.mobile ||
            !selected.verification.identity) && (
            <p>
              {t(
                'Approval requires verified email, mobile and identity. A manual checkbox cannot replace identity-provider verification.',
              )}
            </p>
          )}
          <button
            className="primary"
            disabled={
              busy ||
              reason.trim().length < 10 ||
              !verified ||
              !selected.verification.email ||
              !selected.verification.mobile ||
              !selected.verification.identity ||
              ['approved', 'deleted'].includes(selected.status)
            }
            onClick={() => act(selected.status === 'suspended' ? 'activate' : 'approve')}
          >
            {t(selected.status === 'suspended' ? 'Activate owner access' : 'Approve owner')}
          </button>
          <button
            className="outline"
            disabled={
              busy ||
              reason.trim().length < 10 ||
              !['pending', 'applicant'].includes(selected.status)
            }
            onClick={() => act('reject')}
          >
            {t('Reject owner application')}
          </button>
          <button
            className="outline"
            disabled={
              busy ||
              reason.trim().length < 10 ||
              !['approved', 'pending', 'applicant', 'rejected'].includes(selected.status)
            }
            onClick={() => act('deactivate')}
          >
            {t('Deactivate owner access')}
          </button>
          <p>
            {t(
              'Deleting owner access archives their boats. Customer login, bookings and payments remain available.',
            )}
          </p>
          <label className="field">
            {t('Type the ID to confirm deletion')}: {selected.id}
            <input
              autoComplete="off"
              value={confirmId}
              onChange={(e) => setConfirmId(e.target.value)}
            />
          </label>
          <button
            className="outline"
            disabled={
              busy ||
              reason.trim().length < 10 ||
              confirmId !== selected.id ||
              selected.status === 'deleted'
            }
            onClick={() => act('delete')}
          >
            {t('Delete owner access (archive)')}
          </button>
        </section>
      )}
    </details>
  );
}
