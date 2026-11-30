/** @file Starts development API and frontend processes with local-only defaults. */
import { startDevelopment } from './dev-runtime.js';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
console.log(
  'Development uses the configured MongoDB replica set. Use a separate test database; never mix test and production records.',
);
const { stop } = startDevelopment();
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
