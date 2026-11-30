/** @file Private operator ClamAV readiness probe; sends PING only, no files or personal data. */
import net from 'node:net';
const host = process.env.CLAMAV_HOST?.trim(),
  port = Number(process.env.CLAMAV_PORT || 3310);
if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(
    'Configure private CLAMAV_HOST and a valid CLAMAV_PORT (normally 3310). No files were sent.',
  );
  process.exitCode = 1;
} else {
  try {
    await new Promise((resolve, reject) => {
      const socket = net.createConnection({ host, port });
      let result = '',
        done = false;
      const finish = (error) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        socket.destroy();
        error ? reject(error) : resolve();
      };
      const timer = setTimeout(() => finish(new Error()), 5000);
      socket.on('connect', () => socket.write('zPING\0'));
      socket.on('data', (chunk) => {
        result += chunk.toString();
        if (result.length > 100) return finish(new Error());
        if (result.includes('\0') || result.includes('\n'))
          finish(result.trim().replace(/\0/g, '') === 'PONG' ? null : new Error());
      });
      socket.on('error', () => finish(new Error()));
      socket.on('close', () => {
        if (!done) finish(new Error());
      });
    });
    console.log(
      'ClamAV responded to PING. No files were sent. Scan permissions and actual file handling still need validation.',
    );
  } catch {
    console.error(
      'ClamAV is not ready or reachable. Check the private service address, startup status and access rules. No files were sent.',
    );
    process.exitCode = 1;
  }
}
