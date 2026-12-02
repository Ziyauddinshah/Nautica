/** @file File safety failures stay bounded and public diagnostics never expose scanner details. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { documentScanner } from './fleet/scanner.js';
import { createApp } from './app.js';
import { ApiError } from './errors.js';
test('scanner has a hard deadline even when a peer keeps sending partial data', async () => {
  const sockets = new Set(),
    server = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('error', () => {});
      const timer = setInterval(() => socket.write('x'), 10);
      socket.on('close', () => {
        clearInterval(timer);
        sockets.delete(socket);
      });
    });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const scan = documentScanner(
      { NODE_ENV: 'production', CLAMAV_HOST: '127.0.0.1', CLAMAV_PORT: server.address().port },
      { timeoutMs: 80 },
    );
    await assert.rejects(
      scan(Buffer.from('%PDF-test')),
      (error) => error.status === 503 && error.details.publicCode === 'FILE_SCAN_TIMEOUT',
    );
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
});
test('known scanner failures have a safe API code without private diagnostic text', async () => {
  const repo = {
    kind: 'mongodb',
    authenticateUser: async () => ({ id: 'owner' }),
    ownerAccess: { requireRegistration: async () => ({ status: 'applicant' }) },
    fleet: {
      uploadPhoto: async () => {
        throw new ApiError(503, 'PRIVATE_SCANNER_HOST_AND_DETAILS', {
          publicCode: 'FILE_SCAN_UNAVAILABLE',
        });
      },
    },
  };
  const server = createApp(null, { repository: repo });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const response = await fetch(base + '/api/owner/boats/BT-0123456789ABCDEF/photos', {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json', 'X-Nautica-Request': '1' },
      body: '{}',
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.code, 'FILE_SCAN_UNAVAILABLE');
    assert.ok(!JSON.stringify(body).includes('PRIVATE_'));
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('scanner readiness CLI uses PING only and does not print private connection settings', async () => {
  const { execFile } = await import('node:child_process'),
    { promisify } = await import('node:util');
  let received = '';
  const server = net.createServer((socket) => {
    socket.on('data', (chunk) => {
      received += chunk.toString();
      socket.end('PONG\0');
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = await promisify(execFile)(process.execPath, ['scripts/scanner-verify.js'], {
      env: { ...process.env, CLAMAV_HOST: '127.0.0.1', CLAMAV_PORT: String(server.address().port) },
    });
    assert.equal(received, 'zPING\0');
    assert.match(result.stdout, /No files were sent/);
    assert.ok(!result.stdout.includes('127.0.0.1'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
