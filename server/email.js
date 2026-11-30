import {
  emailConfig,
  smtpOptions,
  passwordResetMessage,
  confirmationMessage,
} from './services/email-content.js';
export {
  emailConfig,
  trustedResetOrigin,
  passwordResetMessage,
  smtpOptions,
  confirmationMessage,
} from './services/email-content.js';
/** @file Email settings, notice rendering and legacy notification test support. */
import nodemailer from 'nodemailer';
import { randomUUID } from 'node:crypto';

const address = (value) =>
  typeof value === 'string' &&
  value.length <= 254 &&
  /^[^\s@<>\r\n]+@[^\s@<>\r\n]+\.[^\s@<>\r\n]+$/.test(value);
const MAX_ATTEMPTS = 5;
const RETRY_DELAYS = [60000, 300000, 900000, 3600000, 21600000];

export function notificationsFor(db, bookingId) {
  return db
    .prepare(
      'SELECT audience,status,attempts,last_error_code AS errorCode,sent_at AS sentAt,next_attempt_at AS nextAttemptAt FROM email_outbox WHERE booking_id=? ORDER BY audience',
    )
    .all(bookingId);
}
function safeError(error) {
  if (error?.code === 'EAUTH') return 'SMTP_AUTH_FAILED';
  if (['ECONNECTION', 'ECONNREFUSED', 'ETIMEDOUT', 'ESOCKET', 'EDNS'].includes(error?.code))
    return 'SMTP_CONNECTION_FAILED';
  if (['EENVELOPE', 'EMESSAGE'].includes(error?.code)) return 'SMTP_RECIPIENT_OR_MESSAGE_REJECTED';
  return 'SMTP_SEND_FAILED';
}
export function createEmailService(
  db,
  { config = emailConfig(), transport, now = () => Date.now() } = {},
) {
  const mailer = config.configured
    ? transport || nodemailer.createTransport(smtpOptions(config))
    : null;
  let timer,
    busy = false,
    stopped = false,
    running = Promise.resolve();
  const resetSends = new Set();
  function status() {
    return {
      passwordResetEnabled: !!(config.configured && config.siteOrigin),
      siteOrigin: config.siteOrigin || null,
      enabled: config.enabled,
      configured: config.configured,
      reason: config.reason,
      sender: config.configured ? config.user : null,
      adminRecipient: config.configured ? config.adminTo : null,
    };
  }
  function claim() {
    db.exec('BEGIN IMMEDIATE');
    try {
      const time = now();
      db.prepare(
        "UPDATE email_outbox SET status='failed',lease_until=0,last_error_code='SMTP_DELIVERY_UNKNOWN' WHERE status='sending' AND lease_until<=? AND attempts>=?",
      ).run(time, MAX_ATTEMPTS);
      const job = db
        .prepare(
          `SELECT * FROM email_outbox WHERE attempts<? AND ((status IN ('pending','failed') AND next_attempt_at<=?) OR (status='sending' AND lease_until<=?)) ORDER BY id LIMIT 1`,
        )
        .get(MAX_ATTEMPTS, time, time);
      if (!job) {
        db.exec('COMMIT');
        return null;
      }
      const recipient = job.recipient || (job.audience === 'admin' ? config.adminTo : null);
      if (!recipient || !address(recipient)) throw new Error('Invalid notification destination.');
      const messageId = job.message_id || `<${randomUUID()}@${config.user.split('@')[1]}>`;
      db.prepare(
        "UPDATE email_outbox SET status='sending',attempts=attempts+1,lease_until=?,recipient=?,message_id=? WHERE id=?",
      ).run(time + 120000, recipient, messageId, job.id);
      db.exec('COMMIT');
      return { ...job, attempts: job.attempts + 1, recipient, message_id: messageId };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  async function drain() {
    if (stopped || busy || !mailer) return;
    busy = true;
    try {
      // Bound each pass so a growing queue yields back to the application.
      for (let count = 0; count < 20 && !stopped; count++) {
        const job = claim();
        if (!job) break;
        try {
          const row = db.prepare('SELECT record FROM bookings WHERE id=?').get(job.booking_id);
          const message = confirmationMessage(
            JSON.parse(row.record),
            job.audience,
            config,
            job.recipient,
            job.message_id,
          );
          const result = await mailer.sendMail(message);
          if (
            !result.accepted?.some(
              (value) =>
                (typeof value === 'string' ? value : value.address)?.toLowerCase() ===
                job.recipient.toLowerCase(),
            )
          )
            throw Object.assign(new Error('SMTP did not accept recipient.'), { code: 'EENVELOPE' });
          db.prepare(
            "UPDATE email_outbox SET status='sent',sent_at=?,lease_until=0,last_error_code=NULL WHERE id=?",
          ).run(new Date(now()).toISOString(), job.id);
        } catch (error) {
          db.prepare(
            "UPDATE email_outbox SET status='failed',lease_until=0,last_error_code=?,next_attempt_at=? WHERE id=?",
          ).run(
            safeError(error),
            now() + RETRY_DELAYS[Math.min(job.attempts - 1, RETRY_DELAYS.length - 1)],
            job.id,
          );
        }
      }
    } finally {
      busy = false;
    }
  }
  function kick() {
    if (busy) return running;
    // This always handles rejection: SMTP/worker failures must not reject a booking request.
    running = drain().catch(() => {
      console.error('Email queue processing failed; queued notifications remain in the database.');
    });
    return running;
  }
  function retry(bookingId) {
    if (!config.configured)
      throw new Error('Configure Gmail SMTP on the server before retrying email.');
    db.prepare(
      "UPDATE email_outbox SET status='pending',attempts=0,next_attempt_at=0,lease_until=0,last_error_code=NULL WHERE booking_id=? AND status='failed'",
    ).run(bookingId);
    kick();
  }
  function sendPasswordReset(job) {
    if (!mailer || !config.siteOrigin || stopped) return Promise.resolve(false);
    // No token or message body is persisted or logged. Reset requests may be repeated after a process restart.
    const pending = Promise.resolve()
      .then(() => mailer.sendMail(passwordResetMessage(job.user, job.link, config, job.language)))
      .then((result) => {
        if (
          !result.accepted?.some(
            (value) =>
              (typeof value === 'string' ? value : value.address)?.toLowerCase() ===
              job.user.email.toLowerCase(),
          )
        )
          throw new Error('Recipient not accepted.');
        return true;
      })
      .catch(() => {
        console.error('Password reset email could not be sent. Check Gmail SMTP settings.');
        return false;
      })
      .finally(() => resetSends.delete(pending));
    resetSends.add(pending);
    return pending;
  }
  return {
    status,
    kick,
    drain,
    retry,
    sendPasswordReset,
    start() {
      stopped = false;
      kick();
      timer = setInterval(kick, 15000);
      timer.unref?.();
    },
    async stop() {
      stopped = true;
      clearInterval(timer);
      await running;
      await Promise.allSettled([...resetSends]);
      mailer?.close?.();
    },
  };
}
