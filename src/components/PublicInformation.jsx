/** @file Central public policy and company information, using the live server policy and shared wording. */
import { useEffect, useState } from 'react';
import { request } from '../lib/api.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { refundPolicySections } from '../domain/refund-policy.js';
import DisplayPreferences from './DisplayPreferences.jsx';
export function RefundPolicyContent({ policy }) {
  const { t } = useI18n();
  return (
    <>
      <p className="subtitle">
        {t('Policy version')}: {policy.version} · {t('Effective from')}: {policy.effectiveDate}
      </p>
      {refundPolicySections.map(([title, text]) => (
        <section className="policy-clause" key={title}>
          <h3>{t(title)}</h3>
          <p>{t(text, { hours: policy.cutoffHours })}</p>
        </section>
      ))}
    </>
  );
}
export function CompanyInformation() {
  const { t } = useI18n();
  return (
    <section className="public-information" id="about-us" aria-labelledby="about-title">
      <p className="eyebrow">{t('GET TO KNOW NAUTICA')}</p>
      <h2 id="about-title">{t('About us')}</h2>
      <p>
        {t(
          'Nautica connects guests with boat owners for journeys on the water. Guests can explore approved listings, choose seats and manage bookings and payments in one place. Owners manage their listings through a reviewed registration process.',
        )}
      </p>
      <div className="company-values">
        <section id="our-vision">
          <h3>{t('Our vision')}</h3>
          <p>
            {t(
              'To make discovering and booking local boat journeys accessible, clear and welcoming for every traveller.',
            )}
          </p>
        </section>
        <section id="our-mission">
          <h3>{t('Our mission')}</h3>
          <p>
            {t(
              'To simplify boat booking with clear trip information, visible seat choices, transparent policies and tools that help guests, owners and admins manage each journey responsibly.',
            )}
          </p>
        </section>
      </div>
    </section>
  );
}
export function PublicRefundPolicy() {
  const { t } = useI18n();
  const [policy, setPolicy] = useState(null),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    request('/api/payments/config', { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          if (!result.cancellationPolicy?.version) throw new Error('Unavailable');
          setPolicy(result.cancellationPolicy);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [retry]);
  return (
    <section className="public-information" id="refund-policy" aria-labelledby="refund-title">
      <p className="eyebrow">{t('BOOK WITH CLARITY')}</p>
      <h2 id="refund-title">{t('Cancellation and refund policy')}</h2>
      {error ? (
        <div role="status">
          <p>{t('The current policy could not be loaded. Please try again before booking.')}</p>
          <button className="outline" onClick={() => setRetry((v) => v + 1)}>
            {t('Try again')}
          </button>
        </div>
      ) : policy ? (
        <RefundPolicyContent policy={policy} />
      ) : (
        <p role="status">{t('Loading refund policy…')}</p>
      )}
      <p>
        <a href="/account">{t('Manage bookings and refund requests')}</a>
      </p>
    </section>
  );
}
export default function RefundPolicyPage() {
  const { t } = useI18n();
  return (
    <>
      <header className="header">
        <a className="brand" href="/">
          Nautica
        </a>
        <DisplayPreferences />
        <a className="quiet" href="/">
          {t('Back to home')}
        </a>
      </header>
      <main className="policy-page">
        <h1>{t('Booking policies')}</h1>
        <PublicRefundPolicy />
        <CompanyInformation />
      </main>
    </>
  );
}
