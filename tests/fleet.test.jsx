/** @file Regression tests for fleet behavior using isolated fixtures. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import FleetPortal from '../src/components/FleetPortal.jsx';
import App from '../src/App.jsx';
import { boats } from '../src/domain/booking.js';
import { fleetChecks, boatDocumentTypes } from '../src/domain/fleet.js';
import { I18nProvider } from '../src/i18n/I18nProvider.jsx';
const user = {
  id: 'owner',
  name: 'Owner',
  email: 'owner@example.test',
};
const json = (data, status = 200) =>
  new Response(
    JSON.stringify(
      data.boats
        ? {
            ...data,
            emailVerified: true,
            registrationEligible: true,
            identityRequired: false,
            mobileVerified: true,
            identityVerified: true,
            mobileEnabled: true,
            identityEnabled: true,
          }
        : data,
    ),
    {
      status,
    },
  );
const details = {
  ...boats[0],
  operatorName: 'Owner',
  registrationNumber: 'UP-123',
  registrationAuthority: 'Authority',
  propulsion: 'manual',
  lifeJackets: 7,
  description: 'Real boat registered for passenger journeys.',
  boardingInstructions: 'Meet at the Assi Ghat boarding point.',
  captainIncluded: true,
};
const draft = {
  id: 'BT-0123456789ABCDEF',
  ownerId: 'owner',
  status: 'draft',
  revision: 1,
  details,
  documents: {},
};
test('public catalogue fails closed and never displays sample boats after an API error', async () => {
  vi.mocked(fetch).mockImplementation(async (path) =>
    path === '/api/boats'
      ? json(
          {
            error: 'Unavailable',
          },
          503,
        )
      : path === '/api/user/session'
        ? json(
            {
              error: 'Sign in',
            },
            401,
          )
        : json({
            bookings: [],
          }),
  );
  render(<App />);
  await screen.findByText('Unable to load boats.');
  expect(
    screen.queryByRole('button', {
      name: 'Choose seats on Ganges Dawn',
    }),
  ).toBeNull();
  expect(screen.queryAllByRole('article')).toHaveLength(0);
});
test('owner sees their boat, private document checklist and generated seating but cannot approve it', async () => {
  vi.mocked(fetch).mockImplementation(async (path) =>
    path.includes('BT-')
      ? json({
          boat: draft,
        })
      : json({
          boats: [draft],
          total: 1,
        }),
  );
  render(<FleetPortal user={user} onUser={() => {}} />);
  fireEvent.click(
    await screen.findByRole('button', {
      name: /Ganges Dawn.*draft/,
    }),
  );
  await screen.findByText('Private documents');
  for (const type of boatDocumentTypes)
    expect(
      screen.getAllByText(new RegExp(type.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).length,
    ).toBeGreaterThan(0);
  expect(screen.getByText('06')).toBeTruthy();
  expect(
    screen.queryByRole('button', {
      name: 'Approve vessel',
    }),
  ).toBeNull();
  expect(
    screen.getByRole('button', {
      name: 'Submit for admin review',
    }).disabled,
  ).toBe(true);
  fireEvent.click(
    screen.getByLabelText(
      'I am authorized to operate this boat. Details and documents are authentic, current and match the actual boat.',
    ),
  );
  expect(
    screen.getByRole('button', {
      name: 'Submit for admin review',
    }).disabled,
  ).toBe(true);
  expect(screen.getByText('Submission is blocked by:')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Missing: Boat registration certificate' })).toBeTruthy();
});
test('admin review sends explicit independent checks and current revision', async () => {
  const pending = {
    ...draft,
    status: 'pending',
    documents: Object.fromEntries(
      boatDocumentTypes.map((type) => [
        type.id,
        { id: type.id, category: type.id, scanStatus: 'clean', expiresOn: '2099-12-31' },
      ]),
    ),
    createdBy: 'owner:owner',
    revision: 9,
  };
  let review;
  vi.mocked(fetch).mockImplementation(async (path, options = {}) => {
    if (path === '/api/admin/session')
      return json({
        username: 'reviewer',
      });
    if (path.endsWith('/review')) {
      review = JSON.parse(options.body);
      return json({
        boat: {
          ...pending,
          status: 'approved',
          revision: 10,
        },
      });
    }
    return path.includes('BT-')
      ? json({
          boat: pending,
        })
      : json({
          boats: [pending],
          total: 1,
        });
  });
  render(<FleetPortal admin />);
  fireEvent.click(
    await screen.findByRole('button', {
      name: /Ganges Dawn.*pending/,
    }),
  );
  await screen.findByText('Authority verification');
  for (const [key, label] of fleetChecks) fireEvent.click(screen.getByLabelText(label));
  fireEvent.change(screen.getByLabelText('Review notes / verified authority references'), {
    target: {
      value: 'Original certificates and authority records verified.',
    },
  });
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Approve vessel',
    }),
  );
  await waitFor(() => expect(review?.revision).toBe(9));
  expect(review.action).toBe('approve');
  await screen.findByText('Boat approved. Confirmation emails queued for the owner and admin.');
  for (const [key] of fleetChecks) expect(review.checks[key]).toBe(true);
});
test('Hindi registration screen translates document categories and review controls', async () => {
  localStorage.setItem('nautica.language', 'hi');
  vi.mocked(fetch).mockResolvedValue(
    json({
      boats: [],
      total: 0,
    }),
  );
  render(
    <I18nProvider>
      <FleetPortal user={user} onUser={() => {}} />
    </I18nProvider>,
  );
  await screen.findByText('अभी कोई नाव पंजीकृत नहीं है।');
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'नाव जोड़ें' }).disabled).toBe(false),
  );
  fireEvent.click(screen.getByRole('button', { name: 'नाव जोड़ें' }));
  expect(screen.getByRole('button', { name: 'बुनियादी पंजीकरण सहेजें' })).toBeTruthy();
  expect(screen.queryByLabelText('पंजीकरण संख्या')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'विस्तृत जानकारी स्वयं भरें' }));
  expect(screen.getByLabelText('पंजीकरण संख्या')).toBeTruthy();
  expect(
    screen.getByRole('button', {
      name: 'प्रारूप बनाएँ',
    }),
  ).toBeTruthy();
});

test('valid quarantined documents allow submission with the declaration but no downloads or owner scan controls', async () => {
  const complete = {
    ...draft,
    requiresCleanScan: true,
    documents: Object.fromEntries(
      boatDocumentTypes.map((type) => [
        type.id,
        {
          id: 'document-' + type.id,
          number: 'TEST',
          expiresOn: '2099-01-01',
          scanStatus: 'quarantined',
        },
      ]),
    ),
  };
  vi.mocked(fetch).mockImplementation(async (path) =>
    path.includes('BT-') ? json({ boat: complete }) : json({ boats: [complete], total: 1 }),
  );
  render(<FleetPortal user={user} onUser={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /Ganges Dawn.*draft/ }));
  await screen.findByText('Required documents are ready.');
  expect(screen.queryByRole('link', { name: 'Download' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Run safety scan' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Submit for admin review' }).disabled).toBe(true);
  fireEvent.click(
    screen.getByLabelText(
      'I am authorized to operate this boat. Details and documents are authentic, current and match the actual boat.',
    ),
  );
  expect(screen.getByRole('button', { name: 'Submit for admin review' }).disabled).toBe(false);
});
test('document scanner failure clears the upload busy state and shows a safe actionable message', async () => {
  vi.mocked(fetch).mockImplementation(async (path, options = {}) =>
    path.endsWith('/documents') && options.method === 'POST'
      ? json({ error: 'PRIVATE_SCANNER_DETAILS', code: 'FILE_SCAN_UNAVAILABLE' }, 503)
      : path.includes('BT-')
        ? json({ boat: draft })
        : json({ boats: [draft], total: 1 }),
  );
  render(<FleetPortal user={user} onUser={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /Ganges Dawn.*draft/ }));
  await screen.findByText('Private documents');
  for (const [label, value] of [
    ['Document number', 'CERT-123'],
    ['Issuing authority', 'Test authority'],
    ['Issue date', '2025-01-01'],
    ['Expiry date', '2099-01-01'],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.change(screen.getByLabelText('Document file'), {
    target: { files: [new File(['%PDF-test'], 'certificate.pdf', { type: 'application/pdf' })] },
  });
  expect(screen.getByRole('button', { name: 'Upload document' }).disabled).toBe(false);
  fireEvent.submit(screen.getByRole('button', { name: 'Upload document' }).closest('form'));
  await screen.findByText(
    'File safety scanning is unavailable. The file remains quarantined. Please try later or contact support.',
  );
  expect(screen.getByRole('button', { name: 'Upload document' }).disabled).toBe(false);
  expect(screen.getByRole('button', { name: 'Reload boat details' }).disabled).toBe(false);
  expect(screen.queryByText('PRIVATE_SCANNER_DETAILS')).toBeNull();
});

test.each(['pending', 'suspended'])(
  'admin scan and review checks gate %s boat approval',
  async (status) => {
    const approvalLabel = status === 'suspended' ? 'Approve and reactivate boat' : 'Approve vessel';
    let boat = {
        ...draft,
        status,
        suspension:
          status === 'suspended'
            ? {
                id: 'cycle',
                assurance: {
                  id: 'assurance',
                  answers: {},
                  details: 'Reviewed corrective actions and prevention plan.',
                  review: { status: 'approved' },
                  files: [
                    { id: 'signed', category: 'suspension_undertaking', scanStatus: 'clean' },
                  ],
                },
              }
            : null,
        createdBy: 'owner:owner',
        revision: 9,
        requiresCleanScan: true,
        documents: Object.fromEntries(
          boatDocumentTypes.map((type) => [
            type.id,
            {
              id: 'doc-' + type.id,
              category: type.id,
              number: 'TEST',
              expiresOn: '2099-12-31',
              scanStatus: type.id === 'insurance' ? 'quarantined' : 'clean',
            },
          ]),
        ),
      },
      scan;
    vi.mocked(fetch).mockImplementation(async (path, options = {}) => {
      if (path === '/api/admin/session') return json({ username: 'reviewer' });
      if (path.endsWith('/scan')) {
        scan = JSON.parse(options.body);
        boat = {
          ...boat,
          revision: 10,
          documents: {
            ...boat.documents,
            insurance: { ...boat.documents.insurance, scanStatus: 'clean' },
          },
        };
      }
      return path.includes('BT-') ? json({ boat }) : json({ boats: [boat], total: 1 });
    });
    render(<FleetPortal admin />);
    fireEvent.click(
      await screen.findByRole('button', { name: new RegExp('Ganges Dawn.*' + status) }),
    );
    await screen.findByText('Authority verification');
    expect(screen.getByRole('button', { name: approvalLabel }).disabled).toBe(true);
    expect(screen.getByText('Enter at least 10 characters of review notes.')).toBeTruthy();
    for (const [, label] of fleetChecks) fireEvent.click(screen.getByLabelText(label));
    fireEvent.change(screen.getByLabelText('Review notes / verified authority references'), {
      target: { value: 'Original certificates and authority records verified.' },
    });
    expect(screen.getByRole('button', { name: approvalLabel }).disabled).toBe(true);
    expect(
      within(document.getElementById('approval-requirements')).getByText(
        'Safety scan required: Passenger and third-party insurance',
      ),
    ).toBeTruthy();
    const buttons = screen.getAllByRole('button', { name: 'Run safety scan' });
    const insurance = buttons.find((button) =>
      button.closest('p').textContent.includes('Awaiting scan'),
    );
    fireEvent.click(insurance);
    await waitFor(() =>
      expect(scan).toEqual({ revision: 9, target: 'document', documentId: 'doc-insurance' }),
    );
    await waitFor(() => expect(screen.queryByText('Awaiting scan')).toBeNull());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: approvalLabel }).disabled).toBe(false),
    );
    expect(screen.getByLabelText('Review notes / verified authority references').value).toBe(
      'Original certificates and authority records verified.',
    );
    expect(screen.getByText('All approval requirements are ready.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review documents manually' }));
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'All boat documents' }));
    expect(screen.getByRole('button', { name: approvalLabel }).disabled).toBe(false);
  },
);

test('assisting admin sees a visible submit action, completes a basic draft and hands pending review to another admin', async () => {
  let username = 'assisting-admin';
  let current = {
    ...draft,
    registrationStage: 'basic',
    createdBy: 'owner:owner',
    assistance: { status: 'requested' },
    documents: Object.fromEntries(
      boatDocumentTypes.map((type) => [
        type.id,
        {
          id: type.id,
          category: type.id,
          scanStatus: 'clean',
          expiresOn: type.expiring ? '2099-12-31' : null,
        },
      ]),
    ),
  };
  let submitted, approved;
  vi.mocked(fetch).mockImplementation(async (path, options = {}) => {
    if (path === '/api/admin/session') return json({ username });
    if (options.method === 'POST') {
      const payload = JSON.parse(options.body);
      if (path.endsWith('/submit')) {
        submitted = payload;
        current = { ...current, status: 'pending', revision: current.revision + 1 };
      } else if (path.endsWith('/review')) {
        approved = payload;
        current = { ...current, status: 'approved', revision: current.revision + 1 };
      } else
        current = {
          ...current,
          details: payload.details,
          registrationStage: 'complete',
          assistedBy: ['assisting-admin'],
          revision: current.revision + 1,
        };
      return json({ boat: current });
    }
    return path.includes('BT-') ? json({ boat: current }) : json({ boats: [current], total: 1 });
  });
  const first = render(<FleetPortal admin />);
  fireEvent.click(await screen.findByRole('button', { name: /Ganges Dawn.*draft/ }));
  const submit = await screen.findByRole('button', { name: 'Submit for admin review' });
  expect(submit.disabled).toBe(true);
  expect(screen.getByRole('region', { name: 'Registration review workflow' })).toBeTruthy();
  fireEvent.submit(
    screen.getByRole('button', { name: 'Save complete registration details' }).closest('form'),
  );
  await screen.findByRole('button', { name: 'Save details as draft' });
  fireEvent.click(
    screen.getByLabelText(
      'I verified the owner authorization and the authenticity of these boat details and documents, and submit them for independent admin review.',
    ),
  );
  expect(screen.getByRole('button', { name: 'Submit for admin review' }).disabled).toBe(false);
  fireEvent.submit(screen.getByRole('button', { name: 'Submit for admin review' }).closest('form'));
  await screen.findByText('A different administrator must review this submission.');
  expect(submitted.declaration).toBe(true);
  expect(screen.queryByRole('button', { name: 'Approve vessel' })).toBeNull();
  first.unmount();
  username = 'independent-admin';
  render(<FleetPortal admin />);
  fireEvent.click(await screen.findByRole('button', { name: /Ganges Dawn.*pending/ }));
  await screen.findByRole('heading', { name: 'Authority verification' });
  for (const [, label] of fleetChecks) fireEvent.click(screen.getByLabelText(label));
  fireEvent.change(screen.getByLabelText('Review notes / verified authority references'), {
    target: { value: 'Boat, documents and authority independently verified.' },
  });
  const approve = screen.getByRole('button', { name: 'Approve vessel' });
  expect(approve.disabled).toBe(false);
  fireEvent.submit(approve.closest('form'));
  await waitFor(() => expect(approved?.action).toBe('approve'));
  expect(fleetChecks.every(([key]) => approved.checks[key] === true)).toBe(true);
});

test('fleet operations filters all boat states and refreshes the directory after suspension', async () => {
  let boat = { ...draft, status: 'draft' };
  const requests = [];
  vi.mocked(fetch).mockImplementation(async (path, options = {}) => {
    requests.push(path);
    if (path === '/api/admin/session') return json({ username: 'reviewer' });
    if (path.endsWith('/review')) {
      const input = JSON.parse(options.body);
      expect(input.action).toBe('suspend');
      boat = { ...boat, status: 'suspended', revision: 2 };
      return json({ boat });
    }
    if (path.includes('/' + boat.id)) return json({ boat });
    const status = new URL(path, 'https://example.test').searchParams.get('status');
    const rows = !status || status === 'all' || status === boat.status ? [boat] : [];
    return json({ boats: rows, total: rows.length });
  });
  render(<FleetPortal admin />);
  await screen.findByRole('button', { name: /Ganges Dawn.*draft/ });
  expect(screen.getByRole('heading', { level: 1, name: 'Fleet operations' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'All boats' }).getAttribute('aria-pressed')).toBe(
    'true',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Draft registrations' }));
  fireEvent.click(await screen.findByRole('button', { name: /Ganges Dawn.*draft/ }));
  fireEvent.change(await screen.findByLabelText('Decision reason'), {
    target: { value: 'Operational review requires suspension.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Suspend boat' }));
  await screen.findByText('Boat suspended. New bookings are blocked.');
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: /Ganges Dawn.*draft/ })).toBeNull(),
  );
  expect(screen.getByRole('button', { name: 'Approve and reactivate boat' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Suspended / deactivated' }));
  await screen.findByRole('button', { name: /Ganges Dawn.*suspended/ });
  expect(screen.queryByLabelText('Decision reason')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Deleted / archived' }));
  await waitFor(() => expect(requests.some((path) => path.includes('status=deleted'))).toBe(true));
  expect(requests.some((path) => path.includes('status=draft'))).toBe(true);
});
