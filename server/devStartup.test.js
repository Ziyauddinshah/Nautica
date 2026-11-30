/** @file Development never exposes a frontend before the API is ready or silently targets a different port. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { developmentTarget, startDevelopment } from '../scripts/dev-runtime.js';
function fixture(options = {}) {
  const calls = [],
    errors = [],
    exits = [];
  const runtime = startDevelopment({
    env: { PORT: '3001' },
    log() {},
    error: (text) => errors.push(text),
    onExit: (code) => exits.push(code),
    spawn(command, args, settings) {
      const child = new EventEmitter();
      child.kills = 0;
      child.kill = () => {
        child.kills++;
      };
      calls.push({ command, args, settings, child });
      return child;
    },
    ...options,
  });
  return { calls, errors, exits, ...runtime };
}
test('Vite waits for API readiness and uses the actual backend address instead of guessing its port', () => {
  const f = fixture();
  try {
    assert.equal(f.calls.length, 1);
    assert.ok(f.calls[0].settings.stdio.includes('ipc'));
    f.calls[0].child.emit('message', { type: 'unrelated' });
    assert.equal(f.calls.length, 1);
    f.calls[0].child.emit('message', { type: 'nautica-api-ready', host: '0.0.0.0', port: 7107 });
    assert.equal(f.calls.length, 2);
    assert.equal(f.calls[1].settings.env.NAUTICA_DEV_API_TARGET, 'http://127.0.0.1:7107');
    assert.equal(f.calls[1].settings.env.PORT, '3001');
    f.calls[0].child.emit('message', { type: 'nautica-api-ready', host: '127.0.0.1', port: 7107 });
    assert.equal(f.calls.length, 2);
    f.calls[0].child.emit('exit', 1);
    assert.deepEqual(f.exits, [1]);
    assert.equal(f.calls[1].child.kills, 1);
  } finally {
    f.stop();
  }
});
test('backend startup failure does not start Vite and gives an actionable diagnostic', () => {
  const f = fixture();
  f.calls[0].child.emit('exit', 0);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(f.exits, [1]);
  assert.match(f.errors[0], /npm run server/);
});
test('stalled startup is bounded and stops the backend without starting Vite', async () => {
  const f = fixture({ timeoutMs: 5 });
  try {
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(f.exits, [1]);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].child.kills, 1);
    assert.match(f.errors[0], /npm run db:connect/);
  } finally {
    f.stop();
  }
});
test('readiness targets handle IPv6 safely and reject invalid destinations', () => {
  assert.equal(developmentTarget({ host: '::', port: 3001 }), 'http://[::1]:3001');
  assert.throws(() => developmentTarget({ host: 'https://untrusted.test', port: 3001 }));
  const f = fixture();
  f.calls[0].child.emit('message', { type: 'nautica-api-ready', host: '127.0.0.1', port: 0 });
  assert.equal(f.calls.length, 1);
  assert.deepEqual(f.exits, [1]);
});
