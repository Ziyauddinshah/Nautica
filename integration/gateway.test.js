/** @file Real Caddy smoke test with disposable HTTP replicas; no production database or providers. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const run = promisify(execFile);
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
test(
  'gateway routes, balances, removes unhealthy nodes and never replays forwarded writes',
  { timeout: 30000 },
  async () => {
    const binary = process.env.CADDY_BIN;
    assert.ok(binary, 'Set CADDY_BIN to an installed Caddy 2.10+ executable.');
    const directory = await mkdtemp(join(tmpdir(), 'nautica-gateway-'));
    const replicas = [],
      requests = [],
      proof = 'synthetic-gateway-proof-1234567890';
    let gateway;
    async function replica(id) {
      const state = { id, healthy: true };
      const server = http.createServer(async (req, res) => {
        if (req.url === '/api/ready') {
          res.writeHead(state.healthy ? 200 : 503);
          res.end();
          return;
        }
        requests.push({
          id,
          path: req.url,
          method: req.method,
          proof: req.headers['x-nautica-proxy-token'],
          forwarded: req.headers['x-forwarded-for'],
        });
        if (req.url === '/api/payments/razorpay/webhook') {
          const chunks = [];
          req.on('data', (chunk) => chunks.push(chunk));
          req.on('end', () => {
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                body: Buffer.concat(chunks).toString(),
                signature: req.headers['x-razorpay-signature'],
              }),
            );
          });
          return;
        }
        if (req.method === 'POST') {
          req.resume();
          req.on('end', () => req.socket.destroy());
          return;
        }
        await pause(25);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ id }));
      });
      await listen(server);
      replicas.push(server);
      return { state, address: '127.0.0.1:' + server.address().port };
    }
    try {
      const coreA = await replica('core-a'),
        coreB = await replica('core-b');
      const identity = await replica('identity'),
        fleet = await replica('fleet'),
        payments = await replica('payments'),
        bookings = await replica('bookings'),
        admin = await replica('admin');
      const reserve = http.createServer();
      await listen(reserve);
      const port = reserve.address().port;
      await new Promise((resolve) => reserve.close(resolve));
      const env = {
        ...process.env,
        XDG_DATA_HOME: directory,
        XDG_CONFIG_HOME: directory,
        NAUTICA_DOMAIN: 'http://127.0.0.1:' + port,
        NAUTICA_GATEWAY_ADMIN: 'off',
        NAUTICA_PROXY_TOKEN: proof,
        NAUTICA_CORE_UPSTREAMS: coreA.address + ' ' + coreB.address,
        NAUTICA_IDENTITY_UPSTREAMS: identity.address,
        NAUTICA_FLEET_UPSTREAMS: fleet.address,
        NAUTICA_PAYMENTS_UPSTREAMS: payments.address,
        NAUTICA_BOOKINGS_UPSTREAMS: bookings.address,
        NAUTICA_ADMIN_UPSTREAMS: admin.address,
      };
      const { stdout } = await run(
        binary,
        ['adapt', '--config', resolve('deploy/Caddyfile.gateway'), '--adapter', 'caddyfile'],
        { env },
      );
      const config = JSON.parse(stdout);
      function accelerate(value) {
        if (!value || typeof value !== 'object') return;
        if (value.handler === 'reverse_proxy') {
          value.health_checks.active.interval = 50000000;
          value.health_checks.active.timeout = 100000000;
        }
        for (const child of Object.values(value)) accelerate(child);
      }
      accelerate(config);
      const filename = join(directory, 'gateway.json');
      await writeFile(filename, JSON.stringify(config), { mode: 0o600 });
      gateway = spawn(binary, ['run', '--config', filename], { env, stdio: 'ignore' });
      const base = 'http://127.0.0.1:' + port;
      let online = false;
      for (let i = 0; i < 100; i++) {
        try {
          if ((await fetch(base + '/api/health')).ok) {
            online = true;
            break;
          }
        } catch {}
        await pause(25);
      }
      assert.ok(online, 'Gateway must start successfully.');
      for (const [path, id] of [
        ['/api/user/session', 'identity'],
        ['/api/admin/mfa/setup', 'identity'],
        ['/api/admin/owner-applications', 'identity'],
        ['/api/boats', 'fleet'],
        ['/api/admin/fleet', 'fleet'],
        ['/api/user/payments', 'payments'],
        ['/api/payments/config', 'payments'],
        ['/api/bookings', 'bookings'],
        ['/api/user/bookings', 'bookings'],
        ['/api/admin/service-health', 'admin'],
      ]) {
        const response = await fetch(base + path, {
          headers: { 'X-Forwarded-For': '203.0.113.9', 'X-Nautica-Proxy-Token': 'forged' },
        });
        assert.equal((await response.json()).id, id);
      }
      const balanced = await Promise.all(
        Array.from({ length: 20 }, () => fetch(base + '/api/health').then((res) => res.json())),
      );
      assert.deepEqual(new Set(balanced.map((row) => row.id)), new Set(['core-a', 'core-b']));
      assert.ok(requests.every((row) => row.proof === proof && row.forwarded === '127.0.0.1'));
      coreA.state.healthy = false;
      await pause(200);
      const remaining = await Promise.all(
        Array.from({ length: 8 }, () => fetch(base + '/api/health').then((res) => res.json())),
      );
      assert.ok(remaining.every((row) => row.id === 'core-b'));
      const write = await fetch(base + '/api/payments/verify', { method: 'POST', body: '{}' });
      assert.equal(write.status, 502);
      assert.match((await write.json()).error, /temporarily unavailable/);
      assert.equal(requests.filter((row) => row.method === 'POST').length, 1);
      const raw = '{ \"event\": \"synthetic-payment-event\" }';
      const webhook = await fetch(base + '/api/payments/razorpay/webhook', {
        method: 'POST',
        headers: { 'X-Razorpay-Signature': 'synthetic-signature' },
        body: raw,
      });
      assert.deepEqual(await webhook.json(), { body: raw, signature: 'synthetic-signature' });
      await run(
        binary,
        ['validate', '--config', resolve('deploy/Caddyfile'), '--adapter', 'caddyfile'],
        { env },
      );
    } finally {
      if (gateway && gateway.exitCode === null) {
        gateway.kill('SIGTERM');
        await new Promise((resolve) => gateway.once('exit', resolve));
      }
      for (const server of replicas) {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
      }
      await rm(directory, { recursive: true, force: true });
    }
  },
);
