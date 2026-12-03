/** @file Central admin workspace for owner registration and ongoing access decisions. */
import { useEffect, useRef, useState } from 'react';
import { request } from '../lib/api.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
const ownerStatuses = [
  ['pending', 'Pending registration requests'],
  ['approved', 'Approved / active'],
  ['suspended', 'Suspended / deactivated'],
  ['rejected', 'Rejected'],
  ['deleted', 'Deleted / archived'],
  ['applicant', 'Legacy owner registrations'],
  ['all', 'All boat owners'],
];
export default function AdminOwnerApplications({
  refresh = 0,
  onExpired = () => {},
  initialStatus = 'pending',
  heading = 'Boat owner operations',
}) {
  const { t } = useI18n();
  const reviewRef = useRef(null);
  const [data, setData] = useState(null),
    [status, setStatus] = useState(initialStatus),
    [offset, setOffset] = useState(0),
    [revision, setRevision] = useState(0),
    [selected, setSelected] = useState(null),
    [reason, setReason] = useState(''),
    [confirmId, setConfirmId] = useState(''),
    [verified, setVerified] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  useEffect(() => {
    setSelected(null);
    setReason('');
    setVerified(false);
    setConfirmId('');
    setNotice('');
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
  useEffect(() => {
    if (selected) reviewRef.current?.focus();
  }, [selected?.id]);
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
      setNotice(
        action === 'activate'
          ? 'Owner access activated.'
          : action === 'deactivate'
            ? 'Owner access deactivated.'
            : action === 'delete'
              ? 'Owner and boats archived.'
              : action === 'approve'
                ? 'Owner registration approved.'
                : 'Owner registration rejected.',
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
    <section
      className="admin-detail owner-operations"
      id="boat-owner-operations"
      aria-labelledby="owner-operations-heading"
    >
      <span id="owner-applications" />
      <h2 id="owner-operations-heading">{t(heading)}</h2>
      <p>
        {t(
          'Manage owner registration requests and ongoing access. Approved owners are active; suspended owners are deactivated. Boat approvals remain separate.',
        )}
      </p>
      <div className="owner-status-filters" role="group" aria-label={t('Owner status filters')}>
        {ownerStatuses.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={status === value ? 'primary' : 'outline'}
            aria-pressed={status === value}
            disabled={busy}
            onClick={() => {
              setStatus(value);
              setOffset(0);
            }}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <button
        className="outline"
        disabled={busy}
        onClick={() => {
          setSelected(null);
          setReason('');
          setVerified(false);
          setRevision((value) => value + 1);
        }}
      >
        {t('Refresh owner operations')}
      </button>
      {notice && <p role="status">{t(notice)}</p>}
      {error && (
        <p role="alert" className="error">
          {t(error)}
        </p>
      )}
      {!data ? (
        !error && <p role="status">{t('Loading…')}</p>
      ) : (
        <>
          <p>
            {t(ownerStatuses.find(([value]) => value === status)[1])}: {data.total}
          </p>
          {data.applications.length === 0 && <p>{t('No owners in this status.')}</p>}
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
                {application.application?.decisionReason && (
                  <p>
                    {t('Last decision')}: {application.application.decisionReason}
                  </p>
                )}
                <button
                  disabled={busy}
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
              disabled={busy || !offset}
              onClick={() => setOffset((value) => Math.max(0, value - 50))}
            >
              {t('Previous')}
            </button>
            <span>
              {t('Page')} {Math.floor(offset / 50) + 1}
            </span>
            <button
              disabled={busy || offset + 50 >= data.total}
              onClick={() => setOffset((value) => value + 50)}
            >
              {t('Next')}
            </button>
          </div>
        </>
      )}
      {selected && (
        <section
          ref={reviewRef}
          tabIndex={-1}
          className="owner-operation-review"
          aria-label={t('Owner access decision')}
        >
          <h3>
            {t('Review owner application')}: {selected.name}
          </h3>
          <p>
            {t('Owner ID')}: {selected.id} · {t('Status')}: <strong>{t(selected.status)}</strong>
          </p>
          {selected.application?.decisionReason && (
            <p>
              {t('Last decision')}: {selected.application.decisionReason}
            </p>
          )}
          {selected.status === 'deleted' && (
            <p>{t('Archived owner access cannot be activated. Customer history is retained.')}</p>
          )}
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
    </section>
  );
}
