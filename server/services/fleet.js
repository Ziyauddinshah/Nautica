import { SuspensionAssurance, requireApprovedAssurance } from './suspension-assurance.js';
import { ownerMaintenance, expiredDocumentCategories } from '../../src/domain/owner-maintenance.js';
import { ListingUpdates } from './listing-updates.js';
import { assistanceReasons, boatDocumentTypes } from '../../src/domain/fleet.js';
import { FleetRepository } from '../repositories/queries/fleet.js';
import { listingPhoto } from '../fleet/photo.js';
/** @file Boat ownership, document safety and approval workflows; repositories own database operations. */
import { enqueueNotice } from './notices.js';
import { randomUUID, createHash } from 'node:crypto';
import { ApiError } from '../errors.js';
import {
  indiaDate,
  boatDetails,
  boatDraftDetails,
  registrationKey,
  documentMetadata,
  documentBytes,
  completeDocuments,
  publicBoat,
  privateBoat,
  approvalChecks,
} from '../fleet/domain.js';
import { documentScanner } from '../fleet/scanner.js';
const actorKey = (actor) => actor.role + ':' + actor.id;
export class BoatRegistry {
  constructor(
    repository,
    {
      production = repository.config?.production || false,
      scan = documentScanner({
        NODE_ENV: production ? 'production' : 'development',
        CLAMAV_HOST: process.env.CLAMAV_HOST,
        CLAMAV_PORT: process.env.CLAMAV_PORT,
      }),
    } = {},
  ) {
    this.persistence =
      repository.repositories?.fleet || new FleetRepository(repository.database || repository);
    this.repo = repository;
    this.scan = scan;
    this.listings = new ListingUpdates(this);
    this.assurance = new SuspensionAssurance(this);
  }
  async audit(boat, actor, action, session, extra = {}) {
    await this.persistence.auditBoatAuditInsertOne({
      boat,
      actor,
      action,
      extra,
      session,
      actorReference: actorKey(actor),
    });
  }
  async load(id, actor, session) {
    const boat = await this.persistence.loadBoatsFindOne({
      id,
      session,
    });
    if (
      !boat ||
      (actor.role !== 'admin' && (boat.ownerId !== actor.id || boat.status === 'deleted'))
    )
      throw new ApiError(404, 'Boat not found.');
    if (actor.role !== 'admin') await this.repo.ownerAccess.requireRegistration(actor.id, session);
    return boat;
  }
  checkRevision(boat, revision) {
    if (!Number.isInteger(revision) || boat.revision !== revision)
      throw new ApiError(409, 'Boat changed. Reload before saving.');
  }
  canSubmit(boat, actor) {
    return (
      actor.role !== 'admin' ||
      boat.createdBy === actorKey(actor) ||
      (boat.assistance?.status === 'requested' &&
        ['draft', 'rejected', 'pending'].includes(boat.status))
    );
  }
  recordAssistance(boat, actor) {
    if (actor.role === 'admin' && boat.createdBy !== actorKey(actor))
      boat.assistedBy = [...new Set([...(boat.assistedBy || []), actor.id])];
  }
  async requestAssistance(id, actor, input) {
    if (actor.role !== 'owner')
      throw new ApiError(403, 'Only the owner can request registration assistance.');
    if (
      !assistanceReasons.includes(input.reason) ||
      (input.notes !== undefined && (typeof input.notes !== 'string' || input.notes.length > 1000))
    )
      throw new ApiError(
        400,
        'Choose an assistance reason and use at most 1000 characters for notes.',
      );
    return this.repo.transaction(async (session) => {
      const boat = await this.load(id, actor, session);
      this.checkRevision(boat, input.revision);
      if (!['draft', 'rejected'].includes(boat.status))
        throw new ApiError(409, 'Only draft registrations can request assistance.');
      if (boat.assistance?.status === 'requested') return privateBoat(boat, actor, true);
      boat.assistance = {
        status: 'requested',
        reason: input.reason,
        notes: (input.notes || '').trim(),
        requestedAt: new Date().toISOString(),
        missingDocuments: boatDocumentTypes
          .filter((type) => !boat.documents?.[type.id])
          .map((type) => type.id),
      };
      boat.revision++;
      await this.persistence.saveAssistance({ id, boat, session });
      await this.audit(boat, actor, 'assistance_requested', session);
      const owner = await this.persistence.onboardingOwner({ ownerId: boat.ownerId, session });
      await enqueueNotice(
        this.repo,
        {
          id: 'boat-assistance:' + id + ':' + boat.revision,
          boatId: id,
          channels: ['email'],
          notice: {
            event: 'boat_assistance_requested',
            assistance: { ownerId: boat.ownerId, requestedAt: boat.assistance.requestedAt },
            reference: id,
            language: boat.language,
            heading: 'Boat registration assistance requested',
            body: 'Sign in to boat registration to arrange assistance. This draft is not approved for bookings.',
            fields: [['Vessel', boat.details.name]],
          },
          recipients: [
            { audience: 'owner', email: owner?.email, userId: boat.ownerId },
            { audience: 'admin' },
          ],
        },
        session,
      );
      return privateBoat(boat, actor, true);
    });
  }
  async mutable(boat, session) {
    const today = indiaDate();
    if (
      (await this.persistence.mutableBookingsFindOne({
        boat,
        today,
        session,
      })) ||
      (await this.persistence.mutablePaymentsFindOne({
        boat,
        session,
      }))
    )
      throw new ApiError(
        409,
        'Boat has upcoming bookings or active checkout holds. Changes need operational reconciliation first.',
      );
  }
  async create(actor, input) {
    if (actor.role !== 'admin') await this.repo.ownerAccess.requireRegistration(actor.id);
    const quick = input.quick === true;
    if (quick && actor.role !== 'owner')
      throw new ApiError(400, 'Quick registration is for the signed-in owner.');
    const details = quick ? boatDraftDetails(input, '') : boatDetails(input),
      boat = {
        _id: 'BT-' + randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase(),
        ownerId: actor.role === 'owner' ? actor.id : null,
        createdBy: actorKey(actor),
        status: 'draft',
        language: input.language === 'hi' ? 'hi' : 'en',
        revision: 1,
        details,
        registrationStage: quick ? 'basic' : 'complete',
        registrationKey: quick ? null : registrationKey(details),
        documents: {},
        createdAt: new Date().toISOString(),
        bookingFence: 0,
      };
    try {
      return await this.repo.transaction(async (session) => {
        if (actor.role !== 'admin')
          await this.repo.ownerAccess.requireRegistration(actor.id, session);
        if (actor.role === 'admin') {
          const owner =
            typeof input.ownerEmail === 'string'
              ? await this.persistence.createUsersFindOne({
                  input,
                  session,
                })
              : null;
          if (!owner)
            throw new ApiError(400, 'Enter the registered email of a verified boat owner.');
          await this.repo.ownerAccess.requireRegistration(owner._id, session);
          boat.ownerId = owner._id;
        }
        if (!quick) {
          await this.repo.verification.require(boat.ownerId, session);
          await this.repo.emailProof.require(boat.ownerId, session);
        } else {
          const owner = await this.persistence.onboardingOwner({ ownerId: boat.ownerId, session });
          if (!owner) throw new ApiError(401, 'Sign in before registering a boat.');
          boat.details = boatDraftDetails(input, owner.name);
          boat.registrationKey = 'draft:' + boat._id;
        }
        if (actor.role === 'owner')
          await this.persistence.createUsersUpdateOne({
            actor,
            session,
          });
        if (
          actor.role === 'owner' &&
          (await this.persistence.createBoatsCountDocuments({
            actor,
            session,
          })) >= 10
        )
          throw new ApiError(409, 'Too many unfinished registrations. Contact an administrator.');
        await this.persistence.createBoatsInsertOne({
          boat,
          session,
        });
        await this.audit(boat, actor, 'created', session);
        return privateBoat(boat, actor, true);
      });
    } catch (error) {
      if (error.code === 11000)
        throw new ApiError(
          409,
          'This boat registration is already registered. Contact an administrator.',
        );
      throw error;
    }
  }
  async list(actor, query = {}) {
    if (
      actor.role === 'admin' &&
      query.status &&
      !['all', 'draft', 'pending', 'approved', 'suspended', 'rejected', 'deleted'].includes(
        query.status,
      )
    )
      throw new ApiError(400, 'Invalid fleet status filter.');
    if (actor.role !== 'admin') await this.repo.ownerAccess.requireRegistration(actor.id);
    const offset = Number(query.offset || 0),
      limit = 50;
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000)
      throw new ApiError(400, 'Invalid page.');
    return this.repo.transaction(async (session) => ({
      boats: (
        await this.persistence.listBoatsFind({
          session,
          offset,
          limit,
          actor,
          assistance: query.assistance === 'requested',
          pending: actor.role === 'admin' && query.status === 'pending',
          status: actor.role === 'admin' ? query.status : undefined,
        })
      ).map((boat) => privateBoat(boat, actor, true)),
      total: await this.persistence.listBoatsCountDocuments({
        session,
        actor,
        assistance: query.assistance === 'requested',
        pending: actor.role === 'admin' && query.status === 'pending',
        status: actor.role === 'admin' ? query.status : undefined,
      }),
      offset,
      limit,
    }));
  }
  async detail(id, actor) {
    const boat = await this.load(id, actor);
    const audits = await this.persistence.detailBoatAuditFind({
      id,
      actor,
    });
    const ownerContact =
      actor.role === 'admin' && boat.assistance?.status === 'requested'
        ? await this.persistence.onboardingOwner({ ownerId: boat.ownerId })
        : null;
    return {
      ...privateBoat(boat, actor, true),
      ...(ownerContact
        ? {
            ownerContact: {
              name: ownerContact.name,
              email: ownerContact.email,
              phone: ownerContact.phone,
            },
          }
        : {}),
      ...(actor.role === 'admin'
        ? {
            ownerVerification: await this.repo.verification.status(boat.ownerId),
          }
        : {}),
      audit: audits,
    };
  }
  async assignOwner(id, actor, input) {
    if (actor.role !== 'admin') throw new ApiError(403, 'Administrator access required.');
    if (
      typeof input.ownerEmail !== 'string' ||
      input.declaration !== true ||
      typeof input.notes !== 'string' ||
      input.notes.trim().length < 10 ||
      input.notes.length > 2000
    )
      throw new ApiError(
        400,
        'Enter the verified owner email, authority declaration and review notes.',
      );
    return this.repo.transaction(async (session) => {
      const boat = await this.load(id, actor, session);
      this.checkRevision(boat, input.revision);
      if (boat.ownerId)
        throw new ApiError(
          409,
          'This boat already has an owner. Ownership transfers need separate review.',
        );
      const user = await this.persistence.assignOwnerUsersFindOne({
        input,
        session,
      });
      if (!user) throw new ApiError(400, 'Enter the registered email of a verified boat owner.');
      await this.repo.ownerAccess.requireRegistration(user._id, session);
      await this.repo.verification.require(user._id, session);
      await this.repo.emailProof.require(user._id, session);
      try {
        boatDetails(boat.details);
      } catch {
        boat.registrationStage = 'basic';
      }
      boat.ownerId = user._id;
      boat.status = 'draft';
      boat.revision++;
      boat.createdBy = actorKey(actor);
      boat.review = null;
      await this.persistence.assignOwnerBoatsUpdateOne({
        id,
        user,
        boat,
        session,
      });
      await this.audit(boat, actor, 'owner_linked', session, {
        ownerId: user._id,
        notes: input.notes.trim(),
      });
      return privateBoat(boat, actor, true);
    });
  }
  async uploadPhoto(id, actor, input) {
    const initial = await this.load(id, actor);
    this.checkRevision(initial, input.revision);
    if (!this.canSubmit(initial, actor))
      throw new ApiError(403, 'Only the submitting owner or admin may upload listing photos.');
    if (actor.role === 'owner' && ownerMaintenance(initial))
      return this.stageListing(id, actor, { revision: input.revision, photo: input });
    const photo = await listingPhoto(input);
    return this.update(
      id,
      actor,
      {
        revision: input.revision,
        details: initial.details,
        quick: initial.registrationStage === 'basic',
      },
      photo,
    );
  }
  async stageListing(id, actor, input) {
    return this.listings.stage(id, actor, input);
  }
  async scanListing(id, actor, input) {
    return this.listings.scan(id, actor, input);
  }
  async reviewListing(id, actor, input) {
    return this.listings.review(id, actor, input);
  }
  async privatePhoto(id, actor, pending = false) {
    const boat = await this.load(id, actor);
    const photo = pending ? boat.pendingListing?.photo : boat.coverPhoto;
    if (!photo || photo.scanStatus !== 'clean') throw new ApiError(404, 'Photo not found.');
    return Buffer.from(photo.data, 'base64');
  }
  async publicPhoto(id) {
    try {
      await this.bookable(id, indiaDate());
    } catch (error) {
      if ([400, 404, 409].includes(error.status)) throw new ApiError(404, 'Photo not found.');
      throw error;
    }
    const boat = await this.persistence.publicPhotoBoatsFindOne({
      id,
    });
    if (!boat?.coverPhoto || boat.coverPhoto.scanStatus !== 'clean')
      throw new ApiError(404, 'Photo not found.');
    return Buffer.from(boat.coverPhoto.data, 'base64');
  }
  async update(id, actor, input, photo = null) {
    try {
      return await this.repo.transaction(async (session) => {
        const boat = await this.load(id, actor, session);
        this.checkRevision(boat, input.revision);
        if (actor.role === 'owner' && ownerMaintenance(boat))
          throw new ApiError(
            403,
            'Owners may upload photos and expired documents only. Contact an admin for other changes.',
          );
        if (!this.canSubmit(boat, actor))
          throw new ApiError(403, 'Only the submitting owner or admin may edit boat details.');
        if (!['draft', 'rejected', 'approved', 'suspended'].includes(boat.status))
          throw new ApiError(409, 'Withdraw a pending submission before editing.');
        if (input.quick === true && boat.registrationStage !== 'basic')
          throw new ApiError(400, 'Completed registrations require the detailed form.');
        if (boat.registrationStage !== 'basic' && boat.assistance?.status !== 'requested')
          await this.repo.verification.require(boat.ownerId, session);
        await this.mutable(boat, session);
        if (Object.keys(boat.pendingDocuments || {}).length)
          throw new ApiError(409, 'Review pending document renewals before editing boat details.');
        const details =
          input.quick === true
            ? boatDraftDetails(input.details, boat.details.operatorName)
            : boatDetails(input.details);
        if (
          input.quick !== true &&
          boat.registrationStage !== 'basic' &&
          registrationKey(details) !== boat.registrationKey
        )
          throw new ApiError(
            409,
            'Registration identity cannot be changed. Contact an administrator.',
          );
        if (input.quick !== true) {
          boat.registrationKey = registrationKey(details);
          boat.registrationStage = 'complete';
        }
        this.recordAssistance(boat, actor);
        if (photo) boat.coverPhoto = photo;
        boat.details = details;
        boat.pendingListing = null;
        boat.listingReview = null;
        boat.status = 'draft';
        boat.revision++;
        boat.review = null;
        await this.persistence.updateBoatsUpdateOne({
          id,
          details,
          photo,
          boat,
          session,
        });
        await this.audit(boat, actor, 'details_updated', session);
        return privateBoat(boat, actor, true);
      });
    } catch (error) {
      if (error.code === 11000)
        throw new ApiError(
          409,
          'This boat registration is already registered. Contact an administrator.',
        );
      throw error;
    }
  }
  async upload(id, actor, input) {
    const initial = await this.load(id, actor);
    this.checkRevision(initial, input.revision);
    if (!this.canSubmit(initial, actor))
      throw new ApiError(403, 'Only the submitting owner or admin may upload documents.');
    if (ownerMaintenance(initial) && input.declaration !== true)
      throw new ApiError(400, 'Accept the authenticity declaration for document renewal.');
    const metadataPending = input.metadataPending === true;
    if (
      metadataPending &&
      (actor.role !== 'owner' ||
        !['draft', 'rejected'].includes(initial.status) ||
        (initial.registrationStage !== 'basic' && initial.assistance?.status !== 'requested'))
    )
      throw new ApiError(
        400,
        'Deferred document details are only available for assisted private drafts.',
      );
    const category = boatDocumentTypes.find((type) => type.id === input.category);
    if (metadataPending && !category) throw new ApiError(400, 'Choose a valid document category.');
    const metadata = metadataPending
        ? {
            category: category.id,
            number: null,
            issuer: null,
            issuedOn: null,
            expiresOn: null,
            metadataPending: true,
          }
        : documentMetadata(input),
      file = documentBytes(input),
      scanStatus = 'quarantined',
      sha256 = createHash('sha256').update(file.bytes).digest('hex'),
      documentId = randomUUID();
    return this.repo.transaction(async (session) => {
      const boat = await this.load(id, actor, session);
      this.checkRevision(boat, input.revision);
      if (!this.canSubmit(boat, actor))
        throw new ApiError(403, 'Only the submitting owner or admin may upload documents.');
      if (
        metadataPending &&
        (!['draft', 'rejected'].includes(boat.status) ||
          (boat.registrationStage !== 'basic' && boat.assistance?.status !== 'requested'))
      )
        throw new ApiError(409, 'Document upload phase changed. Reload boat details.');
      if (!['draft', 'rejected', 'approved', 'suspended'].includes(boat.status))
        throw new ApiError(409, 'Withdraw a pending submission before changing documents.');
      if (boat.registrationStage !== 'basic' && boat.assistance?.status !== 'requested')
        await this.repo.verification.require(boat.ownerId, session);
      this.recordAssistance(boat, actor);
      if (actor.role === 'owner' && ownerMaintenance(boat)) {
        if (
          !expiredDocumentCategories(boat, indiaDate()).some(
            (type) => type.id === metadata.category,
          )
        )
          throw new ApiError(403, 'Owners may replace expired documents only.');
        if (!metadata.expiresOn || metadata.expiresOn < indiaDate())
          throw new ApiError(400, 'The replacement document must be currently valid.');
      }
      const renewal = ownerMaintenance(boat);
      if (!renewal) await this.mutable(boat, session);
      const stored = await this.persistence.uploadBoatDocumentsAggregate({
        id,
        session,
      });
      if (stored && (stored.total + file.bytes.length > 100 * 1024 * 1024 || stored.count >= 64))
        throw new ApiError(409, 'Document storage limit reached. Contact an administrator.');
      await this.persistence.uploadBoatDocumentsInsertOne({
        documentId,
        id,
        boat,
        actor,
        metadata,
        file,
        sha256,
        scanStatus,
        session,
        actorReference: actorKey(actor),
      });
      const nextDocument = {
        ...metadata,
        id: documentId,
        mime: file.mime,
        size: file.bytes.length,
        sha256,
        scanStatus,
      };
      if (renewal)
        boat.pendingDocuments = {
          ...(boat.pendingDocuments || {}),
          [metadata.category]: {
            ...nextDocument,
            uploadedBy: actorKey(actor),
          },
        };
      else {
        boat.documents[metadata.category] = nextDocument;
        boat.status = 'draft';
        boat.review = null;
      }
      boat.revision++;
      await this.persistence.uploadBoatsUpdateOne({
        id,
        boat,
        session,
      });
      await this.audit(
        boat,
        actor,
        renewal ? 'document_renewal_uploaded' : 'document_uploaded',
        session,
        {
          category: metadata.category,
          documentId,
          sha256,
        },
      );
      return privateBoat(boat, actor, true);
    });
  }
  async completeDocumentMetadata(id, actor, input) {
    if (actor.role !== 'admin') throw new ApiError(403, 'Administrator access required.');
    return this.repo.transaction(async (session) => {
      const boat = await this.load(id, actor, session);
      this.checkRevision(boat, input.revision);
      if (!this.canSubmit(boat, actor) || !['draft', 'rejected'].includes(boat.status))
        throw new ApiError(
          403,
          'Owner assistance or submitter authority is required for document changes.',
        );
      await this.mutable(boat, session);
      const document = Object.values(boat.documents || {}).find(
        (doc) => doc.id === input.documentId,
      );
      if (!document) throw new ApiError(404, 'Document not found.');
      if (document.scanStatus !== 'clean')
        throw new ApiError(
          409,
          'Run a clean safety scan before completing manual document review.',
        );
      const metadata = documentMetadata({ ...input, category: document.category });
      Object.assign(document, metadata, { metadataPending: false });
      this.recordAssistance(boat, actor);
      boat.revision++;
      boat.review = null;
      await this.persistence.saveDocumentMetadata({ id, boat, session });
      await this.audit(boat, actor, 'document_details_completed', session, {
        documentId: document.id,
        category: document.category,
      });
      return privateBoat(boat, actor, true);
    });
  }
  async reviewRenewals(id, actor, input) {
    if (actor.role !== 'admin') throw new ApiError(403, 'Administrator access required.');
    if (
      !['approve', 'reject'].includes(input.action) ||
      typeof input.notes !== 'string' ||
      input.notes.trim().length < 10 ||
      input.notes.length > 2000
    )
      throw new ApiError(400, 'Choose a review action and enter a reason.');
    return this.repo.transaction(async (session) => {
      const boat = await this.load(id, actor, session);
      this.checkRevision(boat, input.revision);
      const pending = boat.pendingDocuments || {};
      if (!Object.keys(pending).length)
        throw new ApiError(409, 'No document renewals are awaiting review.');
      if (input.action === 'approve') {
        if (!ownerMaintenance(boat))
          throw new ApiError(409, 'Only reviewed boats can approve document replacements.');
        if (Object.values(pending).some((doc) => doc.uploadedBy === actorKey(actor)))
          throw new ApiError(403, 'A different administrator must review this submission.');
        await this.repo.verification.require(boat.ownerId, session);
        approvalChecks(input);
        const merged = {
          ...boat.documents,
        };
        for (const [category, document] of Object.entries(pending)) {
          if (
            boat.documents[category]?.expiresOn &&
            document.expiresOn &&
            document.expiresOn < boat.documents[category].expiresOn
          )
            throw new ApiError(409, 'A renewal cannot shorten an approved document validity.');
          const clean = {
            ...document,
          };
          delete clean.uploadedBy;
          merged[category] = clean;
        }
        const latestBooking = await this.persistence.reviewRenewalsBookingsFind({
          id,
          session,
        });
        const latestHold = await this.persistence.reviewRenewalsPaymentsFind({
          id,
          session,
        });
        const date = [indiaDate(), latestBooking?.trip.date, latestHold?.payload.date]
          .filter(Boolean)
          .sort()
          .at(-1);
        if (
          !completeDocuments(
            {
              ...boat,
              documents: merged,
            },
            date,
            true,
          )
        )
          throw new ApiError(
            409,
            'Renewal documents must cover all confirmed journeys and active checkouts.',
          );
        boat.documents = merged;
      }
      boat.pendingDocuments = {};
      boat.revision++;
      boat.renewalReview = {
        status: input.action === 'approve' ? 'approved' : 'rejected',
        notes: input.notes.trim(),
        at: new Date().toISOString(),
        by: actor.id,
      };
      await this.persistence.reviewRenewalsBoatsUpdateOne({
        id,
        boat,
        session,
      });
      await this.audit(boat, actor, 'document_renewal_' + input.action, session, {
        notes: input.notes.trim(),
        documents: Object.values(pending).map((doc) => doc.id),
      });
      const owner = boat.ownerId
        ? await this.persistence.reviewRenewalsUsersFindOne({
            boat,
            session,
          })
        : null;
      await enqueueNotice(
        this.repo,
        {
          id: 'renewal:' + id + ':' + boat.revision,
          boatId: id,
          notice: {
            event: 'document_renewal_' + input.action,
            reference: id,
            language: boat.language,
            heading:
              input.action === 'approve'
                ? 'Boat document renewal approved'
                : 'Boat document renewal declined',
            body: 'View your boat registration for the reviewed document status and decision reason.',
            fields: [['Vessel', boat.details.name]],
          },
          recipients: [
            ...(owner
              ? [
                  {
                    audience: 'owner',
                    email: owner.email,
                    phone: owner.phone,
                  },
                ]
              : []),
            {
              audience: 'admin',
            },
          ],
        },
        session,
      );
      return privateBoat(boat, actor, true);
    });
  }
  async submit(id, actor, input) {
    return this.repo.transaction(async (session) => {
      const boat = await this.load(id, actor, session);
      this.checkRevision(boat, input.revision);
      if (!this.canSubmit(boat, actor))
        throw new ApiError(403, 'Only the submitting owner or admin may submit.');
      if (!['draft', 'rejected'].includes(boat.status))
        throw new ApiError(409, 'Boat is not ready for submission.');
      if (boat.registrationStage === 'basic')
        throw new ApiError(409, 'Save complete registration details before submitting for review.');
      await this.repo.verification.require(boat.ownerId, session);
      boatDetails(boat.details);
      this.recordAssistance(boat, actor);
      if (input.declaration !== true || !completeDocuments(boat))
        throw new ApiError(
          400,
          'Attach every required, valid document and accept the operator declaration.',
        );
      boat.status = 'pending';
      boat.revision++;
      boat.submittedAt = new Date().toISOString();
      await this.persistence.submitBoatsUpdateOne({
        id,
        boat,
        session,
      });
      await this.audit(boat, actor, 'submitted', session);
      return privateBoat(boat, actor, true);
    });
  }
  async review(id, actor, input) {
    if (actor.role !== 'admin') throw new ApiError(403, 'Administrator access required.');
    if (
      !['approve', 'reject', 'suspend', 'withdraw', 'delete'].includes(input.action) ||
      typeof input.notes !== 'string' ||
      input.notes.trim().length < 10 ||
      input.notes.length > 2000
    )
      throw new ApiError(400, 'Choose a review action and enter a reason.');
    return this.repo.transaction(async (session) => {
      const boat = await this.load(id, actor, session);
      this.checkRevision(boat, input.revision);
      const priorStatus = boat.status;
      if (input.action === 'approve' || input.action === 'reject') {
        if (
          !(input.action === 'approve' ? ['pending', 'suspended'] : ['pending']).includes(
            boat.status,
          )
        )
          throw new ApiError(
            409,
            'Only pending submissions or suspended boats awaiting reapproval can be approved.',
          );
        if (boat.createdBy === actorKey(actor) || boat.assistedBy?.includes(actor.id))
          throw new ApiError(403, 'A different administrator must review this submission.');
      }
      if (input.action === 'approve') {
        await this.repo.ownerAccess.requireOperating(boat.ownerId, session);
        boatDetails(boat.details);
        await this.repo.verification.require(boat.ownerId, session);
        const checks = approvalChecks(input);
        if (priorStatus === 'suspended' || (boat.suspension && !boat.suspension.resolvedAt)) {
          requireApprovedAssurance(boat);
          boat.suspension.resolvedAt = new Date().toISOString();
          boat.suspension.resolvedBy = actor.id;
        }
        if (!completeDocuments(boat, undefined, true))
          throw new ApiError(409, 'Documents are missing, expired or not clean.');
        boat.review = {
          by: actor.id,
          at: new Date().toISOString(),
          notes: input.notes.trim(),
          checks,
        };
        boat.status = 'approved';
        if (boat.assistance)
          boat.assistance = {
            ...boat.assistance,
            status: 'completed',
            completedAt: boat.review.at,
          };
      }
      if (input.action === 'reject') {
        boat.status = 'rejected';
        boat.review = {
          by: actor.id,
          at: new Date().toISOString(),
          notes: input.notes.trim(),
        };
      }
      if (input.action === 'suspend') {
        if (['deleted', 'suspended'].includes(boat.status))
          throw new ApiError(409, 'This boat cannot be suspended.');
        boat.status = 'suspended';
        boat.suspension = {
          id: randomUUID(),
          reason: input.notes.trim(),
          at: new Date().toISOString(),
          by: actor.id,
          assurance: null,
        };
        boat.review = {
          ...boat.review,
          suspensionReason: input.notes.trim(),
        };
      }
      if (input.action === 'delete') {
        if (boat.status === 'deleted') throw new ApiError(409, 'Boat is already archived.');
        if (input.confirmId !== id)
          throw new ApiError(400, 'Type the boat ID to confirm archival.');
        await this.mutable(boat, session);
        await this.repo.ownerAccess.requireArchiveableBoats([boat], session);
        boat.status = 'deleted';
        boat.review = {
          ...boat.review,
          archivedAt: new Date().toISOString(),
          archivedBy: actor.id,
          archiveReason: input.notes.trim(),
        };
        if (boat.assistance) boat.assistance = { ...boat.assistance, status: 'completed' };
      }
      if (input.action === 'withdraw') {
        if (boat.status !== 'pending')
          throw new ApiError(409, 'Only a pending submission can be withdrawn.');
        boat.status = 'draft';
      }
      boat.revision++;
      await this.persistence.reviewBoatsUpdateOne({
        id,
        boat,
        session,
      });
      await this.audit(
        boat,
        actor,
        input.action === 'approve' && priorStatus === 'suspended' ? 'reactivated' : input.action,
        session,
        {
          notes: input.notes.trim(),
        },
      );
      if (input.action === 'approve') {
        const owner = await this.persistence.approvalOwner({ ownerId: boat.ownerId, session });
        if (!owner?.email)
          throw new ApiError(409, 'The boat owner account is unavailable. Reload boat details.');
        await enqueueNotice(
          this.repo,
          {
            id: 'boat-approval:' + id + ':' + boat.revision,
            boatId: id,
            channels: ['email'],
            notice: {
              event: 'boat_approved',
              reference: id,
              language: boat.language,
              heading: 'Boat registration approved',
              body: 'Your boat registration has passed admin review. Sign in to Nautica to view its current listing status.',
              approval: { ownerId: boat.ownerId, approvedAt: boat.review.at },
              fields: [
                ['Vessel', boat.details.name],
                ['Status', 'approved'],
                ['Approved at', boat.review.at],
              ],
            },
            recipients: [
              { audience: 'owner', email: owner.email, userId: boat.ownerId },
              { audience: 'admin' },
            ],
          },
          session,
        );
      }
      return privateBoat(boat, actor, true);
    });
  }
  async withdraw(id, actor, input) {
    return this.repo.transaction(async (session) => {
      const boat = await this.load(id, actor, session);
      this.checkRevision(boat, input.revision);
      if (boat.status !== 'pending')
        throw new ApiError(409, 'Only a pending submission can be withdrawn.');
      boat.status = 'draft';
      boat.revision++;
      await this.persistence.withdrawBoatsUpdateOne({
        id,
        boat,
        session,
      });
      await this.audit(boat, actor, 'withdraw', session);
      return privateBoat(boat, actor, true);
    });
  }
  /** Scan immutable stored bytes outside a transaction; apply only to the same boat revision. */
  async scanFile(id, actor, input) {
    if (actor.role !== 'admin') throw new ApiError(403, 'Administrator access required.');
    const initial = await this.load(id, actor);
    this.checkRevision(initial, input.revision);
    const photo = input.target === 'photo';
    if (!photo && input.target !== 'document') throw new ApiError(400, 'Choose a file to scan.');
    const entries = [initial.documents || {}, initial.pendingDocuments || {}];
    const metadata = photo
      ? initial.coverPhoto
      : entries.flatMap(Object.values).find((doc) => doc.id === input.documentId);
    if (!metadata) throw new ApiError(404, 'File not found.');
    const stored = photo
      ? null
      : await this.persistence.scanFileBoatDocumentsFindOne({
          metadata,
          id,
        });
    if (!photo && !stored) throw new ApiError(404, 'File not found.');
    const bytes = photo ? Buffer.from(metadata.data, 'base64') : Buffer.from(stored.bytes.buffer);
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (!photo && digest !== stored.sha256) throw new ApiError(409, 'File integrity check failed.');
    let status;
    try {
      if ((await this.scan(bytes)) !== 'clean')
        throw new ApiError(503, 'File scanning is unavailable.', {
          publicCode: 'FILE_SCAN_UNAVAILABLE',
        });
      status = 'clean';
    } catch (error) {
      if (error.status !== 400) throw error;
      status = 'rejected';
    }
    return this.repo.transaction(async (session) => {
      const boat = await this.load(id, actor, session);
      this.checkRevision(boat, input.revision);
      const scannedAt = new Date().toISOString();
      const changes = {
        scanStatus: status,
        scannedAt,
      };
      if (photo) {
        if (
          !boat.coverPhoto ||
          createHash('sha256').update(Buffer.from(boat.coverPhoto.data, 'base64')).digest('hex') !==
            digest
        )
          throw new ApiError(409, 'File changed. Reload boat details.');
        Object.assign(boat.coverPhoto, changes);
      } else {
        const current = [
          ...Object.values(boat.documents || {}),
          ...Object.values(boat.pendingDocuments || {}),
        ].find((doc) => doc.id === metadata.id && doc.sha256 === digest);
        if (!current) throw new ApiError(409, 'File changed. Reload boat details.');
        Object.assign(current, changes);
        const result = await this.persistence.scanFileBoatDocumentsUpdateOne({
          metadata,
          id,
          digest,
          changes,
          session,
        });
        if (result.matchedCount !== 1)
          throw new ApiError(409, 'File changed. Reload boat details.');
      }
      boat.revision++;
      await this.persistence.scanFileBoatsUpdateOne({
        id,
        boat,
        photo,
        session,
      });
      await this.audit(boat, actor, 'file_scanned', session, {
        documentId: photo ? 'photo' : metadata.id,
        sha256: digest,
        scanStatus: status,
      });
      return privateBoat(boat, actor, true);
    });
  }
  async download(id, documentId, actor) {
    await this.load(id, actor);
    const doc = await this.persistence.downloadBoatDocumentsFindOne({
      documentId,
      id,
    });
    if (!doc) throw new ApiError(404, 'Document not found.');
    if (doc.scanStatus !== 'clean')
      throw new ApiError(409, 'File is quarantined until its safety scan passes.');
    return {
      mime: doc.mime,
      bytes: Buffer.from(doc.bytes.buffer),
      category: doc.category,
    };
  }
  async catalog() {
    const today = indiaDate();
    const rows = await this.persistence.catalogBoatsFind();
    return {
      boats: (
        await Promise.all(
          rows
            .filter((boat) => completeDocuments(boat, today, true))
            .map(async (boat) => {
              const state = await this.repo.verification.status(boat.ownerId);
              const access = await this.repo.ownerAccess.status(boat.ownerId);
              return state.registrationEligible &&
                access.canRegister &&
                (!access.identityRequired || state.identityVerified)
                ? publicBoat(boat)
                : null;
            }),
        )
      ).filter(Boolean),
    };
  }
  async bookable(id, date, session) {
    const boat = session
      ? await this.persistence.bookableBoatsFindOneAndUpdate({
          id,
          session,
        })
      : await this.persistence.bookableBoatsFindOne({
          id,
        });
    if (!boat || !completeDocuments(boat, date, true))
      throw new ApiError(409, 'Boat is not approved or its documents are not valid for this trip.');
    await this.repo.ownerAccess.requireOperating(boat.ownerId, session);
    await this.repo.verification.require(boat.ownerId, session);
    return publicBoat(boat);
  }
}
