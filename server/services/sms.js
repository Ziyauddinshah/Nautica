import { deliveryActivity } from './delivery-activity.js';
import { DeliveryRecordsService } from './delivery-records.js';
/** @file Shared SMS send/poll coordination that distinguishes failure from unknown acceptance. */
import { noticeSms } from '../aftercare/notices.js';
import { bookingSms } from '../domain/sms.js';
import { smsPhone, SmsError } from './textbee.js';
export function createSmsService(
  store,
  gateway,
  {
    records = store.application ? new DeliveryRecordsService(store.application) : null,
    onActivity = deliveryActivity(store.application?.activity, 'sms'),
  } = {},
) {
  let running = null,
    timer,
    stopped = false;
  const status = () => ({ configured: gateway.enabled });
  const auditDelivery = async (...values) => {
    try {
      await onActivity(...values);
    } catch {
      console.error('ACTIVITY_DELIVERY_RECORD_UNAVAILABLE');
    }
  };
  async function drain() {
    if (stopped || !gateway.enabled) return;
    for (let index = 0; index < 20 && !stopped; index++) {
      const job = await store.claim();
      if (!job) break;
      try {
        const record = records ? await records.record(job, 'sms') : await store.record(job);
        if (record?.suppress || (!record?.notice && record?.status === 'cancelled')) {
          await store.suppress(job);
          continue;
        }
        const recipient = smsPhone(
          job.audience === 'admin'
            ? gateway.config.adminTo
            : record?.recipientOverride || job.recipient,
          gateway.config.countryCode,
        );
        if (!record || !recipient) throw new SmsError('SMS_INVALID_RECIPIENT');
        const result = await gateway.send(
          recipient,
          record.notice ? noticeSms(record.notice) : bookingSms(record, job.audience),
        );
        await auditDelivery(
          job,
          'accepted',
          await store.accepted(job, recipient, result.batchId, gateway.config.deviceId),
        );
      } catch (error) {
        const failed =
          error instanceof SmsError ? error : new SmsError('SMS_SEND_UNKNOWN', { unknown: true });
        await auditDelivery(
          job,
          failed.unknown ? 'unknown' : 'failed',
          await store.fail(job, failed),
        );
      }
    }
    for (let index = 0; index < 20 && !stopped; index++) {
      const job = await store.claimPoll();
      if (!job) break;
      // Never poll the same batch through a different sender device after a config change.
      if (job.deviceId !== gateway.config.deviceId) continue;
      try {
        const result = await gateway.status(job.batchId, job.recipient);
        await auditDelivery(job, result.status, await store.polled(job, result.status));
      } catch {
        /* Read-only polling can safely be retried; no SMS is resent. */
      }
    }
  }
  function kick() {
    if (running) return running;
    running = drain()
      .catch(() => {
        console.error('SMS worker paused; jobs remain in shared storage.');
      })
      .finally(() => {
        running = null;
      });
    return running;
  }
  return {
    status,
    kick,
    drain: kick,
    async retry(id) {
      if (!gateway.enabled) throw new Error('SMS service is unavailable.');
      await store.retry(id);
      kick();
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
    },
  };
}
