import OwnerVerification from './OwnerVerification.jsx';
import OwnerIdentityVerification from './OwnerIdentityVerification.jsx';
import { EmailVerificationNotice } from './EmailVerification.jsx';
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
        if (
          ![
            'none',
            'applicant',
            'pending',
            'approved',
            'rejected',
            'suspended',
            'deleted',
          ].includes(access.status)
        )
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
      : ['applicant', 'pending', 'rejected', 'suspended', 'deleted'].includes(access?.status)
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
    [error, setError] = useState(''),
    [profile, setProfile] = useState({
      businessName: user?.name || '',
      operatingCity: '',
      experienceYears: 0,
    });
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
          body: { acceptResponsibilities: accepted, ...profile },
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
        {['none', 'rejected'].includes(state.access?.status) && (
          <form onSubmit={apply}>
            <p>
              {t(
                'Keep your customer account. Apply here to register your own boat; you can continue booking trips as a customer.',
              )}
            </p>
            <ol>
              <li>{t('Submit your business details for owner review.')}</li>
              <li>{t('Verify email, mobile and identity for your owner application.')}</li>
              <li>
                {t(
                  'Admin owner approval unlocks registration. Each boat still needs a separate document review and approval.',
                )}
              </li>
            </ol>
            <label className="field">
              {t('Business / operator name')}
              <input
                required
                minLength={2}
                maxLength={120}
                value={profile.businessName}
                onChange={(event) => setProfile({ ...profile, businessName: event.target.value })}
              />
            </label>
            <label className="field">
              {t('Operating city')}
              <input
                required
                minLength={2}
                maxLength={80}
                value={profile.operatingCity}
                onChange={(event) => setProfile({ ...profile, operatingCity: event.target.value })}
              />
            </label>
            <label className="field">
              {t('Experience in years')}
              <input
                type="number"
                required
                min={0}
                max={70}
                value={profile.experienceYears}
                onChange={(event) =>
                  setProfile({ ...profile, experienceYears: Number(event.target.value) })
                }
              />
            </label>
            <p>{t('Do not enter Aadhaar numbers in these fields.')}</p>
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
        {state.access?.application?.decisionReason && (
          <p role="status">
            {t('Decision reason')}: {state.access.application.decisionReason}
          </p>
        )}
        {['pending', 'suspended'].includes(state.access?.status) && (
          <>
            <h2>
              {t(
                state.access?.status === 'suspended'
                  ? 'Owner access suspended — verification only'
                  : 'Owner application pending admin approval',
              )}
            </h2>
            <dl>
              <dt>{t('Business / operator name')}</dt>
              <dd>{state.access.application?.businessName}</dd>
              <dt>{t('Operating city')}</dt>
              <dd>{state.access.application?.operatingCity}</dd>
              <dt>{t('Experience in years')}</dt>
              <dd>{state.access.application?.experienceYears ?? '—'}</dd>
            </dl>
            <EmailVerificationNotice user={user} onUser={onUser} />
            <OwnerVerification user={user} applicationApprovalRequired onStatus={() => {}} />
            <OwnerIdentityVerification user={user} onChange={state.reload} />
            <button className="outline" onClick={state.reload}>
              {t('Refresh application status')}
            </button>
          </>
        )}
        {['suspended', 'deleted'].includes(state.access?.status) && (
          <p role="status">
            {t(
              'Owner access is suspended or archived. Contact an admin. Your customer account remains available.',
            )}
          </p>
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
