/** @file MFA-protected payment ledger and existing refund operations; no browser-side settlement. */
import { useEffect, useState } from 'react';
import AdminSignIn from './AdminSignIn.jsx';
import RefundAdministration from './RefundAdministration.jsx';
import DisplayPreferences from './DisplayPreferences.jsx';
import useBackgroundRefresh from '../hooks/useBackgroundRefresh.js';
import { request } from '../lib/api.js';
import { money } from '../domain/booking.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
const filters = [
  ['all', 'All payment records'],
  ['received', 'Payments received'],
  ['pending', 'Pending payments'],
  ['failed', 'Failed / expired payments'],
  ['failure-events', 'Provider failure events'],
  ['uncertain', 'Uncertain payments'],
  ['refunds', 'Refund-related payments'],
  ['demo', 'Demo payments'],
  ['refund-operations', 'Refund operations'],
];
export default function AdminPaymentsPage() {
  const { t, locale } = useI18n();
  const [session, setSession] = useState(undefined),
    [status, setStatus] = useState('all'),
    [offset, setOffset] = useState(0),
    [data, setData] = useState(null),
    [attention, setAttention] = useState([]),
    [refresh, setRefresh] = useState(0),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const background = useBackgroundRefresh(Boolean(session));
  useEffect(() => {
    const controller = new AbortController();
    request('/api/admin/session', { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setSession(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSession(null);
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    setData(null);
    setAttention([]);
    setError('');
    if (!session) return;
    const controller = new AbortController();
    request(
      status === 'refund-operations'
        ? '/api/admin/payment-attention'
        : status === 'failure-events'
          ? '/api/admin/payment-failures?' + new URLSearchParams({ offset })
          : '/api/admin/payment-records?' + new URLSearchParams({ status, offset }),
      { signal: controller.signal },
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        if (status === 'refund-operations') setAttention(result.payments || []);
        setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          if (e.status === 401) setSession(null);
        }
      });
    return () => controller.abort();
  }, [session, status, offset, refresh, background]);
  async function logout() {
    setBusy(true);
    setError('');
    try {
      await request('/api/admin/logout', { method: 'POST', body: {} });
      setSession(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="header">
        <a className="brand" href="/">
          ⚓ Nautica.
        </a>
        <DisplayPreferences />
        <nav aria-label={t('Admin navigation')}>
          <a href="/admin">{t('Booking administration')}</a>
          <a href="/admin/activity">{t('Activity log')}</a>
          <a href="/admin/health">{t('Service health')}</a>
          <a href="/admin/payments" aria-current="page">
            {t('Payment operations')}
          </a>
          <a href="/admin/owners">{t('Boat owner operations')}</a>
          <a href="/admin/fleet">{t('Fleet operations')}</a>
          <a href="/admin/operations">{t('Operational alerts')}</a>
        </nav>
      </header>
      <main className="admin-main">
        <h1>{t('Payment operations')}</h1>
        {session === undefined ? (
          <p role="status">{t('Loading…')}</p>
        ) : !session ? (
          <AdminSignIn onSuccess={setSession} />
        ) : (
          <>
            <p>
              {t(
                'Review payment attempts, receipts and refunds. Pending and demo records are not real receipts. Only provider evidence confirms payment or refund success.',
              )}
            </p>
            <button disabled={busy} onClick={logout}>
              {t('Sign out')}
            </button>
            <div className="owner-status-filters" role="group" aria-label={t('Payment filters')}>
              {filters.map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={status === value}
                  className={status === value ? 'primary' : 'outline'}
                  onClick={() => {
                    setStatus(value);
                    setOffset(0);
                  }}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            <button className="outline" onClick={() => setRefresh((v) => v + 1)}>
              {t('Refresh payments')}
            </button>
            {error && (
              <p role="alert" className="error">
                {t(error)}
              </p>
            )}
            {!data && !error && <p role="status">{t('Loading…')}</p>}
            {status === 'refund-operations' ? (
              <>
                <p>
                  {t(
                    'Review booking cancellation requests in Booking administration. Approved refunds and unbooked captured payments are handled here.',
                  )}
                </p>
                <RefundAdministration
                  key={session.username}
                  attention={attention}
                  refresh={refresh + background}
                  onChanged={() => setRefresh((v) => v + 1)}
                  onExpired={() => setSession(null)}
                />
              </>
            ) : (
              data && (
                <section aria-label={t('Payment records')}>
                  <p>
                    {t('Matching payment records')}: {data.total}
                  </p>
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <caption>{t('Payment records')}</caption>
                      <thead>
                        <tr>
                          {[
                            'Reference / date',
                            'Booking',
                            'Vessel',
                            'Method',
                            'Status',
                            'Amount',
                          ].map((label) => (
                            <th key={label} scope="col">
                              {t(label)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(data.payments || []).map((payment) => (
                          <tr key={payment.id}>
                            <td>
                              {payment.reference || t('Awaiting reference')}
                              <small>{payment.id}</small>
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
                              {t(payment.checkoutExpired ? 'Checkout expired' : payment.status)}
                            </td>
                            <td>{money(payment.amount, 'INR', locale)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!data.payments?.length && <p>{t('No matching payment records.')}</p>}
                  <div className="admin-pagination">
                    <button
                      disabled={!offset}
                      onClick={() => setOffset((v) => Math.max(0, v - 50))}
                    >
                      {t('Previous')}
                    </button>
                    <span>
                      {t('Page')} {Math.floor(offset / 50) + 1}
                    </span>
                    <button
                      disabled={offset + 50 >= data.total}
                      onClick={() => setOffset((v) => v + 50)}
                    >
                      {t('Next')}
                    </button>
                  </div>
                </section>
              )
            )}
          </>
        )}
      </main>
    </>
  );
}
