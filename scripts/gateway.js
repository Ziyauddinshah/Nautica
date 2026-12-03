/** @file Starts or validates the native Caddy gateway using private server configuration. */
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const pools = ['CORE', 'IDENTITY', 'BOOKINGS', 'FLEET', 'PAYMENTS', 'ADMIN'];
export function gatewayEnvironment(env = process.env) {
  if (!/^[a-zA-Z0-9_-]{32,256}$/.test(env.NAUTICA_PROXY_TOKEN || ''))
    throw new Error('Set a shared random proxy token of 32–256 URL-safe characters.');
  const domain = env.NAUTICA_DOMAIN || '';
  if (!/^[a-zA-Z0-9.:[\]/-]+$/.test(domain)) throw new Error('Set a valid gateway hostname.');
  const origin = new URL(domain.includes('://') ? domain : 'https://' + domain);
  if (
    origin.username ||
    origin.password ||
    origin.pathname !== '/' ||
    origin.search ||
    origin.hash ||
    !['http:', 'https:'].includes(origin.protocol)
  )
    throw new Error('Gateway domain must be a hostname or origin without credentials or a path.');
  if (
    origin.protocol === 'http:' &&
    (env.NODE_ENV === 'production' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname))
  )
    throw new Error('Plain HTTP gateway is allowed only for local development.');
  const admin = env.NAUTICA_GATEWAY_ADMIN || '127.0.0.1:2019';
  if (admin !== 'off' && !/^(127\.0\.0\.1|localhost|\[::1\]):\d{1,5}$/.test(admin))
    throw new Error('Caddy management API must bind to loopback or be disabled.');
  for (const pool of pools) {
    for (const target of (env['NAUTICA_' + pool + '_UPSTREAMS'] || '127.0.0.1:3001 127.0.0.1:3002')
      .trim()
      .split(/\s+/)) {
      if (!/^[a-zA-Z0-9.:[\]/-]+$/.test(target)) throw new Error('Invalid backend pool address.');
      const url = new URL(target.includes('://') ? target : 'http://' + target);
      if (
        !/:([0-9]{1,5})\/?$/.test(target) ||
        Number(target.match(/:([0-9]{1,5})\/?$/)?.[1]) < 1 ||
        Number(target.match(/:([0-9]{1,5})\/?$/)?.[1]) > 65535 ||
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.pathname !== '/' ||
        url.search ||
        url.hash
      )
        throw new Error(
          'Backend pools require explicit host:port addresses without credentials or paths.',
        );
    }
  }
  return { ...env, NAUTICA_GATEWAY_ADMIN: admin };
}
async function main() {
  const env = gatewayEnvironment();
  const binary = env.CADDY_BIN || 'caddy';
  const config = fileURLToPath(new URL('../deploy/Caddyfile.gateway', import.meta.url));
  const action = process.argv.includes('--check') ? 'validate' : 'run';
  const child = spawn(binary, [action, '--config', config, '--adapter', 'caddyfile'], {
    env,
    stdio: 'inherit',
    windowsHide: true,
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  child.on('error', () => {
    console.error('Gateway could not start. Install Caddy 2.10+ and configure CADDY_BIN.');
    process.exitCode = 1;
  });
  child.on('exit', (code) => {
    process.exitCode = code ?? 1;
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(() => {
    console.error(
      'Gateway configuration is invalid. Check the private gateway environment against deploy/gateway.env.example.',
    );
    process.exitCode = 1;
  });
