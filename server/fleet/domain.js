/** @file Pure validation and business rules for boat ownership, private document and approval workflows. */
import { ApiError } from '../errors.js';
import { types, seatLayout } from '../../src/domain/booking.js';
import { boatDocumentTypes, fleetChecks } from '../../src/domain/fleet.js';
export const indiaDate = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const text = (value, min, max) =>
  typeof value === 'string' &&
  value.trim().length >= min &&
  value.trim().length <= max &&
  !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value);
export function boatDetails(input) {
  if (!input || typeof input !== 'object') throw new ApiError(400, 'Enter complete boat details.');
  for (const [key, min, max] of [
    ['name', 2, 80],
    ['operatorName', 2, 120],
    ['registrationNumber', 3, 60],
    ['registrationAuthority', 3, 160],
    ['boardingInstructions', 10, 600],
    ['description', 20, 1500],
  ])
    if (!text(input[key], min, max))
      throw new ApiError(400, 'Enter valid boat, operator and registration details.');
  if (
    !/^[A-Z0-9 /.-]+$/i.test(input.registrationNumber) ||
    !types.slice(1).includes(input.type) ||
    !['manual', 'motor', 'electric'].includes(input.propulsion) ||
    !['Assi Ghat', 'Dashashwamedh Ghat'].includes(input.pier) ||
    !Number.isInteger(input.capacity) ||
    input.capacity < 1 ||
    input.capacity > 60 ||
    !Number.isSafeInteger(input.fare) ||
    input.fare < 100 ||
    input.fare > 100000000 ||
    !Number.isInteger(input.lifeJackets) ||
    input.lifeJackets < input.capacity + 1 ||
    input.lifeJackets > 200 ||
    input.captainIncluded !== true
  )
    throw new ApiError(400, 'Check capacity, fare, life jackets, captain and operating location.');
  if (
    !Array.isArray(input.amenities) ||
    input.amenities.length > 12 ||
    input.amenities.some((item) => !text(item, 2, 60))
  )
    throw new ApiError(400, 'Enter valid amenities.');
  for (const key of [
    'accessibilityNotes',
    'safetyNotes',
    'descriptionHi',
    'boardingInstructionsHi',
    'accessibilityNotesHi',
    'safetyNotesHi',
  ]) {
    if (input[key] !== undefined && input[key] !== '' && !text(input[key], 5, 600))
      throw new ApiError(400, 'Enter valid accessibility and safety information.');
  }
  // Seat labels are generated from the declared capacity; approval requires the actual layout proof.
  const result = {};
  for (const key of [
    'name',
    'operatorName',
    'registrationNumber',
    'registrationAuthority',
    'boardingInstructions',
    'description',
    'type',
    'propulsion',
    'pier',
    'capacity',
    'fare',
    'lifeJackets',
    'captainIncluded',
  ])
    result[key] = typeof input[key] === 'string' ? input[key].trim() : input[key];
  result.accessibilityNotes = (input.accessibilityNotes || '').trim();
  result.safetyNotes = (input.safetyNotes || '').trim();
  for (const key of [
    'descriptionHi',
    'boardingInstructionsHi',
    'accessibilityNotesHi',
    'safetyNotesHi',
  ])
    result[key] = (input[key] || '').trim();
  result.amenities = [...new Set(input.amenities.map((value) => value.trim()))];
  result.timeZone = 'Asia/Kolkata';
  result.jurisdiction = 'IN-UP-Varanasi';
  result.tone = '#366b72';
  return result;
}
/** Basic records are private drafts, not certified or bookable listings. */
export function boatDraftDetails(input, ownerName) {
  if (
    !input ||
    !text(input.name, 2, 80) ||
    !types.slice(1).includes(input.type) ||
    !['Assi Ghat', 'Dashashwamedh Ghat'].includes(input.pier) ||
    !Number.isInteger(input.capacity) ||
    input.capacity < 1 ||
    input.capacity > 60
  )
    throw new ApiError(400, 'Enter a boat name, type, boarding pier and passenger capacity.');
  const amenities = input.amenities || [];
  if (
    !Array.isArray(amenities) ||
    amenities.length > 12 ||
    amenities.some((item) => !text(item, 2, 60))
  )
    throw new ApiError(400, 'Choose up to 12 valid amenities.');
  return {
    name: input.name.trim(),
    type: input.type,
    pier: input.pier,
    capacity: input.capacity,
    operatorName: ownerName || '',
    registrationNumber: '',
    registrationAuthority: '',
    description: '',
    boardingInstructions: '',
    accessibilityNotes: '',
    safetyNotes: '',
    propulsion: ['manual', 'motor', 'electric'].includes(input.propulsion)
      ? input.propulsion
      : 'manual',
    fare: 0,
    lifeJackets: 0,
    captainIncluded: false,
    amenities: [...new Set(amenities.map((value) => value.trim()))],
    timeZone: 'Asia/Kolkata',
    jurisdiction: 'IN-UP-Varanasi',
    tone: '#366b72',
  };
}
export const registrationKey = (details) =>
  details.jurisdiction + ':' + details.registrationNumber.toUpperCase().replace(/[^A-Z0-9]/g, '');
export function documentMetadata(input) {
  const category = boatDocumentTypes.find((item) => item.id === input?.category);
  if (!category || !text(input.number, 2, 100) || !text(input.issuer, 2, 160))
    throw new ApiError(400, 'Choose a document category and enter its number and issuer.');
  const validDate = (value) =>
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value + 'T00:00:00Z')) &&
    new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
  if (
    !validDate(input.issuedOn) ||
    input.issuedOn > indiaDate() ||
    (category.expiring && !validDate(input.expiresOn)) ||
    (input.expiresOn && (!validDate(input.expiresOn) || input.expiresOn < input.issuedOn))
  )
    throw new ApiError(400, 'Enter valid document issue and expiry dates.');
  return {
    category: category.id,
    number: input.number.trim(),
    issuer: input.issuer.trim(),
    issuedOn: input.issuedOn,
    expiresOn: input.expiresOn || null,
  };
}
export function documentBytes(input) {
  if (
    typeof input?.data !== 'string' ||
    input.data.length > 7 * 1024 * 1024 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(input.data)
  )
    throw new ApiError(400, 'Upload a PDF, PNG or JPEG up to 5 MB.');
  const bytes = Buffer.from(input.data, 'base64');
  if (!bytes.length || bytes.length > 5 * 1024 * 1024 || bytes.toString('base64') !== input.data)
    throw new ApiError(400, 'Invalid document file.');
  let mime;
  if (bytes.subarray(0, 5).toString() === '%PDF-') mime = 'application/pdf';
  else if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    mime = 'image/png';
  else if (
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255 &&
    bytes.at(-2) === 255 &&
    bytes.at(-1) === 217
  )
    mime = 'image/jpeg';
  if (!mime || mime !== input.mime)
    throw new ApiError(400, 'File contents must match a supported PDF, PNG or JPEG type.');
  return {
    bytes,
    mime,
  };
}
export function completeDocuments(boat, travelDate = indiaDate(), requireScan = false) {
  if (requireScan && boat.registrationStage === 'basic') return false;
  if (requireScan && boat.coverPhoto && boat.coverPhoto.scanStatus !== 'clean') return false;
  return boatDocumentTypes.every((type) => {
    const doc = boat.documents?.[type.id];
    return (
      doc &&
      !doc.metadataPending &&
      (!requireScan || doc.scanStatus === 'clean') &&
      (!type.expiring || Boolean(doc.expiresOn)) &&
      (!doc.expiresOn || doc.expiresOn >= travelDate)
    );
  });
}
export function publicBoat(boat) {
  const d = boat.details;
  return {
    id: boat._id,
    name: d.name,
    type: d.type,
    pier: d.pier,
    capacity: d.capacity,
    fare: d.fare,
    amenities: d.amenities,
    tone: d.tone,
    timeZone: d.timeZone,
    description: d.description,
    accessibilityNotes: d.accessibilityNotes || '',
    safetyNotes: d.safetyNotes || '',
    descriptionHi: d.descriptionHi || '',
    boardingInstructionsHi: d.boardingInstructionsHi || '',
    accessibilityNotesHi: d.accessibilityNotesHi || '',
    safetyNotesHi: d.safetyNotesHi || '',
    lifeJackets: d.lifeJackets,
    ...(boat.coverPhoto?.scanStatus === 'clean'
      ? {
          photoUrl: '/api/boats/' + boat._id + '/photo?revision=' + boat.revision,
          photoAlt: boat.coverPhoto.alt,
        }
      : {}),
    boardingInstructions: d.boardingInstructions,
    captainIncluded: true,
    seatPlan: seatLayout(d),
    revision: boat.revision,
    documentsReviewed: true,
  };
}
export function privateBoat(boat, actor, requiresCleanScan = false) {
  const review = boat.review
    ? {
        at: boat.review.at,
        notes: boat.review.notes,
        checks: boat.review.checks,
        suspensionReason: boat.review.suspensionReason,
        ...(actor?.role === 'admin'
          ? {
              by: boat.review.by,
            }
          : {}),
      }
    : null;
  return {
    requiresCleanScan,
    id: boat._id,
    ownerId: boat.ownerId,
    ...(actor?.role === 'admin'
      ? {
          createdBy: boat.createdBy,
        }
      : {}),
    status: boat.status,
    suspension: boat.suspension
      ? {
          id: boat.suspension.id,
          resolvedAt: boat.suspension.resolvedAt,
          reason: boat.suspension.reason,
          at: boat.suspension.at,
          assurance: boat.suspension.assurance
            ? {
                id: boat.suspension.assurance.id,
                suspensionId: boat.suspension.assurance.suspensionId,
                answers: boat.suspension.assurance.answers,
                details: boat.suspension.assurance.details,
                declaration: boat.suspension.assurance.declaration,
                submittedAt: boat.suspension.assurance.submittedAt,
                files: boat.suspension.assurance.files.map((file) => ({
                  id: file.id,
                  category: file.category,
                  mime: file.mime,
                  size: file.size,
                  scanStatus: file.scanStatus,
                  scannedAt: file.scannedAt,
                })),
                review: {
                  status: boat.suspension.assurance.review.status,
                  notes: boat.suspension.assurance.review.notes,
                  at: boat.suspension.assurance.review.at,
                },
              }
            : null,
        }
      : null,
    registrationStage: boat.registrationStage || 'complete',
    assistance: boat.assistance
      ? {
          status: boat.assistance.status,
          reason: boat.assistance.reason,
          notes: boat.assistance.notes,
          requestedAt: boat.assistance.requestedAt,
          missingDocuments: boat.assistance.missingDocuments,
        }
      : null,
    ...(actor?.role === 'admin' ? { assistedBy: boat.assistedBy || [] } : {}),
    revision: boat.revision,
    details: boat.details,
    hasPhoto: boat.coverPhoto?.scanStatus === 'clean',
    photoScanStatus: boat.coverPhoto?.scanStatus || (boat.coverPhoto ? 'quarantined' : null),
    photoAlt: boat.coverPhoto?.alt || '',
    documents: boat.documents || {},
    listingReview: boat.listingReview
      ? {
          status: boat.listingReview.status,
          at: boat.listingReview.at,
          notes: boat.listingReview.notes,
        }
      : null,
    pendingListing: boat.pendingListing
      ? {
          id: boat.pendingListing.id,
          details: boat.pendingListing.details,
          requestedAt: boat.pendingListing.requestedAt,
          hasPhoto: Boolean(boat.pendingListing.photo),
          photoScanStatus: boat.pendingListing.photo?.scanStatus || null,
          photoAlt: boat.pendingListing.photo?.alt || '',
        }
      : null,
    pendingDocuments: Object.fromEntries(
      Object.entries(boat.pendingDocuments || {}).map(([key, value]) => {
        const doc = {
          ...value,
        };
        if (actor?.role !== 'admin') delete doc.uploadedBy;
        return [key, doc];
      }),
    ),
    renewalReview: boat.renewalReview
      ? {
          status: boat.renewalReview.status,
          notes: boat.renewalReview.notes,
          at: boat.renewalReview.at,
        }
      : null,
    createdAt: boat.createdAt,
    submittedAt: boat.submittedAt,
    review,
  };
}
export function approvalChecks(input) {
  if (
    !input?.checks ||
    !fleetChecks.every(([key]) => input.checks[key] === true) ||
    !text(input.notes, 10, 2000)
  )
    throw new ApiError(400, 'Complete every review check and add a review note.');
  return Object.fromEntries(fleetChecks.map(([key]) => [key, true]));
}
