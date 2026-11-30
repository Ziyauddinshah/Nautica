/** @file Shared collection access for MongoDB query repositories, including legacy injected test doubles. */
export class MongoQueryRepository {
  constructor(database) {
    this.database = database;
  }
  collection(name) {
    return this.database.collection ? this.database.collection(name) : this.database.c(name);
  }
}
