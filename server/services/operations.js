import { OperationsRepository } from '../repositories/queries/operations.js';
/** @file Operational incident policies and delivery workflows; repositories own database operations. */
import { createHash } from 'node:crypto';
import { hostname } from 'node:os';
import { ApiError, digest } from '../errors.js';
import { enqueueNotice } from './notices.js';
import { conditions, incidentNotice, alertView } from '../operations/catalog.js';
export const instanceId = () =>
  /^[a-zA-Z0-9_-]{1,60}$/.test(process.env.OPS_INSTANCE_ID || '')
    ? process.env.OPS_INSTANCE_ID
    : 'app-' + createHash('sha256').update(hostname()).digest('hex').slice(0, 12);
export class Operations {
  constructor(repo, { instance = instanceId(), webhook = null } = {}) {
    this.persistence =
      repo.repositories?.operations || new OperationsRepository(repo.database || repo);
    this.repo = repo;
    this.instance = instance;
    this.webhook = webhook;
    this.recentHealth = new Map();
  }
  async scope(session) {
    if (this.namespace) return this.namespace;
    const schema = await this.persistence.scopeMetadataFindOne({
      session,
    });
    const configured = process.env.OPS_APPLICATION_ID;
    this.namespace = digest(
      /^[a-zA-Z0-9_-]{1,60}$/.test(configured || '')
        ? configured
        : String(schema?.instanceId || this.repo.config?.database || 'nautica'),
    ).slice(0, 24);
    return this.namespace;
  }
  async service(name, healthy) {
    const prior = this.recentHealth.get(name);
    if (prior?.healthy === healthy && Date.now() - prior.at < 60000) return;
    this.recentHealth.set(name, {
      healthy,
      at: Date.now(),
    });
    if (!['razorpay', 'identity', 'smtp', 'textbee', 'documents'].includes(name)) return;
    await this.persistence.serviceServiceHealthUpdateOne({
      instance: this.instance,
      instance2: this.instance,
      name,
      healthy,
    });
  }
  async observe(key, code, count, { notify = true, source = null } = {}) {
    if (!conditions[code] || !Number.isSafeInteger(count) || count < 0)
      throw new Error('Invalid operational condition.');
    return this.repo.transaction(async (session) => {
      let row = await this.persistence.observeOperationalAlertsFindOne({
        key,
        session,
      });
      const active = count > 0;
      if (!row && !active) return;
      if (!row)
        row = {
          _id: key,
          code,
          severity: conditions[code].severity,
          status: 'resolved',
          episode: 0,
          revision: 0,
        };
      const opening = active && row.status === 'resolved',
        closing = !active && row.status !== 'resolved';
      if (opening) {
        row.episode++;
        row.status = 'open';
        row.firstSeen = new Date();
        delete row.acknowledgedAt;
        delete row.acknowledgedBy;
        delete row.resolvedAt;
      }
      if (closing) {
        row.status = 'resolved';
        row.resolvedAt = new Date();
      }
      if (source) row.source = source;
      const changed = opening || closing || row.count !== count;
      row.count = count;
      row.lastSeen = new Date();
      if (changed) row.revision++;
      await this.persistence.observeOperationalAlertsReplaceOne({
        key,
        row,
        session,
      });
      if (opening || closing) {
        const state = closing ? 'resolved' : 'open',
          id =
            'ops:' +
            (await this.scope(session)) +
            ':' +
            digest(key) +
            ':' +
            row.episode +
            ':' +
            state;
        await this.persistence.observeOperationsAuditInsertOne({
          id,
          key,
          row,
          state,
          code,
          session,
        });
        if (notify && code !== 'alert_delivery')
          await enqueueNotice(
            this.repo,
            {
              id,
              notice: incidentNotice(row, state),
              recipients: [
                {
                  audience: 'admin',
                },
              ],
            },
            session,
          );
        if (notify && this.webhook?.enabled)
          await this.persistence.observeOpsWebhooksUpdateOne({
            id,
            key,
            code,
            row,
            state,
            count,
            session,
          });
      }
      return alertView(row);
    });
  }
  async list(query = {}) {
    const offset = Math.max(0, Math.min(100000, parseInt(query.offset) || 0));
    return this.repo.transaction(async (session) => ({
      alerts: (
        await this.persistence.listOperationalAlertsFind({
          session,
          offset,
          query,
        })
      ).map(alertView),
      total: await this.persistence.listOperationalAlertsCountDocuments({
        session,
        query,
      }),
      offset,
      limit: 50,
      instances: await this.persistence.listOpsInstancesFind({
        session,
      }),
    }));
  }
  async acknowledge(id, username, input) {
    return this.repo.transaction(async (session) => {
      const row = await this.persistence.acknowledgeOperationalAlertsFindOne({
        id,
        session,
      });
      if (!row) throw new ApiError(404, 'Incident not found.');
      if (row.status === 'resolved')
        throw new ApiError(409, 'This incident has already recovered.');
      if (row.status === 'acknowledged') return alertView(row);
      if (row.revision !== input?.revision)
        throw new ApiError(409, 'Incident changed. Refresh before acknowledging.');
      row.status = 'acknowledged';
      row.acknowledgedAt = new Date();
      row.acknowledgedBy = username;
      row.revision++;
      await this.persistence.acknowledgeOperationalAlertsReplaceOne({
        id,
        row,
        session,
      });
      await this.persistence.acknowledgeOperationsAuditInsertOne({
        id,
        row,
        username,
        session,
      });
      return alertView(row);
    });
  }
  async retire(id, username, input) {
    await this.repo.transaction(async (session) => {
      const row = await this.persistence.retireOpsInstancesFindOne({
        id,
        session,
      });
      if (!row) throw new ApiError(404, 'App instance not found.');
      if (
        +row.lastSeen >= Date.now() - 300000 ||
        new Date(row.lastSeen).toISOString() !== input?.lastSeen
      )
        throw new ApiError(409, 'Only an unchanged stopped instance can be retired.');
      await this.persistence.retireOpsInstancesUpdateOne({
        id,
        session,
      });
      await this.persistence.retireOperationsAuditInsertOne({
        id,
        username,
        session,
      });
    });
    return {
      ok: true,
    };
  }
  async retryDelivery(username) {
    return this.repo.transaction(async (session) => {
      const email = await this.persistence.retryDeliveryOutboxUpdateMany({
        session,
      });
      const sms = await this.persistence.retryDeliverySmsOutboxUpdateMany({
        session,
      });
      const webhook = await this.persistence.retryDeliveryOpsWebhooksUpdateMany({
        session,
      });
      await this.persistence.retryDeliveryOperationsAuditInsertOne({
        username,
        session,
      });
      return {
        email: email.modifiedCount,
        sms: sms.modifiedCount,
        webhook: webhook.modifiedCount,
      };
    });
  }
  async history(id) {
    return {
      events: await this.persistence.historyOperationsAuditFind({
        id,
      }),
    };
  }
  async scan() {
    await this.scope();
    await this.persistence.scanOpsInstancesUpdateOne({
      instance: this.instance,
    });
    const counts = await this.persistence.countMonitoringConditions({
      now: Date.now(),
    });
    for (const [code, value] of counts)
      await this.observe(
        code,
        code,
        ['admin_auth_failures', 'payment_failures'].includes(code)
          ? value >= 5
            ? value
            : 0
          : value,
        {
          notify: code !== 'alert_delivery',
        },
      );
    let invalidKeys = this.repo.mfa.configured ? 0 : 1;
    if (this.repo.mfa.configured)
      for await (const admin of this.persistence.scanAdminsFind()) {
        try {
          this.repo.mfa.box.open(admin.mfa.secret, admin.id);
        } catch {
          invalidKeys++;
        }
      }
    await this.observe(
      'mfa:' + digest(this.instance).slice(0, 24),
      'admin_mfa_unavailable',
      invalidKeys,
      {
        source: this.instance,
      },
    );
    for await (const alert of this.persistence.scanOperationalAlertsFind()) {
      if (
        alert.source &&
        (await this.persistence.scanOpsInstancesFindOne({
          alert,
        }))
      )
        await this.observe(alert._id, alert.code, 0);
    }
    for await (const health of this.persistence.scanServiceHealthFind()) {
      await this.observe(
        'service:' + digest(health._id).slice(0, 24),
        health.service,
        health.healthy ||
          (await this.persistence.scanOpsInstancesFindOne2({
            health,
          }))
          ? 0
          : 1,
        {
          source: health.instance,
        },
      );
    }
    for await (const item of this.persistence.scanOpsInstancesFind()) {
      await this.observe(
        'instance:' + digest(item._id).slice(0, 24),
        'worker_stale',
        !item.retiredAt && +item.lastSeen < Date.now() - 300000 ? 1 : 0,
        {
          source: item._id,
        },
      );
    }
  }
  async deliver({ shouldStop = () => false } = {}) {
    if (!this.webhook?.enabled) return;
    await this.persistence.deliverOpsWebhooksUpdateMany();
    for (let i = 0; i < 10 && !shouldStop(); i++) {
      const job = await this.persistence.deliverOpsWebhooksFindOneAndUpdate({});
      if (!job) break;
      let success = false;
      try {
        success = await this.webhook.send(job.event, job._id);
      } catch {}
      this.webhookStatus = {
        ...this.webhookStatus,
        [success ? 'lastSuccessAt' : 'lastFailureAt']: Date.now(),
      };
      await this.persistence.deliverOpsWebhooksUpdateOne({
        job,
        success,
      });
    }
  }
}
