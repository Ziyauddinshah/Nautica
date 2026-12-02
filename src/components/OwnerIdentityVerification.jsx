/** @file Hosted identity verification: Aadhaar is entered only with the configured authorized provider. */
import { useEffect, useState } from 'react';
import { request } from '../lib/api.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
export default function OwnerIdentityVerification({ user, onChange = () => {} }) {
  const { t } = useI18n();
  const [state, setState] = useState(null),
    [consent, setConsent] = useState(false),
    [url, setUrl] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setState(null);
    setUrl('');
    setConsent(false);
    setError('');
    const controller = new AbortController();
    request('/api/owner/verification', { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setState(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [user?.id, user?.emailVerified]);
  async function act(check) {
    setBusy(true);
    setError('');
    try {
      const result = await request(
        '/api/owner/verification/identity/' + (check ? 'check' : 'start'),
        { method: 'POST', body: check ? {} : { method: 'aadhaar', consent } },
      );
      if (check) {
        setState(await request('/api/owner/verification'));
        onChange();
      } else {
        const address = new URL(result.url);
        if (address.protocol !== 'https:') throw new Error('Identity verification is unavailable.');
        setUrl(address.href);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="aftercare-panel">
      <h3>{t('Aadhaar / identity verification')}</h3>
      <p>
        {t(
          'Do not enter or upload your Aadhaar number in Nautica. Complete identity verification on the authorized provider’s secure page. We store the verification result, not your full Aadhaar number.',
        )}
      </p>
      {!state ? (
        <p role="status">{t('Loading…')}</p>
      ) : state.identityVerified ? (
        <p role="status">{t('Identity verified')}</p>
      ) : !state.identityEnabled ? (
        <p role="status">
          {t(
            'Authorized identity verification is not available yet. Owner approval must wait until it is configured; contact support.',
          )}
        </p>
      ) : (
        <>
          <label className="policy-consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            {t('I consent to identity verification for my boat-owner application.')}
          </label>
          <button
            className="primary"
            disabled={busy || !consent || !state.emailVerified}
            onClick={() => act(false)}
          >
            {t('Start Aadhaar verification')}
          </button>
          {url && (
            <p>
              <a href={url} target="_blank" rel="noopener noreferrer">
                {t('Open authorized identity verification')}
              </a>
            </p>
          )}
          <button className="outline" disabled={busy} onClick={() => act(true)}>
            {t('Check identity verification')}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {t(error)}
        </p>
      )}
    </section>
  );
}
