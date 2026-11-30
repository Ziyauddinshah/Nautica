/** @file Composition factories for application services and trusted maintenance access; no offline fallback. */
import { connectMongo, createMongoIndexes } from './repositories/mongo-connection.js';
import { MongoRepository } from './repositories/mongo.js';
import { MongoDatabase } from './repositories/mongo-database.js';
import { ApplicationService } from './services/application.js';
async function openRuntime(env, options, create) {
  const connection = await connectMongo(env, options);
  try {
    await createMongoIndexes(connection.db);
    return create(connection);
  } catch {
    await connection.close();
    throw new Error(
      'MongoDB schema/index initialization failed. Check server-side migration status.',
    );
  }
}
/** Production composition: HTTP receives services without collection/driver access. */
export function openApplication(env = process.env, options = {}) {
  return openRuntime(env, options, (connection) => {
    const database = new MongoDatabase(connection);
    const application = new ApplicationService(database);
    application.close = () => database.close();
    return application;
  });
}
/** Existing maintenance scripts retain their explicit database-access facade. */
export function openRepository(env = process.env, options = {}) {
  return openRuntime(env, options, (connection) => new MongoRepository(connection));
}
