import SuspensionAssurance from './SuspensionAssurance.jsx';
import BoatApprovalRequirements, { approvalBlockers } from './BoatApprovalRequirements.jsx';
import AdminBoatLifecycle from './AdminBoatLifecycle.jsx';
import OwnerIdentityVerification from './OwnerIdentityVerification.jsx';
import BoatSubmissionChecklist, { submissionBlockers } from './BoatSubmissionChecklist.jsx';
import {
  ownerMaintenance,
  expiredDocumentCategories,
  maintenanceDay,
} from '../domain/owner-maintenance.js';
import OwnerListingEditor from './OwnerListingEditor.jsx';
import OwnerBookings from './OwnerBookings.jsx';
import AmenityPicker from './AmenityPicker.jsx';
import QuickBoatForm from './QuickBoatForm.jsx';
import RegistrationAssistance from './RegistrationAssistance.jsx';
import ScanStatus from './ScanStatus.jsx';
import BoatPublicationStatus from './BoatPublicationStatus.jsx';
import DisplayPreferences from './DisplayPreferences.jsx';
import { readUpload, uploadRequest } from '../lib/upload.js';
import { EmailVerificationNotice } from './EmailVerification.jsx';
/** @file React fleet portal view; authorization and authoritative state remain on the server. */
import ListingPhotoUpload from './ListingPhotoUpload.jsx';
import AdminSignIn from './AdminSignIn.jsx';
import AdminBoatDocuments from './AdminBoatDocuments.jsx';
import DocumentRenewals from './DocumentRenewals.jsx';
import DocumentReminders from './DocumentReminders.jsx';
import OwnerVerification from './OwnerVerification.jsx';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { AuthForm } from './AuthForm.jsx';
import { request } from '../lib/api.js';
import {
  boatDocumentTypes,
  fleetChecks,
  registrationDocumentIssues,
  listingSuggestions,
} from '../domain/fleet.js';
import { types, seatLayout } from '../domain/booking.js';
const blank = {
  name: '',
  operatorName: '',
  registrationNumber: '',
  registrationAuthority: '',
  description: '',
  boardingInstructions: '',
  type: 'Wooden boat',
  propulsion: 'manual',
  pier: 'Assi Ghat',
  capacity: 6,
  lifeJackets: 7,
  fare: 100000,
  captainIncluded: true,
  amenities: [],
};
export default function FleetPortal({ admin = false, user, onUser, ownerAccess }) {
  const workLock = useRef(false);
  const linkedBoat = useRef(admin ? new URLSearchParams(window.location.search).get('boat') : null);
  const errorRef = useRef(null);
  const [uploadKind, setUploadKind] = useState(null);
  const { t } = useI18n(),
    [ownerVerified, setOwnerVerified] = useState(false),
    [ownerEmail, setOwnerEmail] = useState(''),
    [ownerAuthority, setOwnerAuthority] = useState(false),
    [authenticated, setAuthenticated] = useState(false),
    [adminName, setAdminName] = useState(''),
    [login, setLogin] = useState({
      username: '',
      password: '',
    }),
    [boats, setBoats] = useState([]),
    [page, setPage] = useState({
      offset: 0,
      total: 0,
    }),
    [offset, setOffset] = useState(0),
    [boat, setBoat] = useState(null),
    [details, setDetails] = useState({
      ...blank,
    }),
    [creating, setCreating] = useState(false),
    [showDetailed, setShowDetailed] = useState(false),
    [assistanceFilter, setAssistanceFilter] = useState('all'),
    [fleetStatus, setFleetStatus] = useState('all'),
    [directoryRevision, setDirectoryRevision] = useState(0),
    [directoryLoading, setDirectoryLoading] = useState(false),
    [error, setError] = useState(''),
    [uploadNotice, setUploadNotice] = useState(''),
    [reviewNotice, setReviewNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [notes, setNotes] = useState(''),
    [checks, setChecks] = useState({}),
    [renewalDeclaration, setRenewalDeclaration] = useState(false),
    [declaration, setDeclaration] = useState(false),
    [upload, setUpload] = useState({
      category: 'registration',
      number: '',
      issuer: '',
      issuedOn: '',
      expiresOn: '',
    }),
    [file, setFile] = useState(null),
    [refresh, setRefresh] = useState(0);
  const documentIssues = boat
    ? registrationDocumentIssues({ ...boat, requiresCleanScan: false })
    : [];
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  const base = admin ? '/api/admin/fleet' : '/api/owner/boats',
    ready = admin ? authenticated : Boolean(user);
  useEffect(() => {
    if (!ready || !linkedBoat.current) return;
    const id = linkedBoat.current;
    const controller = new AbortController();
    request(base + '/' + encodeURIComponent(id), { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setBoat(result.boat || result);
          setDetails((result.boat || result).details);
          linkedBoat.current = null;
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [ready, base]);
  useEffect(() => {
    if (admin)
      request('/api/admin/session')
        .then((result) => {
          setAdminName(result.username);
          setAuthenticated(true);
        })
        .catch(() => setAuthenticated(false));
  }, [admin]);
  useEffect(() => {
    setBoat(null);
    setCreating(false);
  }, [ready, user?.id, refresh, base, offset, assistanceFilter, fleetStatus, admin]);
  useEffect(() => {
    setBoats([]);
    if (!ready) return;
    setDirectoryLoading(true);
    const controller = new AbortController();
    request(
      base +
        '?offset=' +
        offset +
        (admin ? '&status=' + fleetStatus : '') +
        (admin && assistanceFilter === 'requested' ? '&assistance=requested' : ''),
      {
        signal: controller.signal,
      },
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        setDirectoryLoading(false);
        setBoats(data.boats);
        setPage({
          offset: data.offset || 0,
          total: data.total || data.boats.length,
        });
      })
      .catch((e) => {
        if (!controller.signal.aborted && e.name !== 'AbortError') {
          setDirectoryLoading(false);
          setError(e.message);
          if (admin && e.status === 401) setAuthenticated(false);
        }
      });
    return () => controller.abort();
  }, [
    ready,
    user?.id,
    refresh,
    base,
    offset,
    assistanceFilter,
    fleetStatus,
    admin,
    directoryRevision,
  ]);
  async function run(work, rethrow = false) {
    if (workLock.current) {
      if (rethrow) throw new Error('Another action is in progress. Wait for it to finish.');
      return;
    }
    workLock.current = true;
    setBusy(true);
    setError('');
    setUploadNotice('');
    setReviewNotice('');
    try {
      await work();
    } catch (e) {
      if (!rethrow) setError(e.message);
      if (e.status === 401 && admin) setAuthenticated(false);
      if (e.status === 401 && !admin) onUser(null);
      if (rethrow) throw e;
    } finally {
      workLock.current = false;
      setBusy(false);
    }
  }
  async function select(item) {
    await run(async () => {
      const data = await request(base + '/' + item.id);
      setBoat(data.boat);
      setDetails(data.boat.details);
      setCreating(false);
      setShowDetailed(false);
      setNotes('');
      setChecks({});
      setDeclaration(false);
      setFile(null);
    });
  }
  async function mutate(action, body) {
    const path = base + '/' + boat.id + (action ? '/' + action : ''),
      payload = { ...body, revision: boat.revision };
    const result = [
      'documents',
      'photos',
      'scan',
      'listing',
      'listing-scan',
      'assurance',
      'assurance-scan',
    ].includes(action)
      ? await uploadRequest(path, payload)
      : await request(path, { method: 'POST', body: payload });
    setBoat((previous) => ({
      ...result.boat,
      ...(previous?.id === result.boat.id &&
      previous.ownerId === result.boat.ownerId &&
      previous.ownerVerification
        ? { ownerVerification: previous.ownerVerification }
        : {}),
    }));
    if (action === 'listing-review')
      setReviewNotice(
        body.action === 'approve' ? 'Listing changes approved' : 'Listing changes rejected',
      );
    if (action === 'review' && body.action === 'approve')
      setReviewNotice('Boat approved. Confirmation emails queued for the owner and admin.');
    if (action === 'review' && body.action !== 'approve')
      setReviewNotice(
        {
          suspend: 'Boat suspended. New bookings are blocked.',
          reject: 'Boat registration rejected.',
          delete: 'Boat archived. Booking and payment history is preserved.',
          withdraw: 'Boat returned to draft.',
        }[body.action] || 'Boat updated.',
      );
    setDirectoryRevision((value) => value + 1);
    setDetails(result.boat.details);
    setBoats((previous) =>
      previous.map((item) => (item.id === result.boat.id ? result.boat : item)),
    );
    if (!['scan', 'listing-scan', 'assurance-scan', 'assurance-review'].includes(action)) {
      setNotes('');
      setChecks({});
    }
    setDeclaration(false);
  }
  const field = (key, label, props = {}) => (
    <label key={key}>
      {t(label)}
      <input
        required
        value={details[key] || ''}
        onChange={(event) =>
          setDetails({
            ...details,
            [key]: props.type === 'number' ? Number(event.target.value) : event.target.value,
          })
        }
        {...props}
      />
    </label>
  );
  const canEdit =
    !admin ||
    boat?.createdBy === 'admin:' + adminName ||
    (boat?.assistance?.status === 'requested' &&
      ['draft', 'rejected', 'pending'].includes(boat.status));
  const deferDocumentDetails =
    !admin &&
    boat &&
    ['draft', 'rejected'].includes(boat.status) &&
    (boat.registrationStage === 'basic' || boat.assistance?.status === 'requested');
  const quickActive = !admin && !showDetailed && (creating || boat?.registrationStage === 'basic');
  const blockers = boat
    ? submissionBlockers({ boat, admin, ownerVerified, declaration, busy, documentIssues })
    : [];
  const maintenance = !admin && ownerMaintenance(boat);
  const maintenanceDate = maintenanceDay();
  const uploadCategories = maintenance
    ? expiredDocumentCategories(boat, maintenanceDate)
    : boatDocumentTypes;
  const editable =
    canEdit &&
    boat &&
    !maintenance &&
    ['draft', 'rejected', 'approved', 'suspended'].includes(boat.status);
  const canUploadDocuments = editable || (maintenance && uploadCategories.length > 0);
  useEffect(() => {
    if (maintenance && !uploadCategories.some((type) => type.id === upload.category)) {
      const category = uploadCategories[0]?.id || '';
      if (upload.category !== category) setUpload((previous) => ({ ...previous, category }));
    }
  }, [maintenance, boat?.id, boat?.revision, maintenanceDate, upload.category]);
  return (
    <>
      <header className="header">
        <a className="brand" href="/">
          ⚓ Nautica.
        </a>
        <DisplayPreferences />
        <nav>
          <a href={admin ? '/admin' : '/account'}>
            {t(admin ? 'Booking administration' : 'My account')}
          </a>
          {admin && <a href="/admin/activity">{t('Activity log')}</a>}
          {admin && <a href="/admin/health">{t('Service health')}</a>}
          {admin && <a href="/admin/payments">{t('Payment operations')}</a>}
          {admin && <a href="/admin/owners">{t('Boat owner operations')}</a>}
          <a href="/">{t('Explore boats')}</a>
        </nav>
      </header>
      <main className="fleet-portal">
        {!admin && <EmailVerificationNotice user={user} onUser={onUser} />}
        <h1>
          {t(
            admin
              ? 'Fleet operations'
              : ownerAccess?.status === 'approved'
                ? 'Owner dashboard'
                : 'My owner application',
          )}
        </h1>
        {!admin && ownerAccess?.status === 'applicant' && (
          <p className="demo-note">
            {t(
              'Owner application in progress. You can save drafts; admin approval is required before your boats can accept bookings.',
            )}
          </p>
        )}
        {!admin && ownerAccess?.identityRequired && <OwnerIdentityVerification user={user} />}
        {!admin && ownerAccess?.canViewBookings && <OwnerBookings />}
        <p>
          {t(
            'India / Varanasi. Only approved vessels with valid documents can accept new bookings.',
          )}
        </p>
        <p>
          {t(
            'This platform checklist requires authority verification. Uploading documents does not grant legal permission to operate.',
          )}
        </p>
        {reviewNotice && (
          <p className="approval-notice" role="status">
            {t(reviewNotice)}
          </p>
        )}
        {error && (
          <p role="alert" ref={errorRef} tabIndex={-1}>
            {t(error)}
          </p>
        )}
        {!ready ? (
          admin ? (
            <AdminSignIn
              onSuccess={(result) => {
                setAdminName(result.username);
                setAuthenticated(true);
              }}
            />
          ) : user === undefined ? (
            <p role="status">{t('Loading…')}</p>
          ) : (
            <AuthForm
              onSuccess={onUser}
              message={t('Sign in to register and manage your boats.')}
            />
          )
        ) : (
          <>
            {!admin && (
              <details className="aftercare-panel" id="owner-contact-status">
                <summary>{t('Contact verification — required before activation')}</summary>
                <OwnerVerification key={user.id} user={user} onStatus={setOwnerVerified} />
              </details>
            )}
            <button disabled={busy} onClick={() => setRefresh((v) => v + 1)}>
              {t('Refresh')}
            </button>{' '}
            <button
              disabled={busy}
              className="primary"
              onClick={() => {
                setCreating(true);
                setShowDetailed(false);
                setBoat(null);
                setDetails({
                  ...blank,
                  operatorName: user?.name || '',
                });
              }}
            >
              {t('Add boat')}
            </button>
            <div>
              <button
                disabled={busy || offset === 0}
                onClick={() => setOffset(Math.max(0, offset - 50))}
              >
                {t('Previous')}
              </button>{' '}
              {Math.min(page.total, offset + 1)}–{Math.min(page.total, offset + boats.length)} /{' '}
              {page.total}
              <button
                disabled={busy || offset + boats.length >= page.total}
                onClick={() => setOffset(offset + 50)}
              >
                {t('Next')}
              </button>
            </div>
            {admin && (
              <section aria-label={t('Fleet status filters')}>
                <h2>{t('Fleet directory')}</h2>
                <p>
                  {t(
                    'Manage registrations, document reviews and boat access from one place. Select a boat to review, suspend, reactivate or archive it.',
                  )}
                </p>
                <div
                  className="owner-status-filters"
                  role="group"
                  aria-label={t('Fleet status filters')}
                >
                  {[
                    ['all', 'All boats'],
                    ['draft', 'Draft registrations'],
                    ['pending', 'Pending fleet reviews'],
                    ['approved', 'Approved / active'],
                    ['suspended', 'Suspended / deactivated'],
                    ['rejected', 'Rejected'],
                    ['deleted', 'Deleted / archived'],
                  ].map(([value, label]) => (
                    <button
                      type="button"
                      key={value}
                      className={fleetStatus === value ? 'primary' : 'outline'}
                      aria-pressed={fleetStatus === value}
                      disabled={busy}
                      onClick={() => {
                        setFleetStatus(value);
                        setOffset(0);
                      }}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>
                <p>
                  {t('Matching boats')}: {page.total}
                </p>
              </section>
            )}
            {admin && (
              <label>
                {t('Registration queue')}
                <select
                  value={assistanceFilter}
                  disabled={busy}
                  onChange={(event) => {
                    setAssistanceFilter(event.target.value);
                    setOffset(0);
                  }}
                >
                  <option value="all">{t('All assistance statuses')}</option>
                  <option value="requested">{t('Needs assistance')}</option>
                </select>
              </label>
            )}
            <div className="fleet-workspace">
              <aside aria-label={t('Registered boats')}>
                {directoryLoading ? (
                  <p role="status">{t('Loading…')}</p>
                ) : boats.length === 0 ? (
                  <p>{t(admin ? 'No boats match these filters.' : 'No registered boats yet.')}</p>
                ) : (
                  boats.map((item) => (
                    <button key={item.id} disabled={busy} onClick={() => select(item)}>
                      <strong>{item.details.name}</strong>
                      <span>
                        {t(item.status)}
                        {item.assistance?.status === 'requested'
                          ? ' · ' + t('Assistance requested')
                          : ''}
                      </span>
                      <small>{item.details.registrationNumber}</small>
                    </button>
                  ))
                )}
              </aside>
              <section>
                {(creating || boat) && (
                  <>
                    <h2>{creating ? t('New boat') : boat.details.name}</h2>
                    {boat && (
                      <p>
                        {t('Status')}: <strong>{t(boat.status)}</strong> · {t('Revision')}:{' '}
                        {boat.revision}
                      </p>
                    )}
                    {boat && (
                      <SuspensionAssurance
                        key={boat.id}
                        boat={boat}
                        admin={admin}
                        busy={busy}
                        base={base}
                        onAction={(action, input) => run(() => mutate(action, input))}
                      />
                    )}
                    {admin && boat && (
                      <AdminBoatLifecycle
                        key={boat.id + ':' + boat.revision}
                        boat={boat}
                        busy={busy}
                        onAction={(input) => run(() => mutate('review', input))}
                      />
                    )}
                    {admin && boat && ['draft', 'rejected'].includes(boat.status) && (
                      <section
                        className="aftercare-panel"
                        aria-label={t('Registration review workflow')}
                      >
                        <h3>{t('Draft: submission is required before approval')}</h3>
                        <ol>
                          <li>{t('Complete and save the full boat registration details.')}</li>
                          <li>
                            {t('Upload required documents and complete their review details.')}
                          </li>
                          <li>
                            {t('Accept the authorization declaration and submit for admin review.')}
                          </li>
                          <li>
                            {t(
                              'A different administrator verifies and approves the pending submission.',
                            )}
                          </li>
                        </ol>
                        {canEdit && (
                          <>
                            <a className="outline" href="#registration-details">
                              {t('Go to registration details')}
                            </a>{' '}
                            <a className="outline" href="#submit-review">
                              {t('Go to submission checklist')}
                            </a>
                          </>
                        )}
                        <p>
                          {t(
                            'An assistance request does not submit the boat. Any admin who edits or submits it cannot approve it.',
                          )}
                        </p>
                      </section>
                    )}
                    {ownerMaintenance(boat) && (!admin || boat.pendingListing) && (
                      <OwnerListingEditor
                        key={boat.id + ':' + boat.revision}
                        boat={boat}
                        admin={admin}
                        busy={busy}
                        base={base}
                        onAction={(action, input) => run(() => mutate(action, input))}
                      />
                    )}
                    {boat?.hasPhoto && (
                      <figure>
                        <img
                          className="review-photo"
                          src={base + '/' + boat.id + '/photos?revision=' + boat.revision}
                          alt={boat.photoAlt || boat.details.name}
                        />
                        <figcaption>
                          {t(
                            'Review this photo for accuracy, privacy and publishing rights before approving the listing.',
                          )}
                        </figcaption>
                      </figure>
                    )}
                    {boat && (
                      <RegistrationAssistance
                        boat={boat}
                        admin={admin}
                        busy={busy}
                        onRequest={(input) => run(() => mutate('assistance', input))}
                      />
                    )}
                    {!admin && (creating || boat?.registrationStage === 'basic') && (
                      <button
                        type="button"
                        className="outline"
                        disabled={busy}
                        onClick={() => setShowDetailed((value) => !value)}
                      >
                        {t(
                          showDetailed
                            ? 'Return to quick registration'
                            : 'Complete detailed information myself',
                        )}
                      </button>
                    )}
                    {quickActive && (creating || editable) && (
                      <>
                        <QuickBoatForm
                          details={details}
                          onChange={setDetails}
                          busy={busy}
                          creating={creating}
                          onSave={() =>
                            run(async () => {
                              if (creating) {
                                const result = await request(base, {
                                  method: 'POST',
                                  body: { ...details, quick: true },
                                });
                                setBoat(result.boat);
                                setDirectoryRevision((value) => value + 1);
                                setDetails(result.boat.details);
                                setBoats((previous) => [result.boat, ...previous]);
                                setCreating(false);
                              } else await mutate('', { quick: true, details });
                            })
                          }
                        />
                        {boat && (
                          <ListingPhotoUpload
                            boat={boat}
                            disabled={busy}
                            onUpload={(input) => run(() => mutate('photos', input), true)}
                          />
                        )}
                      </>
                    )}
                    {(creating || editable) && !quickActive && (
                      <form
                        id="registration-details"
                        className="fleet-details"
                        onSubmit={(e) => {
                          e.preventDefault();
                          run(async () => {
                            if (creating) {
                              const result = await request(base, {
                                method: 'POST',
                                body: {
                                  ...details,
                                  amenities: details.amenities.filter((value) => value.trim()),
                                  ...(admin
                                    ? {
                                        ownerEmail,
                                      }
                                    : {}),
                                },
                              });
                              setBoat(result.boat);
                              setDirectoryRevision((value) => value + 1);
                              setBoats((previous) => [result.boat, ...previous]);
                              setCreating(false);
                            } else
                              await mutate('', {
                                details: {
                                  ...details,
                                  amenities: details.amenities.filter((value) => value.trim()),
                                },
                              });
                          });
                        }}
                      >
                        {admin && creating && (
                          <label>
                            {t('Verified owner account email')}
                            <input
                              required
                              type="email"
                              value={ownerEmail}
                              onChange={(e) => setOwnerEmail(e.target.value)}
                            />
                          </label>
                        )}
                        {field('name', 'Boat name', {
                          maxLength: 80,
                        })}
                        {field('operatorName', 'Owner / operator legal name', {
                          maxLength: 120,
                        })}
                        {field('registrationNumber', 'Registration number', {
                          maxLength: 60,
                          disabled: !creating && boat?.registrationStage !== 'basic',
                        })}
                        <datalist id="registration-authorities">
                          {[
                            ...new Set(
                              boats
                                .map((item) => item.details.registrationAuthority)
                                .filter(Boolean),
                            ),
                          ].map((authority) => (
                            <option key={authority} value={authority} />
                          ))}
                        </datalist>
                        {field('registrationAuthority', 'Registration authority', {
                          list: 'registration-authorities',
                          maxLength: 160,
                        })}
                        <label>
                          {t('Boat type')}
                          <select
                            value={details.type}
                            onChange={(e) =>
                              setDetails({
                                ...details,
                                type: e.target.value,
                              })
                            }
                          >
                            {types.slice(1).map((value) => (
                              <option key={value} value={value}>
                                {t(value)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {t('Propulsion')}
                          <select
                            value={details.propulsion}
                            onChange={(e) =>
                              setDetails({
                                ...details,
                                propulsion: e.target.value,
                              })
                            }
                          >
                            {['manual', 'motor', 'electric'].map((value) => (
                              <option key={value} value={value}>
                                {t(value)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {t('Boarding pier')}
                          <select
                            value={details.pier}
                            onChange={(e) =>
                              setDetails({
                                ...details,
                                pier: e.target.value,
                              })
                            }
                          >
                            {['Assi Ghat', 'Dashashwamedh Ghat'].map((value) => (
                              <option key={value} value={value}>
                                {t(value)}
                              </option>
                            ))}
                          </select>
                        </label>
                        {field('capacity', 'Certified passenger capacity', {
                          type: 'number',
                          min: 1,
                          max: 60,
                        })}
                        {field('lifeJackets', 'Life jackets including captain', {
                          type: 'number',
                          min: 2,
                          max: 200,
                        })}
                        <label>
                          {t('Fare per group trip (INR)')}
                          <input
                            required
                            type="number"
                            min="1"
                            max="1000000"
                            step="0.01"
                            value={details.fare / 100}
                            onChange={(e) =>
                              setDetails({
                                ...details,
                                fare: Math.round(Number(e.target.value) * 100),
                              })
                            }
                          />
                        </label>
                        {[
                          'description',
                          'boardingInstructions',
                          'accessibilityNotes',
                          'safetyNotes',
                        ].map((key) => (
                          <div key={key} className="suggested-field">
                            <label htmlFor={'listing-' + key}>
                              {t(
                                {
                                  description: 'Public description',
                                  boardingInstructions: 'Boarding instructions',
                                  accessibilityNotes: 'Accessibility and boarding assistance',
                                  safetyNotes: 'Safety information',
                                }[key],
                              )}
                            </label>
                            <select
                              aria-label={t('Suggestions for {{field}}', {
                                field: t(
                                  {
                                    description: 'Public description',
                                    boardingInstructions: 'Boarding instructions',
                                    accessibilityNotes: 'Accessibility and boarding assistance',
                                    safetyNotes: 'Safety information',
                                  }[key],
                                ),
                              })}
                              defaultValue=""
                              onChange={(event) => {
                                if (event.target.value)
                                  setDetails({ ...details, [key]: event.target.value });
                                event.target.value = '';
                              }}
                            >
                              <option value="">{t('Choose a suggestion or write your own')}</option>
                              {listingSuggestions[key].map((value) => (
                                <option key={value} value={value}>
                                  {t(value)}
                                </option>
                              ))}
                            </select>
                            <textarea
                              required={['description', 'boardingInstructions'].includes(key)}
                              minLength={key === 'description' ? 20 : 10}
                              maxLength={key === 'description' ? 1500 : 600}
                              value={details[key] || ''}
                              onChange={(e) =>
                                setDetails({
                                  ...details,
                                  amenities: details.amenities.filter((value) => value.trim()),
                                  [key]: e.target.value,
                                })
                              }
                            />
                          </div>
                        ))}

                        <p>
                          {t(
                            'A qualified captain is required. The numbered seat plan must match the actual boat and certified passenger capacity.',
                          )}
                        </p>
                        <details>
                          <summary>{t('Hindi listing details (optional)')}</summary>
                          {[
                            'description',
                            'boardingInstructions',
                            'accessibilityNotes',
                            'safetyNotes',
                          ].map((key) => (
                            <label key={key}>
                              {t(
                                {
                                  description: 'Hindi description',
                                  boardingInstructions: 'Hindi boarding instructions',
                                  accessibilityNotes: 'Hindi accessibility information',
                                  safetyNotes: 'Hindi safety information',
                                }[key],
                              )}
                              <textarea
                                lang="hi"
                                value={details[key + 'Hi'] || ''}
                                minLength={5}
                                maxLength={600}
                                onChange={(e) =>
                                  setDetails({ ...details, [key + 'Hi']: e.target.value })
                                }
                              />
                            </label>
                          ))}
                        </details>
                        <AmenityPicker
                          value={details.amenities}
                          onChange={(amenities) => setDetails({ ...details, amenities })}
                          disabled={busy}
                        />
                        <label className="fleet-check">
                          <input
                            type="checkbox"
                            checked={details.captainIncluded === true}
                            onChange={(event) =>
                              setDetails({ ...details, captainIncluded: event.target.checked })
                            }
                          />
                          {t('A qualified captain is included for every trip.')}
                        </label>
                        {!creating && boat && (
                          <ListingPhotoUpload
                            boat={boat}
                            disabled={busy}
                            onUpload={(input) =>
                              run(async () => {
                                setUploadKind('photos');
                                try {
                                  await mutate('photos', input);
                                } finally {
                                  setUploadKind(null);
                                }
                              }, true)
                            }
                          />
                        )}
                        <button
                          className="primary"
                          disabled={
                            busy ||
                            (!admin && !ownerVerified && boat?.registrationStage !== 'basic')
                          }
                        >
                          {t(
                            creating
                              ? 'Create draft'
                              : admin && boat?.registrationStage === 'basic'
                                ? 'Save complete registration details'
                                : 'Save details as draft',
                          )}
                        </button>
                      </form>
                    )}
                    {boat && !editable && (
                      <dl>
                        {Object.entries(boat.details)
                          .filter(([key]) => !['tone', 'amenities'].includes(key))
                          .map(([key, value]) => (
                            <div key={key}>
                              <dt>
                                {t(
                                  {
                                    name: 'Boat name',
                                    operatorName: 'Owner / operator legal name',
                                    registrationNumber: 'Registration number',
                                    registrationAuthority: 'Registration authority',
                                    description: 'Public description',
                                    boardingInstructions: 'Boarding instructions',
                                    type: 'Boat type',
                                    propulsion: 'Propulsion',
                                    pier: 'Boarding pier',
                                    capacity: 'Certified passenger capacity',
                                    lifeJackets: 'Life jackets including captain',
                                    fare: 'Fare (paise)',
                                    timeZone: 'Local time zone',
                                    jurisdiction: 'Jurisdiction',
                                    captainIncluded: 'Captain included',
                                  }[key] || key,
                                )}
                              </dt>
                              <dd>
                                {typeof value === 'boolean'
                                  ? t(value ? 'Yes' : 'No')
                                  : t(String(value))}
                              </dd>
                            </div>
                          ))}
                      </dl>
                    )}
                    {boat && (
                      <>
                        {admin && !boat.ownerId && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              run(() =>
                                mutate('owner', {
                                  ownerEmail,
                                  notes,
                                  declaration: ownerAuthority,
                                }),
                              );
                            }}
                          >
                            <h3>{t('Link verified owner')}</h3>
                            <p>
                              {t(
                                'Linking an owner pauses new bookings and requires a fresh admin review. Existing tickets remain unchanged.',
                              )}
                            </p>
                            <label>
                              {t('Verified owner account email')}
                              <input
                                required
                                type="email"
                                value={ownerEmail}
                                onChange={(e) => setOwnerEmail(e.target.value)}
                              />
                            </label>
                            <label>
                              {t('Review notes')}
                              <textarea
                                required
                                minLength={10}
                                maxLength={2000}
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                              />
                            </label>
                            <label className="fleet-check">
                              <input
                                type="checkbox"
                                required
                                checked={ownerAuthority}
                                onChange={(e) => setOwnerAuthority(e.target.checked)}
                              />
                              {t('I verified this account is authorized to operate the boat.')}
                            </label>
                            <button disabled={busy || !ownerAuthority}>
                              {t('Link verified owner')}
                            </button>
                          </form>
                        )}
                        <h3>{t('Numbered passenger seats')}</h3>
                        <div className="fleet-seat-preview">
                          {seatLayout(boat.details).map((seat) => (
                            <span key={seat.id}>{seat.id}</span>
                          ))}
                        </div>
                        <details
                          className="activation-checks"
                          id={'boat-documents-' + boat.id}
                          open={admin || boat.registrationStage !== 'basic'}
                        >
                          <summary>{t('Activation checklist and available documents')}</summary>
                          <BoatPublicationStatus
                            boat={boat}
                            contactVerified={
                              admin ? boat.ownerVerification?.registrationEligible : ownerVerified
                            }
                          />
                          <section className="aftercare-panel">
                            <h3>{t('File safety checks')}</h3>
                            <p>
                              {t(
                                'Uploads stay in private quarantine. An admin must run a safety scan before files can be opened or the boat approved.',
                              )}
                            </p>
                            {boat.photoScanStatus && (
                              <p>
                                {t('Boat photo')}: <ScanStatus status={boat.photoScanStatus} />{' '}
                                {admin && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => run(() => mutate('scan', { target: 'photo' }))}
                                  >
                                    {t('Scan boat photo')}
                                  </button>
                                )}
                              </p>
                            )}
                            {admin &&
                              [
                                ...Object.values(boat.documents || {}),
                                ...Object.values(boat.pendingDocuments || {}),
                              ].map((doc) => (
                                <p key={doc.id}>
                                  {t(
                                    boatDocumentTypes.find((type) => type.id === doc.category)
                                      ?.label || doc.category,
                                  )}
                                  : <ScanStatus status={doc.scanStatus} />{' '}
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      run(() =>
                                        mutate('scan', { target: 'document', documentId: doc.id }),
                                      )
                                    }
                                  >
                                    {t('Run safety scan')}
                                  </button>
                                </p>
                              ))}
                            {admin && (
                              <>
                                <button
                                  type="button"
                                  className="primary"
                                  disabled={
                                    busy ||
                                    ![
                                      ...Object.values(boat.documents || {}),
                                      ...Object.values(boat.pendingDocuments || {}),
                                    ].some((doc) => doc.scanStatus === 'clean')
                                  }
                                  onClick={() => {
                                    const panel = document.getElementById(
                                      'admin-documents-' + boat.id,
                                    );
                                    panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                    panel?.focus({ preventScroll: true });
                                  }}
                                >
                                  {t('Review documents manually')}
                                </button>
                                <p>
                                  {t(
                                    'Clean files are ready for manual review. Confirm the document details and complete the authority checklist before approval.',
                                  )}
                                </p>
                              </>
                            )}
                            {busy && <p role="status">{t('Processing file or boat changes…')}</p>}
                          </section>
                          {admin && (
                            <AdminBoatDocuments
                              boat={boat}
                              canComplete={canEdit && ['draft', 'rejected'].includes(boat.status)}
                              busy={busy}
                              onComplete={(input) => run(() => mutate('document-metadata', input))}
                            />
                          )}
                          <DocumentRenewals
                            key={boat.id + boat.revision}
                            boat={boat}
                            admin={admin}
                            onChanged={() => select(boat)}
                          />
                          <DocumentReminders
                            key={boat.id}
                            boatId={boat.id}
                            revision={boat.revision}
                            admin={admin}
                          />
                          <h3>{t('Private documents')}</h3>
                          {['draft', 'rejected'].includes(boat.status) && (
                            <p>
                              {t(
                                'Upload only files you have. Missing documents do not prevent saving a draft or requesting assistance.',
                              )}
                            </p>
                          )}
                          {uploadNotice && <p role="status">{t(uploadNotice)}</p>}
                          {uploadKind && (
                            <p role="status">
                              {t(
                                uploadKind === 'documents'
                                  ? 'Reading, checking and saving your document…'
                                  : 'Checking and saving your photo…',
                              )}
                            </p>
                          )}
                          <button
                            type="button"
                            className="outline"
                            disabled={busy}
                            onClick={() => select(boat)}
                          >
                            {t('Reload boat details')}
                          </button>
                          <p>
                            {t(
                              'PDF, PNG or JPEG only; maximum 5 MB per file. Provide issuer details and real validity dates. Documents remain private.',
                            )}
                          </p>
                          <ul>
                            {boatDocumentTypes.map((type) => {
                              const document = boat.documents[type.id];
                              return (
                                <li key={type.id}>
                                  {t(type.label)}:{' '}
                                  {document ? (
                                    <>
                                      {document.scanStatus === 'clean' ? (
                                        <a href={`${base}/${boat.id}/documents/${document.id}`}>
                                          {t('Download')}
                                        </a>
                                      ) : (
                                        t(document.scanStatus || 'quarantined')
                                      )}{' '}
                                      ·{' '}
                                      {document.metadataPending
                                        ? t('Details pending admin review')
                                        : document.number}{' '}
                                      · {document.expiresOn || t('No expiry recorded')}
                                    </>
                                  ) : (
                                    t('Missing')
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                          {maintenance && !uploadCategories.length && (
                            <p>
                              {t(
                                'No expired documents need replacement. Contact an admin for other document changes.',
                              )}
                            </p>
                          )}
                          {canUploadDocuments && (
                            <form
                              aria-busy={uploadKind === 'documents'}
                              className="fleet-details"
                              onSubmit={(e) => {
                                e.preventDefault();
                                run(async () => {
                                  if (!file || file.size > 5 * 1024 * 1024)
                                    throw new Error('Choose a supported file up to 5 MB.');
                                  setUploadKind('documents');
                                  try {
                                    await mutate('documents', {
                                      ...upload,
                                      declaration: renewalDeclaration,
                                      metadataPending: deferDocumentDetails,
                                      mime: file.type,
                                      data: await readUpload(file),
                                    });
                                    setFile(null);
                                    setRenewalDeclaration(false);
                                    setUploadNotice(
                                      'Document saved. Complete the remaining checklist before submitting.',
                                    );
                                  } finally {
                                    setUploadKind(null);
                                  }
                                });
                              }}
                            >
                              <label>
                                {t('Document category')}
                                <select
                                  value={upload.category}
                                  onChange={(e) =>
                                    setUpload({
                                      ...upload,
                                      category: e.target.value,
                                    })
                                  }
                                >
                                  {uploadCategories.map((type) => (
                                    <option key={type.id} value={type.id}>
                                      {t(type.label)}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <datalist id={'issuer-options-' + boat.id}>
                                {[
                                  ...new Set(
                                    [
                                      boat.details.registrationAuthority,
                                      ...Object.values(boat.documents || {}).map(
                                        (doc) => doc.issuer,
                                      ),
                                    ].filter(Boolean),
                                  ),
                                ].map((issuer) => (
                                  <option key={issuer} value={issuer} />
                                ))}
                              </datalist>
                              {deferDocumentDetails && (
                                <p>
                                  {t(
                                    'Upload the file now. An admin will enter certificate details after scanning and manual review.',
                                  )}
                                </p>
                              )}
                              {!deferDocumentDetails &&
                                ['number', 'issuer', 'issuedOn', 'expiresOn'].map((key) => (
                                  <label key={key}>
                                    {t(
                                      {
                                        number: 'Document number',
                                        issuer: 'Issuing authority',
                                        issuedOn: 'Issue date',
                                        expiresOn: 'Expiry date',
                                      }[key],
                                    )}
                                    <input
                                      required={
                                        key !== 'expiresOn' ||
                                        boatDocumentTypes.find(
                                          (type) => type.id === upload.category,
                                        ).expiring
                                      }
                                      list={
                                        key === 'issuer' ? 'issuer-options-' + boat.id : undefined
                                      }
                                      type={key.endsWith('On') ? 'date' : 'text'}
                                      value={upload[key]}
                                      onChange={(e) =>
                                        setUpload({
                                          ...upload,
                                          [key]: e.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                ))}
                              <label>
                                {t('Document file')}
                                <input
                                  key={boat.revision}
                                  required
                                  type="file"
                                  accept="application/pdf,image/png,image/jpeg"
                                  onChange={(e) => setFile(e.target.files[0])}
                                />
                              </label>
                              {ownerMaintenance(boat) && (
                                <label className="fleet-check">
                                  <input
                                    type="checkbox"
                                    checked={renewalDeclaration}
                                    onChange={(event) =>
                                      setRenewalDeclaration(event.target.checked)
                                    }
                                  />
                                  {t(
                                    'I confirm this renewal is authentic and applies to the same boat.',
                                  )}
                                </label>
                              )}
                              <button
                                disabled={
                                  busy || !file || (ownerMaintenance(boat) && !renewalDeclaration)
                                }
                              >
                                {t(
                                  uploadKind === 'documents'
                                    ? 'Uploading document…'
                                    : 'Upload document',
                                )}
                              </button>
                              {!file && <p>{t('Choose a document file to enable upload.')}</p>}
                            </form>
                          )}
                        </details>
                        {canEdit && ['draft', 'rejected'].includes(boat.status) && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              run(() =>
                                mutate('submit', {
                                  declaration,
                                }),
                              );
                            }}
                          >
                            <section id="submit-review" aria-label={t('Submission checklist')}>
                              <h4>{t('Before submitting for review')}</h4>
                              <p>
                                {t(
                                  'The boat photo is optional. All required documents must be saved and valid.',
                                )}
                              </p>
                              <BoatSubmissionChecklist blockers={blockers} />
                              <button
                                className="outline"
                                type="button"
                                disabled={busy}
                                onClick={() => select(boat)}
                              >
                                {t('Reload saved details and checks')}
                              </button>
                              <p className="subtitle">
                                {t(
                                  'Reloading replaces unsaved field edits. Accept the declaration again after your last saved change.',
                                )}
                              </p>
                              {!documentIssues.length && (
                                <p>{t('Required documents are ready.')}</p>
                              )}
                            </section>
                            <label className="fleet-check">
                              <input
                                id="boat-authority-declaration"
                                type="checkbox"
                                required
                                checked={declaration}
                                onChange={(e) => setDeclaration(e.target.checked)}
                              />
                              {t(
                                admin
                                  ? 'I verified the owner authorization and the authenticity of these boat details and documents, and submit them for independent admin review.'
                                  : 'I am authorized to operate this boat. Details and documents are authentic, current and match the actual boat.',
                              )}
                            </label>
                            <button
                              className="primary"
                              aria-describedby="submission-blockers"
                              title={
                                blockers.length
                                  ? t(
                                      'Resolve every item in the submission checklist to enable this button.',
                                    )
                                  : undefined
                              }
                              disabled={blockers.length > 0}
                            >
                              {t('Submit for admin review')}
                            </button>
                          </form>
                        )}
                        {boat.status === 'pending' && (
                          <button disabled={busy} onClick={() => run(() => mutate('withdraw', {}))}>
                            {t('Withdraw submission')}
                          </button>
                        )}
                        {admin &&
                          ['pending', 'suspended'].includes(boat.status) &&
                          (boat.createdBy === 'admin:' + adminName ||
                            boat.assistedBy?.includes(adminName)) && (
                            <p>{t('A different administrator must review this submission.')}</p>
                          )}
                        {admin &&
                          ['pending', 'approved', 'suspended'].includes(boat.status) &&
                          (boat.status === 'approved' ||
                            (boat.createdBy !== 'admin:' + adminName &&
                              !boat.assistedBy?.includes(adminName))) && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                run(() =>
                                  mutate('review', {
                                    action: boat.status === 'approved' ? 'suspend' : 'approve',
                                    notes,
                                    checks,
                                  }),
                                );
                              }}
                            >
                              <h3>{t('Authority verification')}</h3>
                              <p>
                                {t(
                                  'Complete every review check and enter review notes before approving. Approval emails will be queued for the owner and admin.',
                                )}
                              </p>
                              {['pending', 'suspended'].includes(boat.status) && (
                                <p>
                                  {t(
                                    'Each approval or reactivation requires a fresh review. Complete every check and enter review notes. Scanning an unchanged file keeps your review progress.',
                                  )}
                                </p>
                              )}
                              {['pending', 'suspended'].includes(boat.status) &&
                                fleetChecks.map(([key, label]) => (
                                  <label className="fleet-check" key={key}>
                                    <input
                                      type="checkbox"
                                      checked={Boolean(checks[key])}
                                      onChange={(e) =>
                                        setChecks({
                                          ...checks,
                                          [key]: e.target.checked,
                                        })
                                      }
                                    />
                                    {t(label)}
                                  </label>
                                ))}
                              <label>
                                {t('Review notes / verified authority references')}
                                <textarea
                                  required
                                  minLength={10}
                                  maxLength={2000}
                                  value={notes}
                                  onChange={(e) => setNotes(e.target.value)}
                                />
                              </label>
                              {['pending', 'suspended'].includes(boat.status) && (
                                <BoatApprovalRequirements
                                  blockers={approvalBlockers(boat, checks, notes, busy)}
                                />
                              )}
                              <button
                                disabled={
                                  busy ||
                                  (['pending', 'suspended'].includes(boat.status) &&
                                    approvalBlockers(boat, checks, notes).length > 0)
                                }
                                aria-describedby={
                                  ['pending', 'suspended'].includes(boat.status)
                                    ? 'approval-requirements'
                                    : undefined
                                }
                                className="primary"
                              >
                                {t(
                                  boat.status === 'approved'
                                    ? 'Suspend new bookings'
                                    : boat.status === 'suspended'
                                      ? 'Approve and reactivate boat'
                                      : 'Approve vessel',
                                )}
                              </button>
                              {boat.status === 'pending' && (
                                <button
                                  type="button"
                                  disabled={busy || notes.trim().length < 10}
                                  onClick={() =>
                                    run(() =>
                                      mutate('review', {
                                        action: 'reject',
                                        notes,
                                      }),
                                    )
                                  }
                                >
                                  {t('Reject with reason')}
                                </button>
                              )}
                            </form>
                          )}
                        {admin && boat.ownerVerification && (
                          <p id="owner-contact-status">
                            {t('Owner contact verification')}:{' '}
                            {t(
                              boat.ownerVerification.registrationEligible
                                ? 'Verified'
                                : 'Not verified',
                            )}
                          </p>
                        )}
                        {boat.review && (
                          <p>
                            {t('Review notes')}: {boat.review.notes} {boat.review.suspensionReason}
                          </p>
                        )}
                        {boat.audit && (
                          <>
                            <h3>{t('Audit history')}</h3>
                            <ul>
                              {boat.audit.map((event, index) => (
                                <li key={index}>
                                  {event.at} · {t(event.action)} · {event.revision}{' '}
                                  {admin && event.actor && <> · {event.actor}</>}
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </>
                    )}
                  </>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </>
  );
}
