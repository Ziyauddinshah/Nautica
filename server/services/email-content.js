/** @file Private email configuration and safe message rendering without database access. */
import { translate } from '../../src/i18n/catalog.js';
import { extras, money } from '../../src/domain/booking.js';
const address = (value) =>
  typeof value === 'string' &&
  value.length <= 254 &&
  /^[^\s@<>\r\n]+@[^\s@<>\r\n]+\.[^\s@<>\r\n]+$/.test(value);
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
export function emailConfig(env = process.env) {
  if (env.SMTP_ENABLED !== 'true')
    return {
      enabled: false,
      configured: false,
      reason: 'Email sending is disabled. Configure Gmail SMTP and set SMTP_ENABLED=true.',
    };
  const user = (env.SMTP_USER || '').trim(),
    adminTo = (env.SMTP_ADMIN_TO || '').trim();
  const host = (env.SMTP_HOST || 'smtp.gmail.com').trim(),
    port = Number(env.SMTP_PORT || 465);
  const pass = (env.SMTP_PASS || '').replace(/\s/g, '');
  if (
    !address(user) ||
    !address(adminTo) ||
    !pass ||
    !['smtp.gmail.com'].includes(host) ||
    ![465, 587].includes(port)
  )
    return {
      enabled: true,
      configured: false,
      reason: 'Gmail SMTP configuration is incomplete or invalid. Check the server .env file.',
    };
  return {
    enabled: true,
    configured: true,
    reason: 'Gmail SMTP is configured.',
    user,
    adminTo,
    host,
    port,
    pass,
    adminUrl: env.PUBLIC_ORIGIN ? adminLink(env.PUBLIC_ORIGIN) : null,
    siteOrigin: trustedResetOrigin(env.PUBLIC_ORIGIN, env.NODE_ENV === 'production'),
  };
}
export function trustedResetOrigin(value, production = false) {
  try {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    if (url.protocol === 'https:') return url.origin;
    if (
      !production &&
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    )
      return url.origin;
  } catch {}
  return null;
}
export function passwordResetMessage(user, link, config, language = 'en') {
  if (language === 'hi') {
    const t = (value) => translate(value, {}, language),
      heading = t('Reset your Nautica password');
    const sections = [
      user.name,
      t('Use this link to reset your Nautica password:'),
      link,
      t(
        'This single-use link expires in 15 minutes. Resetting your password signs out all devices.',
      ),
      t(
        'If you did not request this, ignore this email; your password has not changed. Never share this link.',
      ),
    ];
    return {
      from: { name: 'Nautica', address: config.user },
      to: { address: user.email },
      subject: heading,
      text: sections.join('\n\n'),
      html: `<!doctype html><html lang="hi"><body><h1>${escape(heading)}</h1><p>${escape(user.name)}</p><p><a href="${escape(link)}">${escape(t('Choose a new password'))}</a></p>${sections
        .slice(3)
        .map((value) => `<p>${escape(value)}</p>`)
        .join('')}</body></html>`,
      disableFileAccess: true,
      disableUrlAccess: true,
    };
  }

  const text = `Hello ${user.name},\n\nUse this link to reset your Nautica password:\n${link}\n\nThis link expires in 15 minutes and can be used once. Resetting your password signs out all devices. If you did not request this, ignore this message; your password has not changed. Never share this link.`;
  return {
    from: { name: 'Nautica', address: config.user },
    to: { address: user.email },
    subject: 'Reset your Nautica password',
    text,
    html: `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;color:#0a192f;padding:24px"><h1 style="font-size:24px">Reset your Nautica password</h1><p>Hello ${escape(user.name)},</p><p><a href="${escape(link)}">Choose a new password</a></p><p>This single-use link expires in 15 minutes. Resetting your password signs out all devices.</p><p>If you did not request this, ignore this email; your password has not changed. Never share this link.</p></body></html>`,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}
function adminLink(origin) {
  try {
    const url = new URL('/admin', origin);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
export function smtpOptions(config) {
  return {
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port === 587,
    auth: { user: config.user, pass: config.pass },
    tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}
export function confirmationMessage(record, audience, config, recipient, messageId) {
  const admin = audience === 'admin',
    language = record.language === 'hi' ? 'hi' : 'en',
    t = (value) => translate(value, {}, language);
  const fields = [
    ['Booking reference', record.id],
    ['Booking status', record.status],
    ['Lead passenger', record.customer.name],
    ['Vessel', record.boat.name],
    ['Boat type', record.boat.type],
    ['Boarding pier', record.boat.pier],
    ['Date', record.trip.date],
    ['Time slot', record.trip.slot],
    ['Guests', record.trip.guests],
    ['Seat numbers', record.trip.seats.join(', ')],
    [
      'Add-ons',
      extras
        .filter((extra) => record.extras.includes(extra.id))
        .map((extra) => t(extra.name))
        .join(', ') || 'None',
    ],
    ['Base group fare', money(record.pricing.base, 'INR')],
    ['Add-ons amount', money(record.pricing.addons, 'INR')],
    ['Port and pier fee (5%)', money(record.pricing.fee, 'INR')],
    ['Total', money(record.payment.amount, 'INR')],
    ['Payment method', record.payment.method],
    [
      'Payment status',
      record.payment.status === 'paid' ? 'paid' : 'SIMULATED — no real money charged',
    ],
    [
      record.payment.status === 'paid' ? 'Payment reference' : 'Demo payment reference',
      record.payment.reference,
    ],
  ];
  if (admin)
    fields.push(
      ['Passenger email', record.customer.email],
      ['Passenger phone', record.customer.phone],
      ['Boat capacity', record.boat.capacity],
      ['Booking created', record.createdAt],
    );
  const heading = t(admin ? 'New Nautica booking confirmed' : 'Your Nautica booking is confirmed');
  const intro = admin
    ? t('A new booking has reserved the following seats.')
    : language === 'hi'
      ? `${record.customer.name}, ${t('Your selected seats are reserved. Please arrive 15 minutes before departure.')}`
      : `Hello ${record.customer.name}, your selected seats are reserved. Please arrive 15 minutes before departure.`;
  const note = t(
    record.payment.status === 'paid'
      ? 'Please carry your booking reference and arrive 15 minutes before departure.'
      : 'This is a demonstration booking. Payment is simulated and this email is not a valid ticket for real travel. Dates and time slots are displayed as entered in the booking app.',
  );
  for (const field of fields) {
    const raw = field[0];
    field[0] = t(raw);
    if (
      ![
        'Lead passenger',
        'Passenger email',
        'Passenger phone',
        'Booking reference',
        'Payment reference',
        'Demo payment reference',
      ].includes(raw)
    )
      field[1] = t(field[1]);
  }
  const text = [
    heading,
    intro,
    '',
    ...fields.map(([label, value]) => `${label}: ${value}`),
    '',
    ...(admin && config.adminUrl ? [`Admin dashboard: ${config.adminUrl}`] : []),
    note,
  ].join('\n');
  const html = `<!doctype html><html lang="${language}"><body style="margin:0;padding:24px;background:#f4f7f9;color:#0a192f;font-family:Arial,sans-serif"><div style="max-width:640px;margin:auto;background:white;padding:28px;border-radius:16px"><p style="color:#008080;letter-spacing:2px;font-weight:bold">NAUTICA</p><h1 style="font-size:25px">${escape(heading)}</h1><p style="line-height:1.7">${escape(intro)}</p><table style="border-collapse:collapse;width:100%">${fields.map(([label, value]) => `<tr><th scope="row" style="padding:10px 8px;text-align:left;border-bottom:1px solid #e1e8eb;font-size:16px;vertical-align:top">${escape(label)}</th><td style="padding:10px 8px;border-bottom:1px solid #e1e8eb;font-size:16px;word-break:break-word">${escape(value)}</td></tr>`).join('')}</table>${admin && config.adminUrl ? `<p><a href="${escape(config.adminUrl)}" style="color:#008080">${escape(t('Open admin dashboard'))}</a></p>` : ''}<p style="font-size:14px;color:#65737e;line-height:1.7">${escape(note)}</p></div></body></html>`;
  return {
    from: { name: 'Nautica', address: config.user },
    to: { address: recipient },
    subject: `${t(admin ? '[Admin] New booking' : 'Booking confirmation')} — ${record.id}`,
    messageId,
    text,
    html,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}
