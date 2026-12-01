/** @file One-account owner application gate; server capability checks remain authoritative. */
import { useEffect, useState } from 'react';
import FleetPortal from './FleetPortal.jsx';
import DisplayPreferences from './DisplayPreferences.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { request } from '../lib/api.js';
import useBackgroundRefresh from '../hooks/useBackgroundRefresh.js';
export function useOwnerAccess(user) {
  const [state, setState] = useState(null),
    [refresh, setRefresh] = useState(0);
  const background = useBackgroundRefresh(Boolean(user));
  useEffect(() => {
    if (!user) {
      setState(null);
      return;
    }
    const controller = new AbortController();
    request('/api/owner/application', { signal: controller.signal })
      .then((access) => {
        if (!['none', 'applicant', 'approved'].includes(access.status))
          throw new Error('Owner access is unavailable. Try again.');
        if (!controller.signal.aborted) setState({ owner: user.id, access });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setState({ owner: user.id, error });
      });
    return () => controller.abort();
  }, [user?.id, refresh, background]);
  return {
    ...(state?.owner === user?.id ? state : {}),
    reload: () => setRefresh((value) => value + 1),
    setAccess: (access) => setState({ owner: user.id, access }),
  };
}
export function OwnerAccessLink({ user, className = 'quiet' }) {
  const { t } = useI18n(),
    { access, error } = useOwnerAccess(user);
  const label = error
    ? 'Boat owner access'
    : access?.status === 'approved'
      ? 'Owner dashboard'
      : access?.status === 'applicant'
        ? 'My owner application'
        : 'Become a boat owner';
  return (
    <a className={className} href="/owner">
      {t(label)}
    </a>
  );
}
export default function OwnerPortal({ user, onUser }) {
  const { t } = useI18n(),
    state = useOwnerAccess(user);
  const [accepted, setAccepted] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    setAccepted(false);
    setError('');
  }, [user?.id]);
  if (!user) return <FleetPortal user={user} onUser={onUser} />;
  if (state.access?.canRegister)
    return <FleetPortal key={user.id} user={user} onUser={onUser} ownerAccess={state.access} />;
  async function apply(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      state.setAccess(
        await request('/api/owner/application', {
          method: 'POST',
          body: { acceptResponsibilities: accepted },
        }),
      );
    } catch (e) {
      setError(e.message);
      if (e.status === 401) onUser(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="header">
        <a className="brand" href="/">
          Nautica
        </a>
        <DisplayPreferences />
        <a href="/account">{t('My account')}</a>
      </header>
      <main className="account-main owner-application">
        <h1>{t('Become a boat owner')}</h1>
        {!state.access && !state.error && <p role="status">{t('Checking owner access…')}</p>}
        {state.error && (
          <p role="alert">
            {t(state.error.message)}{' '}
            <button className="outline" onClick={state.reload}>
              {t('Try again')}
            </button>
          </p>
        )}
        {state.access?.status === 'none' && (
          <form onSubmit={apply}>
            <p>
              {t(
                'Keep your customer account. Apply here to register your own boat; you can continue booking trips as a customer.',
              )}
            </p>
            <ol>
              <li>{t('Start an owner application and save your boat details.')}</li>
              <li>{t('Verify email and mobile, and provide documents for review.')}</li>
              <li>
                {t(
                  'Admin approval of a boat unlocks the owner dashboard and bookings for your approved boats.',
                )}
              </li>
            </ol>
            <label className="policy-consent">
              <input
                type="checkbox"
                required
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
              />
              {t(
                'I am authorized to register this boat and understand that operating requires document checks and admin approval.',
              )}
            </label>
            <button className="primary" disabled={!accepted || busy}>
              {t(busy ? 'Submitting…' : 'Start owner application')}
            </button>
          </form>
        )}
        {error && (
          <p className="error" role="alert">
            {t(error)}
          </p>
        )}
      </main>
    </>
  );
}
