/** @file Compatibility application facade for existing scripts; database mechanics and workflows are separate. */
import { ApplicationService } from '../services/application.js';
import { MongoDatabase } from './mongo-database.js';
export class MongoRepository extends ApplicationService {
  constructor(connection) {
    super(new MongoDatabase(connection));
  }
  c(name) {
    return this.database.collection(name);
  }
  get db() {
    return this.database.db;
  }
  get client() {
    return this.database.client;
  }
  close() {
    return this.database.close();
  }
}
