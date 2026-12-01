/** @file Distinct admin work queues with database counts and paginated fleet/payment records. */
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { request } from '../lib/api.js';
import { money } from '../domain/booking.js';
const queues = [
  ['new', 'New bookings', 'Created in the last 24 hours', 'newBookings', '◷'],
  [
    'refunds',
    'Refund requests',
    'Cancellation review and unbooked payment refunds',
    'refundRequests',
    '↩',
  ],
  [
    'fleet',
    'Fleet approval requests',
    'Boats and listing changes awaiting review',
    'fleetApprovals',
    '⚓',
  ],
  ['payments', 'Payments received', 'Real receipts; demo payments excluded', 'receipts', '₹'],
];
export default function AdminActivity({ view, onView, refresh, onExpired }) {
  const { t, locale } = useI18n();
  const [counts, setCounts] = useState(null),
    [countError, setCountError] = useState('');
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false),
    [offset, setOffset] = useState(0),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    request('/api/admin/activity', { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setCounts(result);
          setCountError('');
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setCountError(e.message);
          if (e.status === 401) onExpired();
        }
      });
    return () => controller.abort();
  }, [refresh, retry]);
  useEffect(() => {
    setOffset(0);
    setData(null);
  }, [view]);
  useEffect(() => {
    if (!['fleet', 'payments'].includes(view)) return;
    const controller = new AbortController();
    setLoading(true);
    setData(null);
    setError('');
    request(
      (view === 'fleet' ? '/api/admin/fleet?status=pending&' : '/api/admin/payments?') +
        new URLSearchParams({ offset }),
      { signal: controller.signal },
    )
      .then((result) => {
        if (!controller.signal.aborted) setData({ ...result, view });
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          if (e.status === 401) onExpired();
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [view, offset, refresh, retry]);
  const current = data?.view === view ? data : null;
  return (
    <>
      <nav className="admin-queues" aria-label={t('Admin work queues')}>
        {queues.map(([id, label, help, count, icon]) => (
          <button
            type="button"
            className={`admin-queue queue-${id} ${view === id ? 'selected' : ''}`}
            key={id}
            aria-pressed={view === id}
            onClick={() => onView(id)}
          >
            <span className="queue-icon" aria-hidden="true">
              {icon}
            </span>
            <span>
              <strong>{t(label)}</strong>
              <small>{t(help)}</small>
            </span>
            <b>{countError ? '—' : (counts?.[count] ?? '…')}</b>
          </button>
        ))}
      </nav>
      {countError && (
        <p role="status">
          {t('Queue counts are unavailable.')}{' '}
          <button className="outline" onClick={() => setRetry((v) => v + 1)}>
            {t('Try again')}
          </button>
        </p>
      )}
      <button
        className="outline"
        aria-pressed={view === 'bookings'}
        onClick={() => onView('bookings')}
      >
        {t('All bookings')}
      </button>
      {['fleet', 'payments'].includes(view) && (
        <section className="admin-detail" aria-busy={loading} aria-labelledby="activity-title">
          <h2 id="activity-title">
            {t(view === 'fleet' ? 'Fleet approval requests' : 'Payments received')}
          </h2>
          <p>
            {t(
              view === 'fleet'
                ? 'Boats and listing changes awaiting review'
                : 'Amounts are gross receipts in INR, not net revenue. Refund status is shown separately; demo payments are excluded.',
            )}
          </p>
          {loading && <p role="status">{t('Loading…')}</p>}
          {error && (
            <p role="alert" className="error">
              {t(error)}{' '}
              <button className="outline" onClick={() => setRetry((v) => v + 1)}>
                {t('Try again')}
              </button>
            </p>
          )}
          {view === 'fleet' && (
            <div className="admin-fleet-queue">
              {(current?.boats || []).map((boat) => (
                <article className="account-booking" key={boat.id}>
                  <span className="booking-status">{t('Awaiting approval')}</span>
                  <h3>{boat.details.name}</h3>
                  <p>
                    {boat.details.pier} · {boat.id}
                  </p>
                  <a className="primary" href={`/admin/fleet?boat=${encodeURIComponent(boat.id)}`}>
                    {t('Review boat')}
                  </a>
                </article>
              ))}
            </div>
          )}
          {view === 'payments' && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <caption>{t('Received payment records')}</caption>
                <thead>
                  <tr>
                    {['Reference / date', 'Booking', 'Vessel', 'Method', 'Status', 'Amount'].map(
                      (title) => (
                        <th scope="col" key={title}>
                          {t(title)}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {(current?.payments || []).map((payment) => (
                    <tr key={payment.id}>
                      <td>
                        {payment.reference || t('Awaiting reference')}
                        <small>
                          {payment.createdAt
                            ? new Date(payment.createdAt).toLocaleString(
                                locale === 'hi' ? 'hi-IN' : 'en-IN',
                              )
                            : t('Date unavailable')}
                        </small>
                      </td>
                      <td>{payment.bookingId || t('No confirmed booking')}</td>
                      <td>
                        {payment.boat?.name || '—'}
                        <small>{payment.boat?.pier}</small>
                      </td>
                      <td>{payment.method}</td>
                      <td>
                        <span className="booking-status">{t(payment.status)}</span>
                      </td>
                      <td>{money(payment.amount, 'INR', locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!loading &&
            !error &&
            current &&
            !(view === 'fleet' ? current.boats : current.payments)?.length && (
              <p className="empty">
                {t(
                  view === 'fleet'
                    ? 'No boats awaiting approval.'
                    : 'No real payments received yet.',
                )}
              </p>
            )}
          {current && !error && (
            <div className="admin-pagination">
              <button
                className="outline"
                disabled={loading || offset === 0}
                onClick={() => setOffset((v) => Math.max(0, v - 50))}
              >
                {t('Previous')}
              </button>
              <span>
                {t('Page')} {Math.floor(offset / 50) + 1} · {current.total}
              </span>
              <button
                className="outline"
                disabled={loading || offset + 50 >= current.total}
                onClick={() => setOffset((v) => v + 50)}
              >
                {t('Next')}
              </button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
