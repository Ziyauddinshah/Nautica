/** @file Notification attempt metadata only; audit failures never trigger another provider send. */
import { digest } from '../errors.js';
export function deliveryActivity(activity, channel) {
  return async (job, state, result) => {
    if (!activity || result?.modifiedCount === 0) return;
    const status = [
      'sent',
      'accepted',
      'pending',
      'dispatched',
      'delivered',
      'failed',
      'unknown',
      'suppressed',
    ].includes(state)
      ? state
      : 'unknown';
    try {
      await activity.record({
        id:
          'delivery:' +
          channel +
          ':' +
          digest(String(job._id)) +
          ':' +
          (job.attempts || 0) +
          ':' +
          status,
        category: 'delivery',
        action: channel + '.' + status,
        actor: 'worker:' + channel,
        entityId: job.bookingId || null,
      });
    } catch {
      console.error('ACTIVITY_DELIVERY_RECORD_UNAVAILABLE');
    }
  };
}
