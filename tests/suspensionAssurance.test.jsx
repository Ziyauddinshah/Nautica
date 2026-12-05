/** @file Owner assurance choices, required signed uploads and clean-file admin gates. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SuspensionAssurance from '../src/components/SuspensionAssurance.jsx';
import { assuranceFields } from '../src/domain/suspension-assurance.js';
const boat = {
  id: 'BT-0123456789ABCDEF',
  status: 'suspended',
  suspension: { id: 'cycle', reason: 'Safety complaint under review.' },
};
test('owner sees five dropdowns with five choices and must supply signed document and declaration', async () => {
  const act = vi.fn(async () => {});
  render(<SuspensionAssurance boat={boat} base="/api/owner/boats" onAction={act} />);
  expect(screen.getAllByRole('combobox')).toHaveLength(5);
  for (const field of assuranceFields) {
    const select = screen.getByLabelText(field.label);
    expect(select.querySelectorAll('option:not([disabled])')).toHaveLength(5);
    fireEvent.change(select, { target: { value: field.options[0][0] } });
  }
  const submit = screen.getByRole('button', { name: 'Submit signed assurance for admin review' });
  expect(submit.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Corrective action details and prevention plan'), {
    target: {
      value: 'Equipment repaired and staff trained; daily inspection records will be maintained.',
    },
  });
  fireEvent.change(screen.getByLabelText('Upload signed undertaking (required)'), {
    target: {
      files: [
        new File(['%PDF-1.4 signed fixture'], 'undertaking.pdf', { type: 'application/pdf' }),
      ],
    },
  });
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(submit.disabled).toBe(false);
  fireEvent.submit(submit.closest('form'));
  await waitFor(() => expect(act).toHaveBeenCalled());
  expect(act.mock.calls[0][0]).toBe('assurance');
  expect(act.mock.calls[0][1].declaration).toBe(true);
  expect(act.mock.calls[0][1].signedDocument.mime).toBe('application/pdf');
});
test('admins cannot open unscanned files or approve assurance until clean and manually reviewed', () => {
  const act = vi.fn();
  const submitted = {
    ...boat,
    suspension: {
      ...boat.suspension,
      assurance: {
        id: 'submission',
        answers: {},
        details: 'Corrective actions completed and prevention plan recorded.',
        review: { status: 'pending' },
        files: [{ id: 'signed', category: 'suspension_undertaking', scanStatus: 'quarantined' }],
      },
    },
  };
  const view = render(
    <SuspensionAssurance boat={submitted} admin base="/api/admin/fleet" onAction={act} />,
  );
  expect(
    screen.queryByRole('link', { name: 'Open assurance document for manual review' }),
  ).toBeNull();
  fireEvent.change(screen.getByLabelText('Assurance review notes'), {
    target: { value: 'Signed document and corrective actions manually reviewed.' },
  });
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.getByRole('button', { name: 'Approve assurance only' }).disabled).toBe(true);
  view.rerender(
    <SuspensionAssurance
      boat={{
        ...submitted,
        suspension: {
          ...submitted.suspension,
          assurance: {
            ...submitted.suspension.assurance,
            files: [{ id: 'signed', category: 'suspension_undertaking', scanStatus: 'clean' }],
          },
        },
      }}
      admin
      base="/api/admin/fleet"
      onAction={act}
    />,
  );
  expect(screen.getByRole('button', { name: 'Approve assurance only' }).disabled).toBe(false);
  expect(
    screen
      .getByRole('link', { name: 'Open assurance document for manual review' })
      .getAttribute('href'),
  ).toContain('/assurance-file/signed');
  fireEvent.click(screen.getByRole('button', { name: 'Approve assurance only' }));
  expect(act).toHaveBeenCalledWith(
    'assurance-review',
    expect.objectContaining({ verified: true, action: 'approve' }),
  );
});
