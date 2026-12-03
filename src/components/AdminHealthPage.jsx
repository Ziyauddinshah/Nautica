/** @file Admin-only service health overview; safe statuses and timestamps, never provider settings. */
import { useEffect, useState } from 'react';
import AdminSignIn from './AdminSignIn.jsx';
import DisplayPreferences from './DisplayPreferences.jsx';
import useBackgroundRefresh from '../hooks/useBackgroundRefresh.js';
import { request } from '../lib/api.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
const labels = {
  healthy: 'Healthy',
  ready: 'Ready',
  degraded: 'Degraded',
  unavailable: 'Unavailable',
  'not-checked': 'Not checked',
  'not-configured': 'Not configured',
  disabled: 'Disabled',
  stale: 'Stale',
};
export default function AdminHealthPage() {
  const { t, locale } = useI18n();
  const [session, setSession] = useState(undefined),
    [data, setData] = useState(null),
    [error, setError] = useState(''),
    [refresh, setRefresh] = useState(0),
    [filter, setFilter] = useState('all'),
    [busy, setBusy] = useState(false);
  const background = useBackgroundRefresh(Boolean(session), 60000);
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
    if (!session) {
      setData(null);
      return;
    }
    const controller = new AbortController();
    setError('');
    setBusy(true);
    request('/api/admin/service-health', { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          if (e.status === 401) setSession(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [session, refresh, background]);
  async function logout() {
    setError('');
    try {
      await request('/api/admin/logout', { method: 'POST', body: {} });
      setSession(null);
    } catch (e) {
      setError(e.message);
    }
  }
  const format = (value) =>
    value ? new Date(value).toLocaleString(locale === 'hi' ? 'hi-IN' : 'en-IN') : t('Not checked');
  const services = (data?.services || []).filter(
    (row) =>
      filter === 'all' ||
      filter === row.type ||
      (filter === 'attention' &&
        ['degraded', 'unavailable', 'not-configured', 'stale'].includes(row.status)),
  );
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
          <a href="/admin/health" aria-current="page">
            {t('Service health')}
          </a>
          <a href="/admin/operations">{t('Operational alerts')}</a>
          <a href="/admin/payments">{t('Payment operations')}</a>
          <a href="/admin/owners">{t('Boat owner operations')}</a>
          <a href="/admin/fleet">{t('Fleet operations')}</a>
        </nav>
      </header>
      <main className="admin-main">
        <h1>{t('Service health')}</h1>
        {session === undefined ? (
          <p role="status">{t('Loading…')}</p>
        ) : !session ? (
          <AdminSignIn onSuccess={setSession} />
        ) : (
          <>
            <p>
              {t(
                'Health combines safe connectivity checks, configuration readiness and recent operational evidence. Ready does not mean an end-to-end test passed. Not checked is not a success.',
              )}
            </p>
            <button disabled={busy} onClick={() => setRefresh((value) => value + 1)}>
              {t('Refresh health')}
            </button>{' '}
            <button onClick={logout}>{t('Sign out')}</button>
            {busy && <p role="status">{t('Checking service health…')}</p>}
            {error && (
              <p role="alert" className="error">
                {t(error)}
              </p>
            )}
            {data && (
              <>
                <p>
                  {t('Last health check')}: {format(data.checkedAt)} ·{' '}
                  {t('Checks are cached for up to one minute.')}
                </p>
                <p>
                  {t('Active operational incidents')}: {data.activeIncidents}
                </p>
                <div
                  className="owner-status-filters"
                  role="group"
                  aria-label={t('Service health filters')}
                >
                  {[
                    ['all', 'All services'],
                    ['built-in', 'Built-in services'],
                    ['integration', 'Third-party services'],
                    ['attention', 'Needs attention'],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      aria-pressed={filter === value}
                      className={filter === value ? 'primary' : 'outline'}
                      onClick={() => setFilter(value)}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <caption>{t('Service status and evidence')}</caption>
                    <thead>
                      <tr>
                        {['Service', 'Type', 'Status', 'Health evidence', 'Last health check'].map(
                          (label) => (
                            <th scope="col" key={label}>
                              {t(label)}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {services.map((row) => (
                        <tr key={row.id}>
                          <th scope="row">{t(row.name)}</th>
                          <td>
                            {t(
                              row.type === 'built-in'
                                ? 'Built-in services'
                                : 'Third-party services',
                            )}
                          </td>
                          <td>
                            <span className={'health-state health-' + row.status}>
                              {t(labels[row.status] || 'Not checked')}
                            </span>
                          </td>
                          <td>{t(row.evidence)}</td>
                          <td>{format(row.checkedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!services.length && <p>{t('No services match this filter.')}</p>}
                <h2>{t('Application replicas')}</h2>
                <p>
                  {t(
                    'Replica heartbeats describe monitoring activity. This page does not expose hostnames or private addresses.',
                  )}
                </p>
                <ul>
                  {(data.replicas || []).map((row) => (
                    <li key={row.id}>
                      {row.id} · {t(labels[row.status] || 'Not checked')} · {format(row.checkedAt)}
                      {row.services?.map((service) => (
                        <p key={service.id}>
                          {t(service.name)} · {t(labels[service.status] || 'Not checked')} ·{' '}
                          {format(service.checkedAt)}
                        </p>
                      ))}
                    </li>
                  ))}
                </ul>
                {!data.replicas?.length && <p>{t('No monitoring heartbeat recorded yet.')}</p>}
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}
