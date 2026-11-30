/** @file Development startup waits for API readiness and shares its actual proxy target with Vite. */
import { spawn as spawnProcess } from 'node:child_process';
import { isIP } from 'node:net';

export function developmentTarget({ host, port }) {
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !isIP(host))
    throw new Error('Backend readiness returned an invalid address.');
  const address = host === '0.0.0.0' ? '127.0.0.1' : host === '::' ? '::1' : host;
  return `http://${isIP(address) === 6 ? '[' + address + ']' : address}:${port}`;
}

export function startDevelopment({
  spawn = spawnProcess,
  env = process.env,
  log = console.log,
  error = console.error,
  onExit = (code) => {
    process.exitCode = code;
  },
  timeoutMs = 60000,
} = {}) {
  const children = [];
  let stopping = false,
    ready = false,
    timer;
  function stop(code = 0) {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    for (const child of children) child.kill();
    onExit(code);
  }
  function launch(args, options, name) {
    const child = spawn(process.execPath, args, options);
    children.push(child);
    child.on('error', () => {
      error(
        `${name} could not start. Check dependencies and run npm run server for backend diagnostics.`,
      );
      stop(1);
    });
    child.on('exit', (code, signal) => {
      if (stopping) return;
      if (name === 'Backend' && !ready)
        error(
          'Backend exited before it was ready. Run npm run server and fix its first startup error; Vite was not started.',
        );
      stop(name === 'Backend' && !ready ? 1 : Number.isInteger(code) ? code : signal ? 1 : 0);
    });
    return child;
  }
  log('Waiting for the backend to connect to MongoDB and start listening…');
  const backend = launch(
    ['--env-file-if-exists=.env', 'server/index.js'],
    {
      stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
      env,
    },
    'Backend',
  );
  timer = setTimeout(() => {
    error(
      'Backend did not become ready within 60 seconds. Run npm run server and npm run db:connect to diagnose startup.',
    );
    stop(1);
  }, timeoutMs);
  backend.on('message', (message) => {
    if (stopping || ready || message?.type !== 'nautica-api-ready') return;
    let target;
    try {
      target = developmentTarget(message);
    } catch {
      error('Backend readiness could not be verified. Run npm run server.');
      stop(1);
      return;
    }
    ready = true;
    clearTimeout(timer);
    log('Backend is ready. Starting the frontend…');
    launch(
      ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '3000', '--strictPort'],
      {
        stdio: 'inherit',
        env: { ...env, NAUTICA_DEV_API_TARGET: target },
      },
      'Frontend',
    );
  });
  return { stop };
}
