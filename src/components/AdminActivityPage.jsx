/** @file Central admin audit viewer: filtered records only, without raw payloads or credentials. */
import { useEffect, useState } from 'react';
import AdminSignIn from './AdminSignIn.jsx';
import DisplayPreferences from './DisplayPreferences.jsx';
import { request } from '../lib/api.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
const categories = [
  'all',
  'account',
  'booking',
  'payment',
  'refund',
  'fleet',
  'owner',
  'security',
  'operations',
  'delivery',
  'report',
];
export default function AdminActivityPage() {
  const { t, locale } = useI18n();
  const [session, setSession] = useState(undefined),
    [data, setData] = useState(null),
    [error, setError] = useState(''),
    [refresh, setRefresh] = useState(0),
    [offset, setOffset] = useState(0),
    [filters, setFilters] = useState({ category: 'all', outcome: 'all', q: '', from: '', to: '' }),
    [draft, setDraft] = useState({ category: 'all', outcome: 'all', q: '', from: '', to: '' });
  useEffect(() => {
    const controller = new AbortController();
    request('/api/admin/session', { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setSession(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSession(null);
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    setData(null);
    setError('');
    if (!session) return;
    const controller = new AbortController();
    request('/api/admin/activity-events?' + new URLSearchParams({ ...filters, offset }), {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          if (e.status === 401) setSession(null);
        }
      });
    return () => controller.abort();
  }, [session, filters, offset, refresh]);
  async function logout() {
    try {
      await request('/api/admin/logout', { method: 'POST', body: {} });
      setSession(null);
    } catch (e) {
      setError(e.message);
    }
  }
  const field = (key, value) => setDraft((old) => ({ ...old, [key]: value }));
  const date = (value) =>
    value
      ? new Date(value).toLocaleString(locale === 'hi' ? 'hi-IN' : 'en-IN', {
          timeZone: 'Asia/Kolkata',
        })
      : '—';
  return (
    <>
      <header className="header">
        <a className="brand" href="/">
          ⚓ Nautica.
        </a>
        <DisplayPreferences />
        <nav aria-label={t('Admin navigation')}>
          <a href="/admin">{t('Booking administration')}</a>
          <a href="/admin/activity" aria-current="page">
            {t('Activity log')}
          </a>
          <a href="/admin/owners">{t('Boat owner operations')}</a>
          <a href="/admin/fleet">{t('Fleet operations')}</a>
          <a href="/admin/payments">{t('Payment operations')}</a>
          <a href="/admin/health">{t('Service health')}</a>
        </nav>
      </header>
      <main className="admin-main">
        <h1>{t('Activity log')}</h1>
        {session === undefined ? (
          <p role="status">{t('Loading…')}</p>
        ) : !session ? (
          <AdminSignIn onSuccess={setSession} />
        ) : (
          <>
            <p>
              {t(
                'Review business events and report access across all servers. Request outcomes describe HTTP responses; recorded business events describe committed actions. An unfinished request may still have committed: review related business records before retrying.',
              )}
            </p>
            <button onClick={logout}>{t('Sign out')}</button>
            <form
              className="admin-filters"
              onSubmit={(event) => {
                event.preventDefault();
                setOffset(0);
                setFilters({ ...draft });
              }}
            >
              <label className="field">
                {t('Activity category')}
                <select value={draft.category} onChange={(e) => field('category', e.target.value)}>
                  {categories.map((value) => (
                    <option key={value} value={value}>
                      {t(value)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                {t('Activity outcome')}
                <select value={draft.outcome} onChange={(e) => field('outcome', e.target.value)}>
                  {['all', 'recorded', 'started', 'succeeded', 'failed'].map((value) => (
                    <option key={value} value={value}>
                      {t(value === 'started' ? 'Unfinished request' : value)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                {t('Reference or action')}
                <input
                  maxLength={100}
                  value={draft.q}
                  onChange={(e) => field('q', e.target.value)}
                />
              </label>
              <label className="field">
                {t('From date')}
                <input
                  type="date"
                  value={draft.from}
                  onChange={(e) => field('from', e.target.value)}
                />
              </label>
              <label className="field">
                {t('To date')}
                <input type="date" value={draft.to} onChange={(e) => field('to', e.target.value)} />
              </label>
              <button className="primary">{t('Apply filters')}</button>
            </form>
            <button className="outline" onClick={() => setRefresh((value) => value + 1)}>
              {t('Refresh activity log')}
            </button>
            <p>
              {t(
                'Dates use India time. Sensitive payloads and private document contents are excluded.',
              )}
            </p>
            {error && (
              <p className="error" role="alert">
                {t(error)}
              </p>
            )}
            {!data && !error && <p role="status">{t('Loading…')}</p>}
            {data && (
              <>
                <p>
                  {t('Matching activity records')}: {data.total}
                </p>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <caption>{t('Activity records')}</caption>
                    <thead>
                      <tr>
                        {[
                          'Date / request',
                          'Category',
                          'Action',
                          'Actor',
                          'Reference',
                          'Outcome',
                        ].map((label) => (
                          <th key={label} scope="col">
                            {t(label)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.events.map((event) => (
                        <tr key={event.id}>
                          <td>
                            {date(event.at)}
                            <small>{event.requestId}</small>
                          </td>
                          <td>{t(event.category)}</td>
                          <td>
                            {t(event.action)}
                            <small>{event.route}</small>
                          </td>
                          <td>{event.actor}</td>
                          <td>
                            {event.resourceIds?.length
                              ? event.resourceIds.join(', ')
                              : event.entityId || '—'}
                          </td>
                          <td>
                            {t(event.status === 'started' ? 'Unfinished request' : event.status)}
                            {event.httpStatus && <small>HTTP {event.httpStatus}</small>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!data.events.length && <p>{t('No activity matches these filters.')}</p>}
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
          </>
        )}
      </main>
    </>
  );
}
