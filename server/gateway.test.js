/** @file Gateway config safeguards and backend readiness/draining checks. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gatewayEnvironment } from '../scripts/gateway.js';
import { createHttpApp } from './http/app.js';
import { ApiError } from './errors.js';
const valid = {
  NODE_ENV: 'production',
  NAUTICA_DOMAIN: 'boats.example.test',
  NAUTICA_PROXY_TOKEN: 'synthetic-proxy-token-123456789012',
};
test('gateway rejects unsafe public management and malformed pools without printing secrets', () => {
  assert.equal(gatewayEnvironment(valid).NAUTICA_GATEWAY_ADMIN, '127.0.0.1:2019');
  for (const input of [
    { NAUTICA_DOMAIN: 'http://boats.example.test' },
    { NAUTICA_PROXY_TOKEN: 'short' },
    { NAUTICA_GATEWAY_ADMIN: '0.0.0.0:2019' },
    { NAUTICA_CORE_UPSTREAMS: 'http://user:secret@host:3001' },
    { NAUTICA_CORE_UPSTREAMS: 'host:3001\n}' },
  ])
    assert.throws(() => gatewayEnvironment({ ...valid, ...input }));
});
test('readiness checks shared storage, liveness does not, and draining rejects new API writes', async () => {
  let calls = 0,
    draining = false,
    available = true;
  const server = createHttpApp({
    application: {
      health: async () => {
        calls++;
        if (!available) throw new ApiError(503, 'Service temporarily unavailable.');
      },
    },
    isDraining: () => draining,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    assert.equal((await fetch(base + '/api/live')).status, 200);
    assert.equal(calls, 0);
    assert.equal((await fetch(base + '/api/ready')).status, 200);
    assert.equal(calls, 1);
    available = false;
    assert.equal((await fetch(base + '/api/ready')).status, 503);
    draining = true;
    assert.equal((await fetch(base + '/api/ready')).status, 503);
    assert.equal((await fetch(base + '/api/bookings', { method: 'POST', body: '{}' })).status, 503);
    assert.equal((await fetch(base + '/api/live')).status, 200);
    assert.equal(calls, 2);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
