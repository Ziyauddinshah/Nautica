/** @file Boat registration fields, document requirements and review checklist. */
// Application review policy, not a substitute for the issuing authority's requirements.
export const boatDocumentTypes = [
  {
    id: 'registration',
    label: 'Boat registration certificate',
    expiring: true,
  },
  {
    id: 'ownership',
    label: 'Ownership or operator authorization',
    expiring: false,
  },
  {
    id: 'operating_permit',
    label: 'Passenger operation / local permission',
    expiring: true,
  },
  {
    id: 'survey',
    label: 'Survey / fitness certificate',
    expiring: true,
  },
  {
    id: 'insurance',
    label: 'Passenger and third-party insurance',
    expiring: true,
  },
  {
    id: 'safety',
    label: 'Safety equipment inspection',
    expiring: true,
  },
  {
    id: 'seat_plan',
    label: 'Numbered seat layout and capacity evidence',
    expiring: false,
  },
  {
    id: 'captain',
    label: 'Captain / boat operator qualification',
    expiring: true,
  },
];
export const fleetChecks = [
  ['independence', 'No ownership or conflict of interest in this review'],
  ['ownership', 'Ownership and authority to operate verified'],
  ['registration', 'Registration and issuer verified'],
  ['capacity', 'Passenger capacity and numbered seat plan verified'],
  ['safety', 'Safety equipment and inspection verified'],
  ['insurance', 'Insurance scope and validity verified'],
  ['permission', 'Operating area, local permissions and document applicability verified'],
  ['captain', 'Captain qualifications verified'],
];

// Display only: the server rechecks document validity and scan results on submission.
export function registrationDocumentIssues(boat, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  const today = parts.year + '-' + parts.month + '-' + parts.day;
  return boatDocumentTypes.flatMap((type) => {
    const doc = boat.documents?.[type.id];
    if (!doc) return [{ ...type, reason: 'missing' }];
    if (doc.metadataPending) return [{ ...type, reason: 'metadata' }];
    if ((type.expiring && !doc.expiresOn) || (doc.expiresOn && doc.expiresOn < today))
      return [{ ...type, reason: 'invalid' }];
    if (boat.requiresCleanScan && doc.scanStatus !== 'clean') return [{ ...type, reason: 'scan' }];
    return [];
  });
}

export const amenityOptions = [
  'Life jackets',
  'Sunshade',
  'Cushioned seats',
  'Drinking water',
  'Music system',
  'First aid kit',
  'USB charging',
  'Boarding assistance',
];
export const assistanceReasons = [
  'Help collecting documents',
  'Arrange an in-person inspection',
  'Document renewal pending',
  'Help completing boat details',
];
export const listingSuggestions = {
  description: [
    'A private boat trip from the selected boarding pier, subject to weather, safety and operating approval.',
  ],
  boardingInstructions: [
    'Meet at the selected boarding pier 15 minutes before departure. Contact the operator for the exact meeting point.',
  ],
  accessibilityNotes: [
    'Contact the operator before booking to confirm boarding access and assistance.',
  ],
  safetyNotes: [
    'Life jackets must be worn throughout the trip. Follow the captain’s safety instructions.',
  ],
};
