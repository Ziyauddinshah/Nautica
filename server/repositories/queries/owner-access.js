/** @file Owner application, ownership and approved-vessel booking queries. */
import { MongoQueryRepository } from './base.js';
export class OwnerAccessRepository extends MongoQueryRepository {
  user(id, session) {
    return this.collection('users').findOne(
      { _id: id },
      { session, projection: { ownerApplication: 1 } },
    );
  }
  boat(id, approved, session) {
    return this.collection('boats').findOne(
      { ownerId: id, ...(approved ? { status: 'approved' } : {}) },
      { session, projection: { _id: 1 } },
    );
  }
  apply(id, application, session) {
    return this.collection('users').updateOne(
      { _id: id, 'ownerApplication.appliedAt': { $exists: false } },
      { $set: { ownerApplication: application } },
      { session },
    );
  }
  async bookings(id, offset, session) {
    const boats = await this.collection('boats')
      .find({ ownerId: id, status: 'approved' }, { session, projection: { _id: 1 } })
      .toArray();
    const filter = { 'boat.id': { $in: boats.map((boat) => boat._id) } };
    const rows = await this.collection('bookings')
      .find(filter, { session })
      .sort({ createdAt: -1, _id: -1 })
      .skip(offset)
      .limit(50)
      .toArray();
    const total = await this.collection('bookings').countDocuments(filter, { session });
    return { rows, total };
  }
}
