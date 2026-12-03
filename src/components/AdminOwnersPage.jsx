/** @file Dedicated MFA-protected owner directory and lifecycle administration page. */
import { useEffect, useState } from 'react';
import AdminSignIn from './AdminSignIn.jsx';
import AdminOwnerApplications from './AdminOwnerApplications.jsx';
import DisplayPreferences from './DisplayPreferences.jsx';
import useBackgroundRefresh from '../hooks/useBackgroundRefresh.js';
import { request } from '../lib/api.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
export default function AdminOwnersPage() {
  const { t } = useI18n();
  const [session, setSession] = useState(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const background = useBackgroundRefresh(Boolean(session));
  useEffect(() => {
    const controller = new AbortController();
    request('/api/admin/session', { signal: controller.signal })
      .then(setSession)
      .catch((e) => {
        if (!controller.signal.aborted) setSession(null);
      });
    return () => controller.abort();
  }, []);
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
          <a href="/admin/owners" aria-current="page">
            {t('Boat owner operations')}
          </a>
          <a href="/admin/fleet">{t('Fleet operations')}</a>
          <a href="/admin/activity">{t('Activity log')}</a>
          <a href="/admin/health">{t('Service health')}</a>
          <a href="/admin/payments">{t('Payment operations')}</a>
          <a href="/admin/operations">{t('Operational alerts')}</a>
        </nav>
      </header>
      <main className="admin-main">
        <h1>{t('Boat owner operations')}</h1>
        {error && (
          <p className="error" role="alert">
            {t(error)}
          </p>
        )}
        {session === undefined ? (
          <p role="status">{t('Loading…')}</p>
        ) : !session ? (
          <AdminSignIn onSuccess={setSession} />
        ) : (
          <>
            <button className="outline" disabled={busy} onClick={logout}>
              {t('Sign out')}
            </button>
            <AdminOwnerApplications
              key={session.username}
              initialStatus="all"
              heading="Owner directory"
              refresh={background}
              onExpired={() => setSession(null)}
            />
          </>
        )}
      </main>
    </>
  );
}
