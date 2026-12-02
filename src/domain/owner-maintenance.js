/** @file Maintenance of reviewed boats is limited to photos and already-expired certificates. */
import { boatDocumentTypes } from './fleet.js';
export const ownerMaintenance = (boat) => ['approved', 'suspended'].includes(boat?.status);
export const maintenanceDay = (now = Date.now()) =>
  new Date(now + 19800000).toISOString().slice(0, 10);
export const expiredDocumentCategories = (boat, day = maintenanceDay()) =>
  boatDocumentTypes.filter(
    (type) =>
      typeof boat.documents?.[type.id]?.expiresOn === 'string' &&
      boat.documents[type.id].expiresOn < day,
  );
