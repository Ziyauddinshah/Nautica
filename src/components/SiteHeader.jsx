/** @file Shared sticky navigation with identical admin routes and accessible active-page states. */
import { useLayoutEffect, useRef, useState } from 'react';
import DisplayPreferences from './DisplayPreferences.jsx';
import { request } from '../lib/api.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
export const adminNavigation = [
  ['/admin', 'Booking administration'],
  ['/admin/owners', 'Boat owner operations'],
  ['/admin/fleet', 'Fleet operations'],
  ['/admin/payments', 'Payment operations'],
  ['/admin/health', 'Service health'],
  ['/admin/operations', 'Operational alerts'],
  ['/admin/activity', 'Activity log'],
];
export default function SiteHeader({
  admin = false,
  signedIn = false,
  onSignOut,
  busy = false,
  ownerLink,
  accountLink = true,
  actions,
  children,
}) {
  const { t } = useI18n();
  const header = useRef(null),
    nav = useRef(null);
  const [error, setError] = useState(''),
    [leaving, setLeaving] = useState(false);
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  useLayoutEffect(() => {
    const measure = () => {
      const height = header.current?.getBoundingClientRect().height;
      if (height)
        document.documentElement.style.setProperty(
          '--site-header-height',
          Math.ceil(height) + 'px',
        );
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (header.current) observer?.observe(header.current);
    window.addEventListener('resize', measure);
    nav.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      document.documentElement.style.removeProperty('--site-header-height');
    };
  }, [path]);
  async function logout() {
    setLeaving(true);
    setError('');
    try {
      if (onSignOut) await onSignOut();
      else {
        await request(admin ? '/api/admin/logout' : '/api/user/logout', {
          method: 'POST',
          body: {},
        });
        window.location.assign(admin ? '/admin' : '/');
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLeaving(false);
    }
  }
  const link = (href, label) => (
    <a
      key={href}
      className="site-nav-link"
      href={href}
      aria-current={path === href ? 'page' : undefined}
    >
      {t(label)}
    </a>
  );
  return (
    <header className="header site-header" ref={header}>
      <div className="site-header-top">
        <a className="brand" href="/" aria-label={t('Nautica home')}>
          <span className="brand-icon" aria-hidden="true">
            ⚓
          </span>
          {t('Nautica')}
          <span className="brand-dot">.</span>
        </a>
        <div className="site-header-tools">
          <DisplayPreferences />
          {actions}
          {signedIn && (
            <button type="button" className="quiet" disabled={busy || leaving} onClick={logout}>
              {t('Sign out')}
            </button>
          )}
        </div>
      </div>
      <nav
        ref={nav}
        className="site-navigation"
        aria-label={t(admin ? 'Admin navigation' : 'Main navigation')}
      >
        {admin ? (
          <>
            {adminNavigation.map(([href, label]) => link(href, label))}
            {link('/', 'Customer app')}
          </>
        ) : (
          <>
            {link('/', 'Explore boats')}
            {accountLink && link('/account', 'My account')}
            {ownerLink === undefined ? link('/owner', 'Boat owner portal') : ownerLink}
            {children}
          </>
        )}
      </nav>
      {error && (
        <p role="alert" className="error site-navigation-error">
          {t(error)}
        </p>
      )}
    </header>
  );
}
