/** @file Cached health registry: bounded safe probes, readiness and timestamped replica evidence. */
import { digest } from '../errors.js';
import { ServiceHealthRepository } from '../repositories/queries/service-health.js';
const bounded = async (work, timeout = 5000) => {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(work),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Timed out.')), timeout);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};
const timestamp = (value) => {
  const date = new Date(value);
  return value && Number.isFinite(+date) ? date.toISOString() : null;
};
export class ServiceHealth {
  constructor(
    repo,
    {
      entries = [],
      now = () => Date.now(),
      cacheMs = 60000,
      probeTimeoutMs = 5000,
      persistence,
    } = {},
  ) {
    this.instance = repo.ops?.instance;
    this.persistence = persistence || new ServiceHealthRepository(repo.database || repo);
    this.entries = entries;
    this.now = now;
    this.cacheMs = cacheMs;
    this.probeTimeoutMs = probeTimeoutMs;
    this.cached = null;
    this.running = null;
  }
  async snapshot() {
    if (this.cached && this.now() - this.cached.at < this.cacheMs) return this.cached.value;
    if (this.running) return this.running;
    this.running = this.check()
      .then((value) => {
        this.cached = { at: this.now(), value };
        return value;
      })
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }
  async check() {
    const now = this.now();
    let evidence;
    try {
      evidence = await bounded(() => this.persistence.snapshot());
    } catch {}
    const builtin = [
      ['api', 'Application API'],
      ['database', 'Shared database'],
      ['sessions', 'User sessions and rate limits'],
      ['inventory', 'Seat inventory and bookings'],
      ['fleet', 'Fleet and owner registry'],
      ['ledger', 'Payment and refund records'],
      ['documents-store', 'Private document quarantine'],
      ['outbox', 'Email and SMS outbox'],
    ].map(([id, name]) => ({
      id,
      name,
      type: 'built-in',
      status:
        id === 'api' || evidence
          ? evidence?.incidents.some((item) =>
              (id === 'outbox'
                ? ['notification_failures', 'notification_backlog', 'alert_delivery']
                : id === 'ledger'
                  ? ['payment_attention', 'refund_attention', 'refund_stalled']
                  : []
              ).includes(item._id),
            )
            ? 'degraded'
            : 'healthy'
          : 'unavailable',
      evidence: id === 'api' ? 'Request served' : 'Database dependency check',
      checkedAt: new Date(now).toISOString(),
    }));
    const services = await Promise.all(
      this.entries.map(async (entry) => {
        const row = {
          id: entry.id,
          name: entry.name,
          type: entry.type || 'integration',
          status: 'not-checked',
          evidence: 'No recent operational evidence',
          checkedAt: null,
        };
        if (!entry.enabled)
          return { ...row, status: 'disabled', evidence: 'Disabled by configuration' };
        if (!entry.configured)
          return { ...row, status: 'not-configured', evidence: 'Configuration incomplete' };
        if (entry.probe) {
          try {
            if ((await bounded(entry.probe, this.probeTimeoutMs)) === false) throw new Error();
            row.status = 'healthy';
          } catch {
            row.status = 'unavailable';
          }
          row.evidence = 'Read-only connectivity check';
          row.checkedAt = new Date(now).toISOString();
        } else if (entry.state) {
          let state;
          try {
            state = entry.state();
          } catch {
            return { ...row, status: 'unavailable', evidence: 'Runtime status unavailable' };
          }
          row.checkedAt = timestamp(
            Math.max(state.lastSuccessAt || 0, state.lastFailureAt || 0) || null,
          );
          row.status =
            state.lastFailureAt &&
            (!state.lastSuccessAt || state.lastFailureAt >= state.lastSuccessAt)
              ? 'degraded'
              : state.lastSuccessAt && now - state.lastSuccessAt < 180000
                ? 'healthy'
                : 'not-checked';
          row.evidence = entry.stateEvidence || 'Worker execution evidence';
        } else if (entry.readiness) {
          row.status = 'ready';
          row.evidence = 'Configuration readiness only';
          row.checkedAt = new Date(now).toISOString();
        } else {
          const known = evidence?.observations.filter(
            (item) =>
              item.service === (entry.observation || entry.id) &&
              timestamp(item.checkedAt) &&
              now - +new Date(item.checkedAt) < 900000 &&
              evidence.instances.some(
                (instance) =>
                  instance._id === item.instance && now - +new Date(instance.lastSeen) < 300000,
              ),
          );
          if (known?.length) {
            row.status = known.some((item) => item.healthy !== true) ? 'degraded' : 'healthy';
            row.checkedAt = timestamp(known[0].checkedAt);
            row.evidence = 'Recent operational evidence';
          }
        }
        if (
          row.status === 'healthy' &&
          entry.probe &&
          evidence?.observations.some(
            (item) =>
              item.service === (entry.observation || entry.id) &&
              item.instance !== this.instance &&
              item.healthy === false &&
              now - +new Date(item.checkedAt) < 900000 &&
              evidence.instances.some(
                (instance) =>
                  instance._id === item.instance && now - +new Date(instance.lastSeen) < 300000,
              ),
          )
        ) {
          row.status = 'degraded';
          row.evidence = 'Connectivity passed; another replica reported a failure';
        }
        return row;
      }),
    );
    const replicas = (evidence?.instances || []).map((item) => ({
      id: 'replica-' + digest(String(item._id)).slice(0, 12),
      status: now - +new Date(item.lastSeen) < 300000 ? 'healthy' : 'stale',
      checkedAt: timestamp(item.lastSeen),
      services: (evidence?.observations || [])
        .filter(
          (observation) =>
            observation.instance === item._id &&
            this.entries.some((entry) => (entry.observation || entry.id) === observation.service),
        )
        .map((observation) => ({
          id: observation.service,
          name: this.entries.find(
            (entry) => (entry.observation || entry.id) === observation.service,
          ).name,
          status:
            now - +new Date(observation.checkedAt) < 900000
              ? observation.healthy === true
                ? 'healthy'
                : 'degraded'
              : 'stale',
          checkedAt: timestamp(observation.checkedAt),
        })),
    }));
    return {
      checkedAt: new Date(now).toISOString(),
      refreshAfterSeconds: Math.ceil(this.cacheMs / 1000),
      services: [...builtin, ...services],
      replicas,
      activeIncidents: (evidence?.incidents || []).reduce((sum, item) => sum + item.count, 0),
    };
  }
}
