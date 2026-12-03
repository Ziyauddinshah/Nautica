import { deliveryActivity } from './delivery-activity.js';
import { DeliveryRecordsService } from './delivery-records.js';
/** @file Fenced shared email delivery with injected SMTP transport and bounded retries. */
import { noticeMessage } from '../aftercare/notices.js';
import nodemailer from 'nodemailer';
import {
  emailConfig,
  smtpOptions,
  confirmationMessage,
  passwordResetMessage,
} from './email-content.js';
// SMTP is replaceable; a database lease coordinates workers on every application replica.
export function createSharedEmailService(
  store,
  {
    config = emailConfig(),
    transport,
    onHealth = () => {},
    onActivity = deliveryActivity(store.application?.activity, 'email'),
    records = store.application ? new DeliveryRecordsService(store.application) : null,
  } = {},
) {
  const report = (value) => {
    try {
      Promise.resolve(onHealth(value)).catch(() => {});
    } catch {}
  };
  const mailer = config.configured
    ? transport || nodemailer.createTransport(smtpOptions(config))
    : null;
  async function sendMail(message) {
    try {
      const result = await mailer.sendMail(message);
      report(true);
      return result;
    } catch (error) {
      report(['EENVELOPE', 'ENOPRCPT', 'EMESSAGE'].includes(error?.code));
      throw error;
    }
  }
  let timer,
    running = null,
    stopped = false;
  const resetSends = new Set();
  const status = () => ({
    passwordResetEnabled: Boolean(config.configured && config.siteOrigin),
    siteOrigin: config.siteOrigin,
    enabled: config.enabled,
    configured: config.configured,
    reason: config.reason,
  });
  const auditDelivery = async (...values) => {
    try {
      await onActivity(...values);
    } catch {
      console.error('ACTIVITY_DELIVERY_RECORD_UNAVAILABLE');
    }
  };
  async function drain() {
    if (stopped || !mailer) return;
    for (let count = 0; count < 20 && !stopped; count++) {
      const job = await store.claim();
      if (!job) break;
      try {
        const record = records ? await records.record(job, 'email') : await store.record(job);
        if (record?.holdForVerification) {
          await store.deferForVerification(job);
          continue;
        }
        if (record?.suppress || (!record?.notice && record?.status === 'cancelled')) {
          await store.suppress(job);
          continue;
        }
        const recipient =
          record?.recipientOverride ||
          job.recipient ||
          (job.audience === 'admin' ? config.adminTo : null);
        if (!record || !recipient) throw new Error('Invalid email job.');
        const result = await sendMail(
          record.notice
            ? noticeMessage(record.notice, config, recipient, job.messageId)
            : confirmationMessage(record, job.audience, config, recipient, job.messageId),
        );
        if (
          !result.accepted?.some(
            (value) =>
              (typeof value === 'string' ? value : value.address)?.toLowerCase() ===
              recipient.toLowerCase(),
          )
        )
          throw new Error('Recipient not accepted.');
        await auditDelivery(job, 'sent', await store.succeed(job));
      } catch (error) {
        // Store only a non-sensitive category, never provider responses or message contents.
        await auditDelivery(job, 'failed', await store.fail(job));
      }
    }
  }
  function kick() {
    if (running) return running;
    running = drain()
      .catch(() => {
        console.error('Email delivery paused; shared jobs remain queued.');
      })
      .finally(() => {
        running = null;
      });
    return running;
  }
  async function retry(id) {
    if (!config.configured) throw new Error('Email service is unavailable.');
    await store.retry(id);
    kick();
  }
  function sendPasswordReset(job) {
    if (!mailer || !config.siteOrigin || stopped) return Promise.resolve(false);
    const pending = Promise.resolve()
      .then(() => sendMail(passwordResetMessage(job.user, job.link, config, job.language)))
      .then((result) =>
        Boolean(
          result.accepted?.some(
            (value) =>
              (typeof value === 'string' ? value : value.address)?.toLowerCase() ===
              job.user.email.toLowerCase(),
          ),
        ),
      )
      .catch(() => false)
      .finally(() => resetSends.delete(pending));
    resetSends.add(pending);
    return pending;
  }
  return {
    async verify() {
      if (!mailer || typeof mailer.verify !== 'function')
        throw new Error('SMTP verification unavailable.');
      return mailer.verify();
    },
    status,
    kick,
    drain: kick,
    retry,
    sendPasswordReset,
    sendVerification(job) {
      if (!mailer || stopped) return Promise.resolve(false);
      const hi = job.language === 'hi',
        subject = hi ? 'Nautica: अपना ईमेल सत्यापित करें' : 'Nautica: verify your email';
      const text =
        (hi
          ? 'इस खाते का ईमेल सत्यापित करने के लिए लिंक खोलें और उसी खाते में साइन इन करें। लिंक 15 मिनट तक मान्य है। अनुरोध नहीं किया तो इसे अनदेखा करें।'
          : 'To verify this account email, open the link and sign in to the same account. This link expires in 15 minutes. If you did not request it, ignore this message.') +
        '\n\n' +
        job.link;
      const body = job.code
        ? (hi ? 'आपका Nautica ईमेल सत्यापन कोड: ' : 'Your Nautica email verification code: ') +
          job.code +
          '\n' +
          (hi
            ? 'यह कोड 10 मिनट तक मान्य है। इसे किसी के साथ साझा न करें।'
            : 'Valid for 10 minutes. Enter it on the signed-in Nautica page. Do not share it.')
        : text;
      const pending = Promise.resolve()
        .then(() => sendMail({ from: config.user, to: job.email, subject, text: body }))
        .then(() => true)
        .catch(() => false)
        .finally(() => resetSends.delete(pending));
      resetSends.add(pending);
      return pending;
    },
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
