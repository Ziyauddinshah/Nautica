/** @file Central activity persistence and projected views of existing domain audit trails. */
import { MongoQueryRepository } from './base.js';
export class ActivityRepository extends MongoQueryRepository {
  record(event, session) {
    return this.collection('activity_events').updateOne(
      { _id: event._id },
      { $setOnInsert: event },
      { upsert: true, session },
    );
  }
  identify(id, actor) {
    return this.collection('activity_events').updateOne(
      { _id: id, status: 'started' },
      { $set: { actor } },
    );
  }
  finish(id, values) {
    return this.collection('activity_events').updateOne(
      { _id: id, status: 'started' },
      { $set: values },
    );
  }
  async list({ category, outcome, q, from, to, offset, excludeRequestId }) {
    const sources = [
      ['boat_audit', 'fleet', '$boatId'],
      ['owner_application_audit', 'owner', '$userId'],
      ['financial_audit', 'refund', '$reference'],
      ['security_events', 'security', { $literal: null }],
      ['operations_audit', 'operations', '$incident'],
    ];
    const pipeline = [
      {
        $project: {
          _id: 0,
          id: { $concat: ['activity:', { $toString: '$_id' }] },
          category: 1,
          action: 1,
          actor: 1,
          entityId: 1,
          resourceIds: 1,
          at: 1,
          status: 1,
          route: 1,
          httpStatus: 1,
          requestId: 1,
          completedAt: 1,
          amount: 1,
          currency: 1,
        },
      },
    ];
    for (const [coll, type, reference] of sources)
      pipeline.push({
        $unionWith: {
          coll,
          pipeline: [
            {
              $project: {
                _id: 0,
                id: { $concat: [coll + ':', { $toString: '$_id' }] },
                category: { $literal: type },
                action: '$action',
                actor: { $ifNull: ['$actor', 'system'] },
                entityId: { $ifNull: [reference, null] },
                at: { $convert: { input: '$at', to: 'date', onError: null, onNull: null } },
                status: { $literal: 'recorded' },
              },
            },
          ],
        },
      });
    const match = {};
    if (excludeRequestId) match.requestId = { $ne: excludeRequestId };
    if (category !== 'all') match.category = category;
    if (outcome !== 'all') match.status = outcome;
    if (from || to) match.at = { ...(from ? { $gte: from } : {}), ...(to ? { $lt: to } : {}) };
    if (q)
      match.$or = ['entityId', 'resourceIds', 'action', 'requestId'].map((field) => ({
        [field]: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' },
      }));
    pipeline.push(
      { $match: match },
      {
        $facet: {
          events: [{ $sort: { at: -1, id: -1 } }, { $skip: offset }, { $limit: 50 }],
          count: [{ $count: 'total' }],
        },
      },
    );
    const [result] = await this.collection('activity_events')
      .aggregate(pipeline, { maxTimeMS: 5000 })
      .toArray();
    return { events: result.events, total: result.count[0]?.total || 0, offset, limit: 50 };
  }
}
