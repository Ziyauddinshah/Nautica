import SiteHeader from './SiteHeader.jsx';
/** @file Dedicated MFA-protected owner directory and lifecycle administration page. */
import { useEffect, useState } from 'react';
import AdminSignIn from './AdminSignIn.jsx';
import AdminOwnerApplications from './AdminOwnerApplications.jsx';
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
      <SiteHeader admin signedIn={Boolean(session)} onSignOut={logout} busy={busy} />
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
