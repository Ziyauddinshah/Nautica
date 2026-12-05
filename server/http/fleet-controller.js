/** @file Authenticated HTTP endpoints and request validation for boat ownership, private document and approval workflows. */
import { ApiError } from '../errors.js';
export async function fleetRequest({
  req,
  res,
  url,
  services,
  actor,
  body,
  send,
  throttle,
  language,
}) {
  if (!services.fleet) throw new ApiError(503, 'Boat registration requires the online database.');
  const base = actor.role === 'admin' ? '/api/admin/fleet' : '/api/owner/boats';
  const path = url.pathname.slice(base.length);
  if (!path && req.method === 'GET') {
    send(200, await services.fleet.list(actor, Object.fromEntries(url.searchParams)));
    return true;
  }
  if (!path && req.method === 'POST') {
    await throttle(req, 'fleet-create', actor.id);
    send(201, {
      boat: await services.fleet.create(actor, {
        ...(await body()),
        language,
      }),
    });
    return true;
  }
  const reminder = path.match(/^\/(BT-[A-F0-9]{16})\/reminders(?:\/(retry))?$/);
  if (reminder) {
    if (req.method === 'GET' && !reminder[2]) {
      send(200, await services.reminders.status(reminder[1], actor));
      return true;
    }
    if (req.method === 'POST' && reminder[2]) {
      await throttle(req, 'reminder-retry', actor.id);
      send(200, await services.reminders.retry(reminder[1], actor));
      return true;
    }
  }
  const match = path.match(
    /^\/(BT-[A-F0-9]{16})(?:\/(documents|submit|withdraw|review|owner|renewals|photos|scan|assistance|document-metadata|listing|listing-scan|listing-review|assurance|assurance-scan|assurance-review|assurance-file)(?:\/([a-f0-9-]{36}))?)?$/,
  );
  if (!match) return false;
  const [, id, action, documentId] = match;
  if (req.method === 'GET' && action === 'photos' && !documentId) {
    const bytes = await services.fleet.privatePhoto(
      id,
      actor,
      url.searchParams.get('pending') === '1',
    );
    res.writeHead(200, {
      'Content-Type': 'image/jpeg',
      'Content-Length': bytes.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(bytes);
    return true;
  }
  if (req.method === 'GET' && ['documents', 'assurance-file'].includes(action) && documentId) {
    const doc =
      action === 'assurance-file'
        ? await services.fleet.assurance.download(id, documentId, actor)
        : await services.fleet.download(id, documentId, actor);
    res.writeHead(200, {
      'Content-Type': doc.mime,
      'Content-Disposition': `attachment; filename="${doc.category}.${doc.mime === 'application/pdf' ? 'pdf' : doc.mime === 'image/png' ? 'png' : 'jpg'}"`,
      'Content-Length': doc.bytes.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "sandbox; default-src 'none'",
      'X-Frame-Options': 'DENY',
    });
    res.end(doc.bytes);
    return true;
  }
  if (req.method === 'GET' && !action) {
    send(200, {
      boat: await services.fleet.detail(id, actor),
    });
    return true;
  }
  if (req.method !== 'POST' || documentId) return false;
  await throttle(req, 'fleet-write', actor.id);
  const input = await body(
    ['documents', 'photos', 'listing', 'assurance'].includes(action) ? 8 * 1024 * 1024 : 16384,
  );
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new ApiError(400, 'Invalid boat request.');
  if (['assurance', 'assurance-scan', 'assurance-review'].includes(action)) {
    const method = { assurance: 'submit', 'assurance-scan': 'scan', 'assurance-review': 'review' }[
      action
    ];
    send(200, { boat: await services.fleet.assurance[method](id, actor, input) });
    return true;
  }
  const method =
    {
      listing: 'stageListing',
      'listing-scan': 'scanListing',
      'listing-review': 'reviewListing',
      'document-metadata': 'completeDocumentMetadata',
      assistance: 'requestAssistance',
      scan: 'scanFile',
      renewals: 'reviewRenewals',
      owner: 'assignOwner',
      documents: 'upload',
      photos: 'uploadPhoto',
      submit: 'submit',
      withdraw: 'withdraw',
      review: 'review',
    }[action] || (!action ? 'update' : null);
  if (!method) return false;
  send(200, {
    boat: await services.fleet[method](id, actor, input),
  });
  return true;
}
