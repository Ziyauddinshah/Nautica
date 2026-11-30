/** @file Compatibility HTTP factory for legacy tests; production composition injects application services directly. */
import { createHttpApp } from './http/app.js';
import { createSqliteRepository } from './repositories/sqlite.js';
export function createApp(db, options = {}) {
  return createHttpApp({
    ...options,
    application: options.application || options.repository || createSqliteRepository(db),
  });
}
