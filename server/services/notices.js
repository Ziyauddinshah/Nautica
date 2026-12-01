import { NoticeRepository } from '../repositories/queries/notices.js';
/** @file Sanitized customer/admin notifications for aftercare events. */

import { translate } from '../../src/i18n/catalog.js';
import { money } from '../../src/domain/booking.js';
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char],
  );
export async function enqueueNotice(
  repo,
  { id, notice, recipients, bookingId, boatId, channels = ['email', 'sms'] },
  session,
) {
  const persistence = repo.repositories?.notices || new NoticeRepository(repo.database || repo);
  for (const target of recipients) {
    const jobId = id + ':' + target.audience,
      fields = {
        kind: 'notice',
        ...(target.userId
          ? {
              recipientUserId: target.userId,
            }
          : {}),
        event: notice.event,
        notice,
        audience: target.audience,
        ...(bookingId
          ? {
              bookingId,
            }
          : {}),
        ...(boatId
          ? {
              boatId,
            }
          : {}),
        attempts: 0,
        status: 'pending',
        nextAttemptAt: 0,
        leaseUntil: 0,
        createdAt: new Date().toISOString(),
      };
    if (channels.includes('email') && (target.email || target.audience === 'admin'))
      await persistence.enqueueNoticeOutboxUpdateOne({
        jobId,
        fields,
        target,
        session,
      });
    if (
      channels.includes('sms') &&
      repo.smsEnabled &&
      (target.phone || (target.audience === 'admin' && repo.smsAdminEnabled))
    )
      await persistence.enqueueNoticeSmsOutboxUpdateOne({
        jobId,
        fields,
        target,
        session,
      });
  }
}
export function noticeMessage(notice, config, recipient, messageId) {
  const language = notice.language === 'hi' ? 'hi' : 'en',
    t = (value) => translate(value, {}, language),
    fields = (notice.fields || []).map(([key, value]) => [
      t(key),
      ['Document', 'Status', 'Incident', 'Severity', 'Time slot'].includes(key)
        ? t(value)
        : String(value),
    ]),
    heading = t(notice.heading),
    body = t(notice.body);
  return {
    from: {
      name: 'Nautica',
      address: config.user,
    },
    to: {
      address: recipient,
    },
    subject: heading + ' — ' + notice.reference,
    messageId,
    text: [heading, body, ...fields.map(([key, value]) => key + ': ' + value)].join('\n\n'),
    html: `<!doctype html><html lang="${language}"><body style="font-family:Arial,sans-serif;font-size:18px"><h1>${escape(heading)}</h1><p>${escape(body)}</p><dl>${fields.map(([key, value]) => `<dt>${escape(key)}</dt><dd>${escape(value)}</dd>`).join('')}</dl></body></html>`,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}
export function noticeSms(notice) {
  const t = (value) => translate(value, {}, notice.language === 'hi' ? 'hi' : 'en');
  return [
    'Nautica: ' + t(notice.heading),
    notice.reference,
    ...(notice.fields || [])
      .filter(([key]) => ['Refund amount', 'Document', 'Expiry date'].includes(key))
      .map(
        ([key, value]) =>
          t(key) +
          ': ' +
          (['Document', 'Status', 'Incident', 'Severity', 'Time slot'].includes(key)
            ? t(value)
            : value),
      ),
  ].join('\n');
}
/** Stage-specific wording never treats a request or queued refund as completed. */
export function bookingNoticeDetails(record, event, audience, fallbackHeading) {
  const admin = audience === 'admin';
  if (event.startsWith('cancel-request-'))
    return {
      heading: admin ? 'Cancellation request requires review' : 'Cancellation request received',
      body: admin
        ? 'A customer has requested cancellation. Review the request in the admin refund queue. The booking is not cancelled and no refund has been completed by this request.'
        : 'We received your cancellation request. This is an acknowledgement, not a cancellation confirmation. Boarding is paused while the request awaits review. We will email you the decision. Check My account for the latest status.',
    };
  if (event === 'cancel-approved')
    return {
      heading: 'Cancellation confirmed',
      body:
        record.refund?.status === 'simulated'
          ? 'The booking is cancelled and the ticket cannot be used for boarding. This was a demo payment; no real money was charged or refunded.'
          : 'The booking is cancelled and the ticket cannot be used for boarding. The refund is awaiting review or processing; cancellation confirmation does not mean money has been returned. A separate email will confirm the refund after provider confirmation.',
    };
  if (event.startsWith('cancel-reject-'))
    return {
      heading: 'Cancellation request declined',
      body: 'The cancellation request was declined. The booking remains confirmed and no refund was approved for this request. Check My account for the review decision and current journey details.',
    };
  if (event.startsWith('cancel-withdrawn-'))
    return {
      heading: 'Cancellation request withdrawn',
      body: 'The cancellation request was withdrawn. The booking remains confirmed. Check My account for the latest journey details.',
    };
  if (event.startsWith('refund-')) {
    if (record.refund?.status === 'processed')
      return {
        heading: 'Refund confirmed',
        body: 'The payment provider has confirmed the refund to the original payment method. Bank credit times may vary. Keep the refund reference and check My account for the latest payment status.',
      };
    if (record.refund?.status === 'simulated')
      return {
        heading: 'Demo refund recorded',
        body: 'A demo refund has been recorded. This was a simulated payment; no real money was charged or returned.',
      };
    return {
      heading: fallbackHeading,
      body: 'The refund has not been confirmed as completed. Check My account for the latest refund status. No further payment is needed to receive a refund.',
    };
  }
  return {
    heading: fallbackHeading,
    body: 'Check My account for the latest booking and refund status. A cancelled ticket cannot be used for boarding.',
  };
}
export async function bookingNotice(repo, record, event, heading, session, { channels } = {}) {
  const recipients = [
    {
      audience: 'customer',
      email: record.customer.email,
      userId: record.userId,
      phone: record.customer.phone,
    },
    { audience: 'admin' },
  ];
  for (const target of recipients)
    await enqueueNotice(
      repo,
      {
        id: `notice:${record.id}:${event}`,
        bookingId: record.id,
        ...(channels ? { channels } : {}),
        notice: {
          event,
          ...bookingNoticeDetails(record, event, target.audience, heading),
          reference: record.id,
          language: record.language,
          fields: [
            ['Booking reference', record.id],
            ['Vessel', record.boat.name],
            ['Trip date', record.trip.date],
            ['Time slot', record.trip.slot],
            ['Seats', record.trip.seats.join(', ')],
            ['Booking status', translate(record.status, {}, record.language || 'en')],
            ...(event.startsWith('cancel-request-') && target.audience === 'admin'
              ? [['Cancellation reason', record.cancellation.reason]]
              : []),
            ...(event.startsWith('cancel-reject-')
              ? [['Review decision', record.cancellation.decisionReason || '']]
              : []),
            ...(record.refund
              ? [
                  ['Refund amount', money(record.refund.amount, 'INR', record.language)],
                  ['Refund status', translate(record.refund.status, {}, record.language || 'en')],
                  ['Refund reference', record.refund.providerRefundId || record.refund.id || ''],
                  ...(record.refund.bankReference
                    ? [['Bank reference', record.refund.bankReference]]
                    : []),
                ]
              : []),
          ],
        },
        recipients: [target],
      },
      session,
    );
}
