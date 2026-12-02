/** @file Owner application, ownership and approved-vessel booking queries. */
import { MongoQueryRepository } from './base.js';
export class OwnerAccessRepository extends MongoQueryRepository {
  user(id, session) {
    return this.collection('users').findOne(
      { _id: id },
      { session, projection: { ownerApplication: 1, name: 1, email: 1, phone: 1 } },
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
      { _id: id },
      { $set: { ownerApplication: application }, $inc: { ownerAccessFence: 1 } },
      { session },
    );
  }
  fence(id, session) {
    return this.collection('users').updateOne(
      { _id: id },
      { $inc: { ownerAccessFence: 1 } },
      { session },
    );
  }
  identity(id, session) {
    return this.collection('owner_verifications').findOne({ _id: id }, { session });
  }
  async applications(status, offset) {
    const filter = {
      'ownerApplication.appliedAt': { $exists: true },
      ...(status === 'all' ? {} : { 'ownerApplication.status': status }),
    };
    const rows = await this.collection('users')
      .find(filter, { projection: { name: 1, email: 1, phone: 1, ownerApplication: 1 } })
      .sort({ 'ownerApplication.appliedAt': -1, _id: 1 })
      .skip(offset)
      .limit(50)
      .toArray();
    return { rows, total: await this.collection('users').countDocuments(filter) };
  }
  audit(record, session) {
    return this.collection('owner_application_audit').insertOne(record, { session });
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
