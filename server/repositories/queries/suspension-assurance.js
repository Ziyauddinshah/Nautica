/** @file Private suspension assurance metadata and quarantined binary file persistence. */
import { MongoQueryRepository } from './base.js';
export class SuspensionAssuranceRepository extends MongoQueryRepository {
  submission(boat, session) {
    return this.collection('boat_assurances').insertOne(
      {
        _id: boat.suspension.assurance.id,
        boatId: boat._id,
        ownerId: boat.ownerId,
        ...boat.suspension.assurance,
        reviewHistory: [],
      },
      { session },
    );
  }
  updateSubmission(assurance, session, decision = false) {
    return this.collection('boat_assurances').updateOne(
      { _id: assurance.id },
      {
        $set: { files: assurance.files, review: assurance.review },
        ...(decision ? { $push: { reviewHistory: assurance.review } } : {}),
      },
      { session },
    );
  }
  save(boat, session) {
    return this.collection('boats').updateOne(
      { _id: boat._id },
      { $set: { suspension: boat.suspension, revision: boat.revision }, $inc: { bookingFence: 1 } },
      { session },
    );
  }
  file(record, session) {
    return this.collection('boat_documents').insertOne(record, { session });
  }
  getFile(id, boatId, session) {
    return this.collection('boat_documents').findOne(
      { _id: id, boatId, category: { $in: ['suspension_undertaking', 'suspension_evidence'] } },
      { session },
    );
  }
  scanFile(id, boatId, changes, session) {
    return this.collection('boat_documents').updateOne(
      { _id: id, boatId },
      { $set: changes },
      { session },
    );
  }
}
