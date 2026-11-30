import { digest } from '../../errors.js';
import { randomUUID } from 'node:crypto';
/** @file operations persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class OperationsRepository extends MongoQueryRepository {
  async countMonitoringConditions({ now }) {
    const conditionsToCount = [
      [
        'payment_failures',
        'payment_failures',
        {
          at: {
            $gte: new Date(now - 900000),
          },
        },
      ],
      [
        'payment_attention',
        'payments',
        {
          status: 'refund_required',
        },
      ],
      [
        'refund_attention',
        'refunds',
        {
          status: {
            $in: ['unknown', 'failed', 'manual_review'],
          },
        },
      ],
      [
        'refund_stalled',
        'refunds',
        {
          status: 'pending',
          createdAt: {
            $lt: new Date(now - 7 * 86400000).toISOString(),
          },
        },
      ],
      [
        'notification_failures',
        'outbox',
        {
          status: 'failed',
          event: {
            $ne: 'operational_alert',
          },
        },
      ],
      [
        'notification_failures',
        'sms_outbox',
        {
          status: {
            $in: ['failed', 'unknown', 'delivery_unknown'],
          },
          event: {
            $ne: 'operational_alert',
          },
        },
      ],
      [
        'notification_backlog',
        'outbox',
        {
          status: 'pending',
          event: {
            $ne: 'operational_alert',
          },
          $or: [
            {
              createdAt: {
                $lt: new Date(now - 900000).toISOString(),
              },
            },
            {
              createdAt: {
                $exists: false,
              },
            },
          ],
        },
      ],
      [
        'notification_backlog',
        'sms_outbox',
        {
          status: 'pending',
          event: {
            $ne: 'operational_alert',
          },
          createdAt: {
            $lt: new Date(now - 900000).toISOString(),
          },
        },
      ],
      [
        'admin_setup',
        'admins',
        {
          'mfa.secret': {
            $exists: false,
          },
        },
      ],
      [
        'admin_recovery',
        'security_events',
        {
          action: 'admin_recovery_used',
          at: {
            $gte: new Date(now - 86400000),
          },
        },
      ],
      [
        'admin_auth_failures',
        'security_events',
        {
          action: {
            $in: ['admin_password_failed', 'admin_mfa_failed'],
          },
          at: {
            $gte: new Date(now - 900000),
          },
        },
      ],
      [
        'alert_delivery',
        'outbox',
        {
          event: 'operational_alert',
          status: 'failed',
        },
      ],
      [
        'alert_delivery',
        'sms_outbox',
        {
          event: 'operational_alert',
          status: {
            $in: ['failed', 'unknown'],
          },
        },
      ],
      [
        'alert_delivery',
        'ops_webhooks',
        {
          status: 'failed',
          attempts: {
            $gte: 5,
          },
        },
      ],
    ];
    const counts = new Map();
    for (const [code, collection, filter] of conditionsToCount)
      counts.set(
        code,
        (counts.get(code) || 0) +
          (await this.scanRecordsCountDocuments({
            collection,
            filter,
          })),
      );
    return counts;
  }
  scopeMetadataFindOne({ session }) {
    return this.collection('metadata').findOne(
      {
        _id: 'schema',
      },
      {
        session,
      },
    );
  }
  serviceServiceHealthUpdateOne({ instance, instance2, name, healthy }) {
    return this.collection('service_health').updateOne(
      {
        _id: instance + ':' + name,
      },
      {
        $set: {
          instance: instance2,
          service: name,
          healthy,
          checkedAt: new Date(),
        },
      },
      {
        upsert: true,
      },
    );
  }
  observeOperationalAlertsFindOne({ key, session }) {
    return this.collection('operational_alerts').findOne(
      {
        _id: key,
      },
      {
        session,
      },
    );
  }
  observeOperationalAlertsReplaceOne({ key, row, session }) {
    return this.collection('operational_alerts').replaceOne(
      {
        _id: key,
      },
      row,
      {
        session,
        upsert: true,
      },
    );
  }
  observeOperationsAuditInsertOne({ id, key, row, state, code, session }) {
    return this.collection('operations_audit').insertOne(
      {
        _id: id,
        incident: key,
        episode: row.episode,
        action: state,
        at: new Date(),
        code,
      },
      {
        session,
      },
    );
  }
  observeOpsWebhooksUpdateOne({ id, key, code, row, state, count, session }) {
    return this.collection('ops_webhooks').updateOne(
      {
        _id: id,
      },
      {
        $setOnInsert: {
          status: 'pending',
          attempts: 0,
          nextAttemptAt: 0,
          leaseUntil: 0,
          event: {
            eventId: id,
            incidentId: key,
            code,
            severity: row.severity,
            state,
            episode: row.episode,
            count,
            ...(row.source
              ? {
                  source: row.source,
                }
              : {}),
            at: new Date().toISOString(),
          },
        },
      },
      {
        upsert: true,
        session,
      },
    );
  }
  listOperationalAlertsFind({ session, offset, query }) {
    const filter =
      query.status === 'active'
        ? {
            status: {
              $ne: 'resolved',
            },
          }
        : {};
    return this.collection('operational_alerts')
      .find(filter, {
        session,
      })
      .sort({
        status: 1,
        lastSeen: -1,
        _id: 1,
      })
      .skip(offset)
      .limit(50)
      .toArray();
  }
  listOperationalAlertsCountDocuments({ session, query }) {
    const filter =
      query.status === 'active'
        ? {
            status: {
              $ne: 'resolved',
            },
          }
        : {};
    return this.collection('operational_alerts').countDocuments(filter, {
      session,
    });
  }
  listOpsInstancesFind({ session }) {
    return this.collection('ops_instances')
      .find(
        {
          retiredAt: {
            $exists: false,
          },
        },
        {
          session,
          projection: {
            _id: 1,
            lastSeen: 1,
          },
        },
      )
      .sort({
        _id: 1,
      })
      .limit(100)
      .toArray();
  }
  acknowledgeOperationalAlertsFindOne({ id, session }) {
    return this.collection('operational_alerts').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  acknowledgeOperationalAlertsReplaceOne({ id, row, session }) {
    return this.collection('operational_alerts').replaceOne(
      {
        _id: id,
      },
      row,
      {
        session,
      },
    );
  }
  acknowledgeOperationsAuditInsertOne({ id, row, username, session }) {
    return this.collection('operations_audit').insertOne(
      {
        _id: randomUUID(),
        incident: id,
        episode: row.episode,
        action: 'acknowledged',
        actor: username,
        at: new Date(),
      },
      {
        session,
      },
    );
  }
  retireOpsInstancesFindOne({ id, session }) {
    return this.collection('ops_instances').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  retireOpsInstancesUpdateOne({ id, session }) {
    return this.collection('ops_instances').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          retiredAt: new Date(),
        },
      },
      {
        session,
      },
    );
  }
  retireOperationsAuditInsertOne({ id, username, session }) {
    return this.collection('operations_audit').insertOne(
      {
        _id: randomUUID(),
        incident: 'instance:' + digest(id).slice(0, 24),
        action: 'retired',
        actor: username,
        at: new Date(),
      },
      {
        session,
      },
    );
  }
  retryDeliveryOutboxUpdateMany({ session }) {
    return this.collection('outbox').updateMany(
      {
        event: 'operational_alert',
        status: 'failed',
      },
      {
        $set: {
          status: 'pending',
          attempts: 0,
          nextAttemptAt: 0,
          leaseUntil: 0,
        },
      },
      {
        session,
      },
    );
  }
  retryDeliverySmsOutboxUpdateMany({ session }) {
    return this.collection('sms_outbox').updateMany(
      {
        event: 'operational_alert',
        status: 'failed',
        batchId: {
          $exists: false,
        },
      },
      {
        $set: {
          status: 'pending',
          attempts: 0,
          nextAttemptAt: 0,
        },
      },
      {
        session,
      },
    );
  }
  retryDeliveryOpsWebhooksUpdateMany({ session }) {
    return this.collection('ops_webhooks').updateMany(
      {
        status: 'failed',
      },
      {
        $set: {
          status: 'pending',
          attempts: 0,
          nextAttemptAt: 0,
          leaseUntil: 0,
        },
      },
      {
        session,
      },
    );
  }
  retryDeliveryOperationsAuditInsertOne({ username, session }) {
    return this.collection('operations_audit').insertOne(
      {
        _id: randomUUID(),
        incident: 'alert_delivery',
        action: 'delivery_retry',
        actor: username,
        at: new Date(),
      },
      {
        session,
      },
    );
  }
  historyOperationsAuditFind({ id }) {
    return this.collection('operations_audit')
      .find(
        {
          incident: id,
        },
        {
          projection: {
            _id: 0,
            action: 1,
            actor: 1,
            at: 1,
            episode: 1,
            code: 1,
          },
        },
      )
      .sort({
        at: -1,
      })
      .limit(100)
      .toArray();
  }
  scanOpsInstancesUpdateOne({ instance }) {
    return this.collection('ops_instances').updateOne(
      {
        _id: instance,
      },
      {
        $set: {
          lastSeen: new Date(),
        },
        $unset: {
          retiredAt: '',
        },
      },
      {
        upsert: true,
      },
    );
  }
  scanRecordsCountDocuments({ collection, filter }) {
    return this.collection(collection).countDocuments(filter);
  }
  async *scanAdminsFind() {
    yield* this.collection('admins').find({
      'mfa.secret': {
        $exists: true,
      },
    });
  }
  async *scanOperationalAlertsFind() {
    yield* this.collection('operational_alerts').find({
      code: 'admin_mfa_unavailable',
      status: {
        $ne: 'resolved',
      },
    });
  }
  scanOpsInstancesFindOne({ alert }) {
    return this.collection('ops_instances').findOne({
      _id: alert.source,
      retiredAt: {
        $exists: true,
      },
    });
  }
  async *scanServiceHealthFind() {
    yield* this.collection('service_health').find({});
  }
  scanOpsInstancesFindOne2({ health }) {
    return this.collection('ops_instances').findOne({
      _id: health.instance,
      retiredAt: {
        $exists: true,
      },
    });
  }
  async *scanOpsInstancesFind() {
    yield* this.collection('ops_instances').find({});
  }
  deliverOpsWebhooksUpdateMany() {
    return this.collection('ops_webhooks').updateMany(
      {
        status: 'sending',
        attempts: {
          $gte: 5,
        },
        $expr: {
          $lte: [
            '$leaseUntil',
            {
              $toLong: '$$NOW',
            },
          ],
        },
      },
      {
        $set: {
          status: 'failed',
          leaseUntil: 0,
        },
        $unset: {
          leaseToken: '',
        },
      },
    );
  }
  deliverOpsWebhooksFindOneAndUpdate({}) {
    return this.collection('ops_webhooks').findOneAndUpdate(
      {
        attempts: {
          $lt: 5,
        },
        $or: [
          {
            status: {
              $in: ['pending', 'failed'],
            },
            $expr: {
              $lte: [
                '$nextAttemptAt',
                {
                  $toLong: '$$NOW',
                },
              ],
            },
          },
          {
            status: 'sending',
            $expr: {
              $lte: [
                '$leaseUntil',
                {
                  $toLong: '$$NOW',
                },
              ],
            },
          },
        ],
      },
      [
        {
          $set: {
            status: 'sending',
            leaseToken: randomUUID(),
            leaseUntil: {
              $add: [
                {
                  $toLong: '$$NOW',
                },
                30000,
              ],
            },
            attempts: {
              $add: ['$attempts', 1],
            },
          },
        },
      ],
      {
        returnDocument: 'after',
      },
    );
  }
  deliverOpsWebhooksUpdateOne({ job, success }) {
    return this.collection('ops_webhooks').updateOne(
      {
        _id: job._id,
        leaseToken: job.leaseToken,
      },
      {
        $set: {
          status: success ? 'sent' : 'failed',
          nextAttemptAt: Date.now() + 60000 * job.attempts,
          leaseUntil: 0,
        },
        $unset: {
          leaseToken: '',
        },
      },
    );
  }
}
