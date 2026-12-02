/** @file React owner verification view; authorization and authoritative state remain on the server. */
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { request } from '../lib/api.js';
export default function OwnerVerification({ user, onStatus, applicationApprovalRequired = false }) {
  const { t } = useI18n(),
    [state, setState] = useState(null),
    [phone, setPhone] = useState(user.phone || ''),
    [code, setCode] = useState(''),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [sent, setSent] = useState(false),
    [notice, setNotice] = useState('');
  const emailRequired = state ? state.emailVerified !== true : user.emailVerified === false;
  const mobileHelp = !state
    ? error
      ? 'Unable to load verification options. Refresh verification status and try again.'
      : 'Loading verification options…'
    : emailRequired
      ? 'Verify your email first using the email verification panel above.'
      : !state.mobileEnabled
        ? 'Mobile verification is unavailable. Contact support.'
        : !consent
          ? 'Tick the SMS consent checkbox to enable sending a code.'
          : 'Enter your mobile number, then send the verification code.';
  async function refresh(signal) {
    const data = await request('/api/owner/verification', {
      signal,
    });
    if (signal?.aborted) return;
    setState(data);
    onStatus(data.registrationEligible === true);
  }
  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).catch((e) => {
      if (e.name !== 'AbortError') setError(e.message);
    });
    return () => controller.abort();
  }, [user.id, user.emailVerified]);
  async function act(action, body) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request('/api/owner/verification/' + action, {
        method: 'POST',
        body,
      });
      if (action === 'mobile/send') {
        setSent(true);
        setCode('');
        setNotice('Verification code sent. It expires in 5 minutes.');
      }
      if (action === 'mobile/verify') {
        setCode('');
        setSent(false);
        setNotice('Mobile number verified.');
        await refresh();
      }
    } catch (e) {
      setError(e.message);
      onStatus(false);
    } finally {
      setBusy(false);
    }
  }
  const mobileControls = (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          act('mobile/send', {
            phone,
            consent,
          });
        }}
        className="mobile-verification-form"
      >
        <label>
          {t('Mobile number')}
          <input
            type="tel"
            required
            autoComplete="tel"
            value={phone}
            maxLength={25}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <label className="fleet-check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          {t('I agree to receive an SMS code to verify this mobile number.')}
        </label>
        <p id="mobile-action-help" role="status">
          {t(mobileHelp)}
        </p>
        <button
          className="primary wide mobile-send-code"
          type="submit"
          aria-describedby="mobile-action-help"
          disabled={busy || emailRequired || !consent || !state?.mobileEnabled}
        >
          {t(busy ? 'Please wait…' : sent ? 'Resend code' : 'Send verification code')}
        </button>
      </form>
      {sent && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act('mobile/verify', {
              code,
            });
          }}
        >
          <label>
            {t('Six digit verification code')}
            <input
              required
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <button disabled={busy || emailRequired || code.length !== 6}>
            {t('Verify mobile')}
          </button>
        </form>
      )}
    </>
  );
  return (
    <section aria-labelledby="owner-verification">
      <h2 id="owner-verification">{t('Verify boat owner')}</h2>
      <p>
        {t(
          'Verify your email and mobile number before registering a boat. Boat documents still require admin review.',
        )}
      </p>
      {state?.registrationEligible && (
        <p role="status">
          {t(
            applicationApprovalRequired
              ? 'Email and mobile verified. Complete identity verification and wait for admin owner approval.'
              : 'Email and mobile verified. You can now add a boat.',
          )}
        </p>
      )}
      {error && <p role="alert">{t(error)}</p>}
      {notice && <p role="status">{t(notice)}</p>}
      <p>
        {t('Mobile verification')}: {t(state?.mobileVerified ? 'Verified' : 'Not verified')}
      </p>
      {state?.registrationEligible ? (
        <details>
          <summary>{t('Change verified mobile number (optional)')}</summary>
          {mobileControls}
        </details>
      ) : (
        mobileControls
      )}
      <button
        disabled={busy}
        onClick={() => {
          setBusy(true);
          refresh()
            .catch((e) => setError(e.message))
            .finally(() => setBusy(false));
        }}
      >
        {t('Refresh verification status')}
      </button>
    </section>
  );
}
