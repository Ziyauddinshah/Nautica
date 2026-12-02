/** @file Owner application, ownership and approved-vessel booking queries. */
import { randomUUID } from 'node:crypto';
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
    const pipeline = [
      {
        $lookup: {
          from: 'boats',
          localField: '_id',
          foreignField: 'ownerId',
          as: 'ownedBoats',
          pipeline: [{ $project: { status: 1 } }],
        },
      },
      {
        $match: {
          $or: [
            { 'ownerApplication.appliedAt': { $exists: true } },
            { 'ownedBoats.0': { $exists: true } },
          ],
        },
      },
      {
        $set: {
          effectiveStatus: {
            $ifNull: [
              '$ownerApplication.status',
              { $cond: [{ $in: ['approved', '$ownedBoats.status'] }, 'approved', 'applicant'] },
            ],
          },
        },
      },
      ...(status === 'all' ? [] : [{ $match: { effectiveStatus: status } }]),
      {
        $facet: {
          rows: [
            { $sort: { 'ownerApplication.appliedAt': -1, _id: 1 } },
            { $skip: offset },
            { $limit: 50 },
            { $project: { name: 1, email: 1, phone: 1, ownerApplication: 1 } },
          ],
          count: [{ $count: 'total' }],
        },
      },
    ];
    const [result] = await this.collection('users').aggregate(pipeline).toArray();
    return { rows: result.rows, total: result.count[0]?.total || 0 };
  }
  ownedBoats(id, session) {
    return this.collection('boats').find({ ownerId: id }, { session }).toArray();
  }
  async activeObligations(ids, session) {
    const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
    const booking = await this.collection('bookings').findOne(
      {
        'boat.id': { $in: ids },
        $or: [
          { status: 'confirmed', 'trip.date': { $gte: today } },
          { 'cancellation.status': 'requested' },
        ],
      },
      { session },
    );
    if (booking) return true;
    const payment = await this.collection('payments').findOne(
      {
        'payload.boatId': { $in: ids },
        status: { $in: ['creating', 'creation_unknown', 'created'] },
        expires: { $gt: Date.now() },
      },
      { session },
    );
    if (payment) return true;
    const bookings = await this.collection('bookings')
      .find({ 'boat.id': { $in: ids } }, { session, projection: { _id: 1, id: 1 } })
      .toArray();
    const payments = await this.collection('payments')
      .find({ 'payload.boatId': { $in: ids } }, { session, projection: { _id: 1 } })
      .toArray();
    return Boolean(
      await this.collection('refunds').findOne(
        {
          $or: [
            { bookingId: { $in: bookings.flatMap((b) => [b._id, b.id]).filter(Boolean) } },
            { paymentRecordId: { $in: payments.map((p) => p._id) } },
          ],
          status: { $nin: ['processed', 'simulated'] },
        },
        { session },
      ),
    );
  }
  async auditArchivedBoats(boats, admin, reason, session) {
    const records = boats
      .filter((boat) => boat.status !== 'deleted')
      .map((boat) => ({
        _id: randomUUID(),
        boatId: boat._id,
        revision: (boat.revision || 0) + 1,
        actor: 'admin:' + admin,
        action: 'owner_archived',
        at: new Date().toISOString(),
        notes: reason,
      }));
    if (records.length) await this.collection('boat_audit').insertMany(records, { session });
  }
  archiveBoats(id, admin, reason, session) {
    return this.collection('boats').updateMany(
      { ownerId: id, status: { $ne: 'deleted' } },
      {
        $set: {
          status: 'deleted',
          review: {
            archivedAt: new Date().toISOString(),
            archivedBy: admin,
            archiveReason: reason,
          },
          assistance: null,
        },
        $inc: { revision: 1, bookingFence: 1 },
      },
      { session },
    );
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
