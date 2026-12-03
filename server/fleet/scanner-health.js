/** @file ClamAV PING readiness only; never sends uploaded files or returns private addresses. */
import net from 'node:net';
export function scannerHealth(env = process.env) {
  const host = env.CLAMAV_HOST?.trim(),
    port = Number(env.CLAMAV_PORT || 3310);
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535)
    return Promise.reject(new Error('Scanner not configured.'));
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let result = '',
      done = false;
    const finish = (error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.destroy();
      error ? reject(new Error('Scanner unavailable.')) : resolve(true);
    };
    const timer = setTimeout(() => finish(true), 3500);
    socket.on('connect', () => socket.write('zPING\0'));
    socket.on('data', (chunk) => {
      result += chunk.toString();
      if (result.length > 100) return finish(true);
      if (result.includes('\0') || result.includes('\n'))
        finish(result.trim().replace(/\0/g, '') !== 'PONG');
    });
    socket.on('error', () => finish(true));
    socket.on('close', () => {
      if (!done) finish(true);
    });
  });
}
