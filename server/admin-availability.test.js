/** @file Admin setup outages fail closed with safe diagnostics and no false password lockout. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AdminMfa } from './security/admin-mfa.js';
import { secretBox } from './security/totp.js';
import { ApiError } from './errors.js';
import { createApp } from './app.js';
test('missing and invalid MFA keys block authentication before issuing challenges', async () => {
  for (const key of ['', 'invalid', 'a'.repeat(63)]) {
    const mfa = new AdminMfa(
      {
        c() {
          throw new Error('Must not access credentials');
        },
      },
      { key },
    );
    await assert.rejects(
      mfa.begin('admin', 'synthetic-password'),
      (error) => error.status === 503 && error.details.publicCode === 'ADMIN_AUTH_UNAVAILABLE',
    );
  }
  const box = secretBox('a'.repeat(64)),
    encrypted = box.seal('SYNTHETIC', 'admin');
  assert.throws(
    () => secretBox('b'.repeat(64)).open(encrypted, 'admin'),
    (error) => error.status === 503 && error.details.publicCode === 'ADMIN_AUTH_UNAVAILABLE',
  );
});
test('admin authentication outages return only a safe code and do not become wrong-password lockouts', async () => {
  const server = createApp(null, {
    repository: {
      kind: 'mongodb',
      loginAdmin: async () => {
        throw new ApiError(503, 'PRIVATE_KEY_DIAGNOSTIC', { publicCode: 'ADMIN_AUTH_UNAVAILABLE' });
      },
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    for (let index = 0; index < 6; index++) {
      const response = await fetch(base + '/api/admin/login', {
        method: 'POST',
        headers: { Origin: base, 'Content-Type': 'application/json', 'X-Nautica-Request': '1' },
        body: JSON.stringify({ username: 'admin', password: 'synthetic-password' }),
      });
      assert.equal(response.status, 503);
      const body = await response.json();
      assert.equal(body.code, 'ADMIN_AUTH_UNAVAILABLE');
      assert.ok(!JSON.stringify(body).includes('PRIVATE_'));
    }
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
