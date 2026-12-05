/** @file Owner undertakings are revision-bound, quarantined and reviewed before reactivation. */
import { randomUUID, createHash } from 'node:crypto';
import { ApiError } from '../errors.js';
import { documentBytes, privateBoat } from '../fleet/domain.js';
import {
  assuranceFields,
  completedAssurance,
  assuranceEditable,
} from '../../src/domain/suspension-assurance.js';
import { SuspensionAssuranceRepository } from '../repositories/queries/suspension-assurance.js';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function requireApprovedAssurance(boat) {
  const assurance = boat.suspension?.assurance;
  if (
    !assurance ||
    assurance.suspensionId !== boat.suspension.id ||
    assurance.review?.status !== 'approved' ||
    assurance.review.verified !== true ||
    assurance.submittedBy !== boat.ownerId ||
    assurance.declaration !== true ||
    !completedAssurance(assurance.answers?.completion) ||
    !assurance.files?.some((file) => file.category === 'suspension_undertaking') ||
    assurance.files.some((file) => file.scanStatus !== 'clean')
  )
    throw new ApiError(
      409,
      'Submit the signed suspension undertaking and obtain admin assurance approval before reactivation.',
    );
}
export class SuspensionAssurance {
  constructor(fleet) {
    this.fleet = fleet;
    this.repo = fleet.repo;
    this.persistence = new SuspensionAssuranceRepository(this.repo.database || this.repo);
  }
  async submit(id, actor, input) {
    if (actor.role !== 'owner')
      throw new ApiError(403, 'The boat owner must submit the signed undertaking.');
    const answers = Object.fromEntries(
      assuranceFields.map((field) => {
        if (!field.options.some(([value]) => value === input.answers?.[field.id]))
          throw new ApiError(400, 'Select an option in each assurance dropdown.');
        return [field.id, input.answers[field.id]];
      }),
    );
    if (!completedAssurance(answers.completion) || input.declaration !== true)
      throw new ApiError(
        400,
        'Complete the corrective action and accept the undertaking before submission.',
      );
    const details = typeof input.details === 'string' ? input.details.trim() : '';
    if (
      details.length < 30 ||
      details.length > 3000 ||
      /[<>\x00-\x08\x0b\x0c\x0e-\x1f]/.test(details)
    )
      throw new ApiError(
        400,
        'Explain the corrective actions and prevention plan in 30–3000 characters.',
      );
    const files = [
      { input: input.signedDocument, category: 'suspension_undertaking' },
      ...(input.supportingDocument
        ? [{ input: input.supportingDocument, category: 'suspension_evidence' }]
        : []),
    ].map((item) => ({ ...documentBytes(item.input), id: randomUUID(), category: item.category }));
    if (files.reduce((sum, file) => sum + file.bytes.length, 0) > 5 * 1024 * 1024)
      throw new ApiError(400, 'Assurance uploads must total at most 5 MB.');
    return this.repo.transaction(async (session) => {
      const boat = await this.fleet.load(id, actor, session);
      this.fleet.checkRevision(boat, input.revision);
      if (!assuranceEditable(boat))
        throw new ApiError(
          409,
          'Assurance submissions are available only while the boat is suspended.',
        );
      boat.suspension ||= {
        id: randomUUID(),
        reason: boat.review?.suspensionReason || 'Existing suspension',
        at: new Date().toISOString(),
      };
      const metadata = [];
      for (const file of files) {
        const meta = {
          id: file.id,
          category: file.category,
          mime: file.mime,
          size: file.bytes.length,
          sha256: hash(file.bytes),
          scanStatus: 'quarantined',
        };
        await this.persistence.file(
          {
            _id: file.id,
            boatId: id,
            ownerId: boat.ownerId,
            suspensionId: boat.suspension.id,
            ...meta,
            bytes: file.bytes,
          },
          session,
        );
        metadata.push(meta);
      }
      boat.suspension.assurance = {
        id: randomUUID(),
        suspensionId: boat.suspension.id,
        answers,
        details,
        declaration: true,
        declarationVersion: 'suspension-v1',
        submittedBy: actor.id,
        submittedAt: new Date().toISOString(),
        files: metadata,
        review: { status: 'pending' },
      };
      await this.persistence.submission(boat, session);
      boat.revision++;
      await this.persistence.save(boat, session);
      await this.fleet.audit(boat, actor, 'assurance_submitted', session, {
        assuranceId: boat.suspension.assurance.id,
      });
      return privateBoat(boat, actor, true);
    });
  }
  async scan(id, actor, input) {
    if (actor.role !== 'admin') throw new ApiError(403, 'Administrator access required.');
    const initial = await this.fleet.load(id, actor);
    this.fleet.checkRevision(initial, input.revision);
    const metadata = initial.suspension?.assurance?.files?.find(
      (file) => file.id === input.documentId,
    );
    if (!assuranceEditable(initial) || !metadata)
      throw new ApiError(404, 'Assurance file not found.');
    const stored = await this.persistence.getFile(metadata.id, id);
    if (!stored) throw new ApiError(404, 'Assurance file not found.');
    const bytes = Buffer.from(stored.bytes.buffer);
    if (hash(bytes) !== metadata.sha256) throw new ApiError(409, 'File integrity check failed.');
    let scanStatus = 'clean';
    try {
      if ((await this.fleet.scan(bytes)) !== 'clean')
        throw new ApiError(503, 'File scanning is unavailable.');
    } catch (error) {
      if (error.status !== 400) throw error;
      scanStatus = 'rejected';
    }
    return this.repo.transaction(async (session) => {
      const boat = await this.fleet.load(id, actor, session);
      this.fleet.checkRevision(boat, input.revision);
      const current = boat.suspension?.assurance?.files?.find(
        (file) => file.id === metadata.id && file.sha256 === metadata.sha256,
      );
      if (!assuranceEditable(boat) || !current)
        throw new ApiError(409, 'Assurance changed. Reload boat details.');
      const changes = { scanStatus, scannedAt: new Date().toISOString() };
      Object.assign(current, changes);
      if (scanStatus !== 'clean' && boat.suspension.assurance.review.status === 'approved')
        boat.suspension.assurance.review = { status: 'pending' };
      boat.revision++;
      await this.persistence.scanFile(current.id, id, changes, session);
      await this.persistence.updateSubmission(boat.suspension.assurance, session);
      await this.persistence.save(boat, session);
      await this.fleet.audit(boat, actor, 'assurance_scanned', session, {
        documentId: current.id,
        scanStatus,
      });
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
      throw new ApiError(400, 'Choose an assurance decision and enter review notes.');
    return this.repo.transaction(async (session) => {
      const boat = await this.fleet.load(id, actor, session);
      this.fleet.checkRevision(boat, input.revision);
      const assurance = boat.suspension?.assurance;
      if (
        !assuranceEditable(boat) ||
        !assurance ||
        assurance.suspensionId !== boat.suspension.id ||
        assurance.review.status !== 'pending'
      )
        throw new ApiError(409, 'No pending assurance for this suspension.');
      if (
        input.action === 'approve' &&
        (input.verified !== true || assurance.files.some((file) => file.scanStatus !== 'clean'))
      )
        throw new ApiError(
          409,
          'Scan every assurance file clean and confirm manual review before approval.',
        );
      assurance.review = {
        status: input.action === 'approve' ? 'approved' : 'rejected',
        by: actor.id,
        at: new Date().toISOString(),
        notes: input.notes.trim(),
        verified: input.action === 'approve',
      };
      boat.revision++;
      await this.persistence.save(boat, session);
      await this.persistence.updateSubmission(assurance, session, true);
      await this.fleet.audit(boat, actor, 'assurance_' + input.action, session, {
        assuranceId: assurance.id,
        notes: input.notes.trim(),
      });
      return privateBoat(boat, actor, true);
    });
  }
  async download(id, documentId, actor) {
    const boat = await this.fleet.load(id, actor);
    const metadata = boat.suspension?.assurance?.files?.find((file) => file.id === documentId);
    if (!metadata || metadata.scanStatus !== 'clean')
      throw new ApiError(404, 'Assurance file is unavailable pending safety review.');
    const file = await this.persistence.getFile(documentId, id);
    if (!file || file.scanStatus !== 'clean')
      throw new ApiError(404, 'Assurance file is unavailable.');
    const bytes = Buffer.from(file.bytes.buffer);
    if (hash(bytes) !== metadata.sha256) throw new ApiError(409, 'File integrity check failed.');
    return { bytes, mime: metadata.mime, category: metadata.category };
  }
}
