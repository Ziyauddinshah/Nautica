import DisplayPreferences from './DisplayPreferences.jsx';
/** @file Email proof UI keeps tokens in memory, requires the matching signed-in account and explicit confirmation. */
import { useEffect, useRef, useState } from 'react';
import { request } from '../lib/api.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
export function EmailVerificationNotice({ user, onUser }) {
  const deadline = useRef(0);
  const { t } = useI18n(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [code, setCode] = useState(''),
    [sent, setSent] = useState(false),
    [wait, setWait] = useState(0),
    [verified, setVerified] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(
      () => setWait(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))),
      1000,
    );
    return () => clearTimeout(timer);
  }, [wait]);
  useEffect(() => {
    setCode('');
    setSent(false);
    setWait(0);
    setVerified(false);
    setMessage('');
  }, [user?.id]);
  if (user?.emailVerified !== false || verified)
    return verified ? (
      <p role="status">{t('Email verified. You can now continue booking.')}</p>
    ) : null;
  async function send() {
    setBusy(true);
    setMessage('');
    try {
      await request('/api/user/email/request-code', { method: 'POST', body: {} });
      setSent(true);
      deadline.current = Date.now() + 60000;
      setWait(60);
      setCode('');
      setMessage(
        'Email code requested. Check your inbox and spam folder. It expires in 10 minutes.',
      );
    } catch (error) {
      if (error.status === 429 && error.data?.retryAfter) {
        deadline.current = Date.now() + error.data.retryAfter * 1000;
        setWait(error.data.retryAfter);
        setSent(true);
        setMessage('A code was recently sent. Check the newest email before requesting another.');
      } else setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function confirm(event) {
    event.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true);
    setMessage('');
    try {
      await request('/api/user/email/verify-code', { method: 'POST', body: { code } });
      setCode('');
      setVerified(true);
      try {
        const result = await request('/api/user/session');
        onUser?.(result.user);
      } catch {
        window.dispatchEvent(new Event('focus'));
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="aftercare-panel" aria-label={t('Verify your email')}>
      <h2>{t('Verify your email')}</h2>
      <p>{t('Verify your email here with a six-digit code. No verification link is needed.')}</p>
      <p>{user.email}</p>
      <button type="button" className="outline" disabled={busy || wait > 0} onClick={send}>
        {t(sent ? 'Resend email code' : 'Send email code')}
      </button>
      {wait > 0 && (
        <p role="status">{t('You can resend after {{seconds}} seconds.', { seconds: wait })}</p>
      )}
      <form onSubmit={confirm}>
        <label>
          {t('Six-digit email code')}
          <input
            type="text"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </label>
        <button className="primary" disabled={busy || code.length !== 6}>
          {t('Verify email code')}
        </button>
      </form>
      {message && <p role="status">{t(message)}</p>}
    </section>
  );
}
export default function VerifyEmail({ user, onUser, token = null }) {
  const { t } = useI18n(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [done, setDone] = useState(false);
  return (
    <main className="account-main">
      <DisplayPreferences />
      <h1>{t('Verify your email')}</h1>
      {!user ? (
        <>
          <p>
            {t(
              'Sign in to the same account in another tab, then return here and reload your session. Keep this page open.',
            )}
          </p>
          <a href="/account" target="_blank" rel="noopener noreferrer">
            {t('Sign in')}
          </a>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const result = await request('/api/user/session');
                onUser(result.user);
              } catch (error) {
                setMessage(error.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {t('Reload session')}
          </button>
        </>
      ) : (
        <>
          <p>{user.email}</p>
          {token && !done ? (
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await request('/api/user/email/verify', { method: 'POST', body: { token } });
                  const result = await request('/api/user/session');
                  onUser(result.user);
                  setDone(true);
                  setMessage('Email verified. You can now continue booking.');
                } catch (error) {
                  setMessage(error.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t('Confirm email verification')}
            </button>
          ) : !done ? (
            <p>
              {t('This verification link is invalid or expired. Sign in and request a new link.')}
            </p>
          ) : null}
          <EmailVerificationNotice
            user={done ? { ...user, emailVerified: true } : user}
            onUser={onUser}
          />
        </>
      )}
      {message && <p role="status">{t(message)}</p>}
      <a className="back-link" href="/account">
        {t('My account')}
      </a>
    </main>
  );
}
