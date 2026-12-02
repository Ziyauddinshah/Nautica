/** @file Staged public listing edits keep approved inventory available until independent review. */
import { randomUUID } from 'node:crypto';
import { ApiError } from '../errors.js';
import { privateBoat } from '../fleet/domain.js';
import { listingPhoto } from '../fleet/photo.js';
import { ownerMaintenance } from '../../src/domain/owner-maintenance.js';
export class ListingUpdates {
  constructor(fleet) {
    this.fleet = fleet;
    this.repo = fleet.repo;
    this.persistence = fleet.persistence;
  }
  async stage(id, actor, input) {
    if (actor.role !== 'owner')
      throw new ApiError(403, 'Only the boat owner may propose listing updates.');
    const initial = await this.fleet.load(id, actor);
    this.fleet.checkRevision(initial, input.revision);
    if (input.details && Object.keys(input.details).length)
      throw new ApiError(
        403,
        'Owners may submit photos only. Contact an admin to change boat information.',
      );
    if (!input.photo) throw new ApiError(400, 'Choose a boat photo to submit for review.');
    const photo = await listingPhoto(input.photo);
    return this.repo.transaction(async (session) => {
      const boat = await this.fleet.load(id, actor, session);
      this.fleet.checkRevision(boat, input.revision);
      if (!ownerMaintenance(boat))
        throw new ApiError(409, 'Use the registration draft to edit an unapproved boat.');
      boat.pendingListing = {
        id: randomUUID(),
        details: {},
        photo,
        requestedBy: 'owner:' + actor.id,
        requestedAt: new Date().toISOString(),
      };
      boat.listingReview = null;
      boat.revision++;
      await this.persistence.saveListing({
        id,
        changes: {
          pendingListing: boat.pendingListing,
          listingReview: null,
          revision: boat.revision,
        },
        session,
      });
      await this.fleet.audit(boat, actor, 'listing_update_requested', session, {
        requestId: boat.pendingListing.id,
      });
      return privateBoat(boat, actor, true);
    });
  }
  async scan(id, actor, input) {
    if (actor.role !== 'admin') throw new ApiError(403, 'Administrator access required.');
    const initial = await this.fleet.load(id, actor);
    this.fleet.checkRevision(initial, input.revision);
    const photo = initial.pendingListing?.photo;
    if (!photo) throw new ApiError(404, 'Pending listing photo not found.');
    let status;
    try {
      if ((await this.fleet.scan(Buffer.from(photo.data, 'base64'))) !== 'clean')
        throw new ApiError(503, 'File scanning is unavailable.', {
          publicCode: 'FILE_SCAN_UNAVAILABLE',
        });
      status = 'clean';
    } catch (error) {
      if (error.status !== 400) throw error;
      status = 'rejected';
    }
    return this.repo.transaction(async (session) => {
      const boat = await this.fleet.load(id, actor, session);
      this.fleet.checkRevision(boat, input.revision);
      if (boat.pendingListing?.id !== initial.pendingListing.id)
        throw new ApiError(409, 'The listing request changed. Reload before reviewing.');
      boat.pendingListing.photo.scanStatus = status;
      boat.revision++;
      await this.persistence.saveListing({
        id,
        changes: { pendingListing: boat.pendingListing, revision: boat.revision },
        session,
      });
      await this.fleet.audit(boat, actor, 'listing_photo_scanned', session, { result: status });
      return privateBoat(boat, actor, true);
    });
  }
  async review(id, actor, input) {
    if (actor.role !== 'admin') throw new ApiError(403, 'Administrator access required.');
    if (
      !['approve', 'reject'].includes(input.action) ||
      typeof input.notes !== 'string' ||
      input.notes.trim().length < 10 ||
      input.notes.length > 2000
    )
      throw new ApiError(400, 'Choose a review action and enter a reason.');
    return this.repo.transaction(async (session) => {
      const boat = await this.fleet.load(id, actor, session);
      this.fleet.checkRevision(boat, input.revision);
      const pending = boat.pendingListing;
      if (!pending || boat.status !== 'approved')
        throw new ApiError(409, 'No approved listing update is awaiting review.');
      if (pending.requestedBy === 'admin:' + actor.id)
        throw new ApiError(403, 'A different administrator must review this submission.');
      const changes = {
        pendingListing: null,
        revision: boat.revision + 1,
        listingReview: {
          status: input.action === 'approve' ? 'approved' : 'rejected',
          verified: input.action === 'approve' && input.verified === true,
          at: new Date().toISOString(),
          notes: input.notes.trim(),
        },
      };
      if (input.action === 'approve') {
        if (pending.photo && pending.photo.scanStatus !== 'clean')
          throw new ApiError(409, 'Run a clean safety scan before publishing this photo.');
        await this.repo.ownerAccess.requireOperating(boat.ownerId, session);
        await this.repo.verification.require(boat.ownerId, session);
        await this.repo.emailProof.require(boat.ownerId, session);
        if (input.verified !== true)
          throw new ApiError(400, 'Verify the boat photo before approving publication.');
        if (!pending.photo)
          throw new ApiError(
            409,
            'Only photo submissions can be published here. Reject older information-change requests.',
          );
        changes.coverPhoto = pending.photo;
      }
      Object.assign(boat, changes);
      await this.persistence.saveListing({ id, changes, session });
      await this.fleet.audit(boat, actor, 'listing_update_' + input.action, session, {
        requestId: pending.id,
        photoVerified: input.action === 'approve' && input.verified === true,
        notes: input.notes.trim(),
      });
      return privateBoat(boat, actor, true);
    });
  }
}
