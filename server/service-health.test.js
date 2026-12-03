/** @file Health evidence is bounded, coalesced, private and never inferred from configuration alone. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { ServiceHealth } from './services/service-health.js';
import { scannerHealth } from './fleet/scanner-health.js';
const now = Date.now();
const evidence = () => ({ observations: [], instances: [], incidents: [] });
test('health separates readiness, disabled, unchecked and failed probes without exposing errors', async () => {
  let calls = 0;
  const health = new ServiceHealth(
    {},
    {
      now: () => now,
      persistence: { snapshot: async () => evidence() },
      entries: [
        {
          id: 'ok',
          name: 'SMTP',
          enabled: true,
          configured: true,
          probe: async () => {
            calls++;
            return true;
          },
        },
        {
          id: 'failed',
          name: 'Scanner',
          enabled: true,
          configured: true,
          probe: async () => {
            throw new Error('PRIVATE_CONNECTION_PASSWORD');
          },
        },
        { id: 'disabled', enabled: false },
        { id: 'missing', enabled: true, configured: false },
        { id: 'unknown', enabled: true, configured: true },
        { id: 'ready', enabled: true, configured: true, readiness: true },
      ],
    },
  );
  const [a, b] = await Promise.all([health.snapshot(), health.snapshot()]);
  assert.deepEqual(a, b);
  await health.snapshot();
  assert.equal(calls, 1);
  const statuses = Object.fromEntries(a.services.map((row) => [row.id, row.status]));
  assert.equal(statuses.ok, 'healthy');
  assert.equal(statuses.failed, 'unavailable');
  assert.equal(statuses.disabled, 'disabled');
  assert.equal(statuses.missing, 'not-configured');
  assert.equal(statuses.unknown, 'not-checked');
  assert.equal(statuses.ready, 'ready');
  assert.ok(!JSON.stringify(a).includes('PRIVATE_CONNECTION_PASSWORD'));
});
test('health respects stale replica evidence, reports active failures and sanitizes replica identifiers', async () => {
  const state = evidence();
  state.instances = [
    { _id: 'PRIVATE_HOSTNAME', lastSeen: new Date(now) },
    { _id: 'retired-host', lastSeen: new Date(now - 900000) },
  ];
  state.observations = [
    { service: 'razorpay', instance: 'PRIVATE_HOSTNAME', healthy: false, checkedAt: new Date(now) },
    { service: 'identity', instance: 'retired-host', healthy: true, checkedAt: new Date(now) },
  ];
  state.observations.push({
    service: 'smtp',
    instance: 'PRIVATE_HOSTNAME',
    healthy: false,
    checkedAt: new Date(now),
  });
  state.incidents = [{ _id: 'notification_backlog', count: 1 }];
  const health = new ServiceHealth(
    {},
    {
      now: () => now,
      persistence: { snapshot: async () => state },
      entries: [
        ...['razorpay', 'identity'].map((id) => ({
          id,
          name: id,
          enabled: true,
          configured: true,
        })),
        { id: 'smtp', name: 'SMTP', enabled: true, configured: true, probe: async () => true },
      ],
    },
  );
  const result = await health.snapshot();
  assert.equal(result.services.find((row) => row.id === 'razorpay').status, 'degraded');
  assert.equal(result.services.find((row) => row.id === 'identity').status, 'not-checked');
  assert.equal(result.services.find((row) => row.id === 'smtp').status, 'degraded');
  assert.equal(result.services.find((row) => row.id === 'outbox').status, 'degraded');
  assert.ok(!JSON.stringify(result).includes('PRIVATE_HOSTNAME'));
  assert.equal(result.replicas[1].status, 'stale');
});
test('hanging provider probes time out and database failure remains explicit', async () => {
  const health = new ServiceHealth(
    {},
    {
      probeTimeoutMs: 20,
      persistence: {
        snapshot: async () => {
          throw new Error('PRIVATE_DB_URI');
        },
      },
      entries: [
        { id: 'slow', enabled: true, configured: true, probe: () => new Promise(() => {}) },
      ],
    },
  );
  const result = await health.snapshot();
  assert.equal(result.services.find((row) => row.id === 'slow').status, 'unavailable');
  assert.equal(result.services.find((row) => row.id === 'database').status, 'unavailable');
  assert.equal(result.services.find((row) => row.id === 'api').status, 'healthy');
  assert.ok(!JSON.stringify(result).includes('PRIVATE_DB_URI'));
});
test('scanner health sends only PING and closes the connection', async () => {
  let received = '';
  const server = net.createServer((socket) =>
    socket.on('data', (chunk) => {
      received += chunk;
      socket.end('PONG\0');
    }),
  );
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    assert.equal(
      await scannerHealth({ CLAMAV_HOST: '127.0.0.1', CLAMAV_PORT: String(server.address().port) }),
      true,
    );
    assert.equal(received, 'zPING\0');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
