import { fleetReviewFilter } from './fleet-review-filter.js';
import { randomUUID } from 'node:crypto';
/** @file fleet persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class FleetRepository extends MongoQueryRepository {
  saveListing({ id, changes, session }) {
    return this.collection('boats').updateOne(
      { _id: id },
      { $set: changes, $inc: { bookingFence: 1 } },
      { session },
    );
  }
  saveDocumentMetadata({ id, boat, session }) {
    return this.collection('boats').updateOne(
      { _id: id },
      {
        $set: {
          documents: boat.documents,
          assistedBy: boat.assistedBy || [],
          revision: boat.revision,
          review: null,
        },
        $inc: { bookingFence: 1 },
      },
      { session },
    );
  }

  onboardingOwner({ ownerId, session }) {
    return this.collection('users').findOne(
      { _id: ownerId },
      { session, projection: { _id: 1, name: 1, email: 1, phone: 1 } },
    );
  }
  saveAssistance({ id, boat, session }) {
    return this.collection('boats').updateOne(
      { _id: id },
      { $set: { assistance: boat.assistance, revision: boat.revision } },
      { session },
    );
  }

  approvalOwner({ ownerId, session }) {
    return this.collection('users').findOne(
      { _id: ownerId },
      { session, projection: { _id: 1, email: 1 } },
    );
  }

  auditBoatAuditInsertOne({ boat, actor, action, extra, session, actorReference }) {
    return this.collection('boat_audit').insertOne(
      {
        _id: randomUUID(),
        boatId: boat._id,
        revision: boat.revision,
        actor: actorReference,
        action,
        at: new Date().toISOString(),
        ...extra,
      },
      {
        session,
      },
    );
  }
  loadBoatsFindOne({ id, session }) {
    return this.collection('boats').findOne(
      {
        _id: id,
      },
      {
        session,
      },
    );
  }
  mutableBookingsFindOne({ boat, today, session }) {
    return this.collection('bookings').findOne(
      {
        'boat.id': boat._id,
        'trip.date': {
          $gte: today,
        },
        status: 'confirmed',
      },
      {
        session,
        projection: {
          _id: 1,
        },
      },
    );
  }
  mutablePaymentsFindOne({ boat, session }) {
    return this.collection('payments').findOne(
      {
        'payload.boatId': boat._id,
        status: {
          $in: ['creating', 'creation_unknown', 'created'],
        },
        expires: {
          $gt: Date.now(),
        },
      },
      {
        session,
        projection: {
          _id: 1,
        },
      },
    );
  }
  createUsersFindOne({ input, session }) {
    return this.collection('users').findOne(
      {
        email: input.ownerEmail.trim().toLowerCase(),
      },
      {
        session,
      },
    );
  }
  createUsersUpdateOne({ actor, session }) {
    return this.collection('users').updateOne(
      {
        _id: actor.id,
      },
      {
        $inc: {
          fleetFence: 1,
        },
      },
      {
        session,
      },
    );
  }
  createBoatsCountDocuments({ actor, session }) {
    return this.collection('boats').countDocuments(
      {
        ownerId: actor.id,
        status: {
          $in: ['draft', 'pending', 'rejected'],
        },
      },
      {
        session,
      },
    );
  }
  createBoatsInsertOne({ boat, session }) {
    return this.collection('boats').insertOne(boat, {
      session,
    });
  }
  listBoatsFind({ session, offset, limit, actor, assistance, pending, status }) {
    const filter =
      actor.role === 'admin'
        ? {}
        : {
            ownerId: actor.id,
            status: { $ne: 'deleted' },
          };
    if (actor.role === 'admin' && status && !['all', 'pending'].includes(status))
      filter.$and = [{ status }];
    if (assistance) {
      filter['assistance.status'] = 'requested';
      filter.status = { $in: ['draft', 'rejected', 'pending'] };
    }
    if (pending) Object.assign(filter, fleetReviewFilter());
    return this.collection('boats')
      .find(filter, {
        session,
      })
      .sort({
        createdAt: -1,
        _id: 1,
      })
      .skip(offset)
      .limit(limit)
      .toArray();
  }
  listBoatsCountDocuments({ session, actor, assistance, pending, status }) {
    const filter =
      actor.role === 'admin'
        ? {}
        : {
            ownerId: actor.id,
            status: { $ne: 'deleted' },
          };
    if (actor.role === 'admin' && status && !['all', 'pending'].includes(status))
      filter.$and = [{ status }];
    if (assistance) {
      filter['assistance.status'] = 'requested';
      filter.status = { $in: ['draft', 'rejected', 'pending'] };
    }
    if (pending) Object.assign(filter, fleetReviewFilter());
    return this.collection('boats').countDocuments(filter, {
      session,
    });
  }
  detailBoatAuditFind({ id, actor }) {
    return this.collection('boat_audit')
      .find(
        {
          boatId: id,
        },
        {
          projection: {
            _id: 0,
            action: 1,
            at: 1,
            revision: 1,
            ...(actor.role === 'admin'
              ? {
                  actor: 1,
                  notes: 1,
                  documentId: 1,
                  sha256: 1,
                }
              : {}),
          },
        },
      )
      .sort({
        at: -1,
      })
      .limit(30)
      .toArray();
  }
  assignOwnerUsersFindOne({ input, session }) {
    return this.collection('users').findOne(
      {
        email: input.ownerEmail.trim().toLowerCase(),
      },
      {
        session,
      },
    );
  }
  assignOwnerBoatsUpdateOne({ id, user, boat, session }) {
    return this.collection('boats').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          ownerId: user._id,
          registrationStage: boat.registrationStage || 'complete',
          status: 'draft',
          revision: boat.revision,
          createdBy: boat.createdBy,
          review: null,
        },
        $inc: {
          bookingFence: 1,
        },
      },
      {
        session,
      },
    );
  }
  publicPhotoBoatsFindOne({ id }) {
    return this.collection('boats').findOne(
      {
        _id: id,
        status: 'approved',
      },
      {
        projection: {
          coverPhoto: 1,
        },
        readConcern: {
          level: 'linearizable',
        },
        maxTimeMS: 5000,
      },
    );
  }
  updateBoatsUpdateOne({ id, details, photo, boat, session }) {
    return this.collection('boats').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          details,
          registrationKey: boat.registrationKey,
          registrationStage: boat.registrationStage || 'complete',
          pendingListing: null,
          listingReview: null,
          assistedBy: boat.assistedBy || [],
          ...(photo
            ? {
                coverPhoto: photo,
              }
            : {}),
          status: boat.status,
          revision: boat.revision,
          review: null,
        },
        $inc: {
          bookingFence: 1,
        },
      },
      {
        session,
      },
    );
  }
  uploadBoatDocumentsAggregate({ id, session }) {
    return this.collection('boat_documents')
      .aggregate(
        [
          {
            $match: {
              boatId: id,
            },
          },
          {
            $group: {
              _id: null,
              total: {
                $sum: '$size',
              },
              count: {
                $sum: 1,
              },
            },
          },
        ],
        {
          session,
        },
      )
      .next();
  }
  uploadBoatDocumentsInsertOne({
    documentId,
    id,
    boat,
    actor,
    metadata,
    file,
    sha256,
    scanStatus,
    session,
    actorReference,
  }) {
    return this.collection('boat_documents').insertOne(
      {
        _id: documentId,
        boatId: id,
        ownerId: boat.ownerId,
        uploadedBy: actorReference,
        category: metadata.category,
        mime: file.mime,
        bytes: file.bytes,
        size: file.bytes.length,
        sha256,
        scanStatus,
        createdAt: new Date().toISOString(),
      },
      {
        session,
      },
    );
  }
  uploadBoatsUpdateOne({ id, boat, session }) {
    return this.collection('boats').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          assistedBy: boat.assistedBy || [],
          documents: boat.documents,
          pendingDocuments: boat.pendingDocuments || {},
          status: boat.status,
          revision: boat.revision,
          review: boat.review || null,
        },
        $inc: {
          bookingFence: 1,
        },
      },
      {
        session,
      },
    );
  }
  reviewRenewalsBookingsFind({ id, session }) {
    return this.collection('bookings')
      .find(
        {
          'boat.id': id,
          status: 'confirmed',
        },
        {
          session,
        },
      )
      .sort({
        'trip.date': -1,
      })
      .limit(1)
      .next();
  }
  reviewRenewalsPaymentsFind({ id, session }) {
    return this.collection('payments')
      .find(
        {
          'payload.boatId': id,
          status: {
            $in: ['creating', 'creation_unknown', 'created'],
          },
          expires: {
            $gt: Date.now(),
          },
        },
        {
          session,
        },
      )
      .sort({
        'payload.date': -1,
      })
      .limit(1)
      .next();
  }
  reviewRenewalsBoatsUpdateOne({ id, boat, session }) {
    return this.collection('boats').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          assistedBy: boat.assistedBy || [],
          documents: boat.documents,
          pendingDocuments: {},
          revision: boat.revision,
          renewalReview: boat.renewalReview,
        },
        $inc: {
          bookingFence: 1,
        },
      },
      {
        session,
      },
    );
  }
  reviewRenewalsUsersFindOne({ boat, session }) {
    return this.collection('users').findOne(
      {
        _id: boat.ownerId,
      },
      {
        session,
      },
    );
  }
  submitBoatsUpdateOne({ id, boat, session }) {
    return this.collection('boats').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          assistedBy: boat.assistedBy || [],
          status: boat.status,
          revision: boat.revision,
          submittedAt: boat.submittedAt,
        },
      },
      {
        session,
      },
    );
  }
  reviewBoatsUpdateOne({ id, boat, session }) {
    return this.collection('boats').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          assistance: boat.assistance || null,
          status: boat.status,
          suspension: boat.suspension || null,
          review: boat.review || null,
          revision: boat.revision,
        },
        $inc: {
          bookingFence: 1,
        },
      },
      {
        session,
      },
    );
  }
  withdrawBoatsUpdateOne({ id, boat, session }) {
    return this.collection('boats').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          status: 'draft',
          revision: boat.revision,
        },
      },
      {
        session,
      },
    );
  }
  scanFileBoatDocumentsFindOne({ metadata, id }) {
    return this.collection('boat_documents').findOne({
      _id: metadata.id,
      boatId: id,
    });
  }
  scanFileBoatDocumentsUpdateOne({ metadata, id, digest, changes, session }) {
    return this.collection('boat_documents').updateOne(
      {
        _id: metadata.id,
        boatId: id,
        sha256: digest,
      },
      {
        $set: changes,
      },
      {
        session,
      },
    );
  }
  scanFileBoatsUpdateOne({ id, boat, photo, session }) {
    return this.collection('boats').updateOne(
      {
        _id: id,
      },
      {
        $set: {
          assistedBy: boat.assistedBy || [],
          documents: boat.documents,
          pendingDocuments: boat.pendingDocuments || {},
          ...(photo
            ? {
                coverPhoto: boat.coverPhoto,
              }
            : {}),
          revision: boat.revision,
        },
        $inc: {
          bookingFence: 1,
        },
      },
      {
        session,
      },
    );
  }
  downloadBoatDocumentsFindOne({ documentId, id }) {
    return this.collection('boat_documents').findOne({
      _id: documentId,
      boatId: id,
    });
  }
  catalogBoatsFind() {
    return this.collection('boats')
      .find({
        status: 'approved',
      })
      .sort({
        'details.name': 1,
      })
      .toArray();
  }
  bookableBoatsFindOneAndUpdate({ id, session }) {
    return this.collection('boats').findOneAndUpdate(
      {
        _id: id,
        status: 'approved',
      },
      {
        $inc: {
          bookingFence: 1,
        },
      },
      {
        session,
        returnDocument: 'after',
      },
    );
  }
  bookableBoatsFindOne({ id }) {
    return this.collection('boats').findOne(
      {
        _id: id,
        status: 'approved',
      },
      {
        readConcern: {
          level: 'linearizable',
        },
        maxTimeMS: 5000,
      },
    );
  }
}
