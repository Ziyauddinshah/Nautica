/** @file Bounded, read-only health evidence queries; no credentials or customer records. */
import { MongoQueryRepository } from './base.js';
export class ServiceHealthRepository extends MongoQueryRepository {
  async snapshot() {
    const schema = await this.collection('metadata').findOne(
      { _id: 'schema' },
      { maxTimeMS: 2000, projection: { state: 1, version: 1 } },
    );
    if (!schema || schema.state !== 'ready') throw new Error('Database is not ready.');
    const observations = await this.collection('service_health')
      .find(
        {},
        {
          maxTimeMS: 2000,
          projection: { _id: 0, instance: 1, service: 1, healthy: 1, checkedAt: 1 },
        },
      )
      .sort({ checkedAt: -1 })
      .limit(1000)
      .toArray();
    const instances = await this.collection('ops_instances')
      .find({ retiredAt: { $exists: false } }, { maxTimeMS: 2000, projection: { lastSeen: 1 } })
      .sort({ lastSeen: -1 })
      .limit(1000)
      .toArray();
    const incidents = await this.collection('operational_alerts')
      .aggregate(
        [
          { $match: { status: { $ne: 'resolved' } } },
          { $group: { _id: '$code', count: { $sum: 1 } } },
        ],
        { maxTimeMS: 2000 },
      )
      .toArray();
    return { observations, instances, incidents };
  }
}
