/** @file Bounded file reading, safe upload failures and explicit document readiness. */
import { test, expect, vi } from 'vitest';
import { readUpload, uploadRequest, UPLOAD_TIMEOUT_MESSAGE } from '../src/lib/upload.js';
import { registrationDocumentIssues, boatDocumentTypes } from '../src/domain/fleet.js';
test('upload deadline releases a request that never returns and aborts its fetch', async () => {
  vi.useFakeTimers();
  try {
    let signal;
    vi.mocked(fetch).mockImplementation((path, options) => {
      signal = options.signal;
      return new Promise(() => {});
    });
    const pending = uploadRequest('/api/owner/boats/test/documents', {}, { timeoutMs: 50 });
    const result = expect(pending).rejects.toThrow(UPLOAD_TIMEOUT_MESSAGE);
    await vi.advanceTimersByTimeAsync(51);
    await result;
    expect(signal.aborted).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
test('a stuck local file read is aborted and reports an actionable error', async () => {
  vi.useFakeTimers();
  try {
    const abort = vi.fn();
    vi.stubGlobal(
      'FileReader',
      class {
        readAsDataURL() {}
        abort() {
          abort();
          this.onabort?.();
        }
      },
    );
    const pending = readUpload(new Blob(['x']), { timeoutMs: 50 });
    const result = expect(pending).rejects.toThrow(
      'Reading the file timed out. Choose the file again.',
    );
    await vi.advanceTimersByTimeAsync(51);
    await result;
    expect(abort).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});
test('known scanner error displays a safe specific message instead of raw server details', async () => {
  vi.mocked(fetch).mockResolvedValue(
    new Response(
      JSON.stringify({ error: 'PRIVATE_BACKEND_DIAGNOSTIC', code: 'FILE_SCAN_UNAVAILABLE' }),
      { status: 503 },
    ),
  );
  await expect(uploadRequest('/api/owner/boats/test/photos', {})).rejects.toThrow(
    'File safety scanning is unavailable. Your file was not saved. Please try later or contact support.',
  );
});
test('submission checklist requires every valid document and production clean scans, not a boat photo', () => {
  const now = new Date('2026-11-30T10:00:00Z'),
    boat = { documents: {}, requiresCleanScan: true };
  expect(registrationDocumentIssues(boat, now)).toHaveLength(boatDocumentTypes.length);
  boat.documents = Object.fromEntries(
    boatDocumentTypes.map((type) => [type.id, { expiresOn: '2099-01-01', scanStatus: 'clean' }]),
  );
  expect(registrationDocumentIssues(boat, now)).toEqual([]);
  boat.documents.registration.expiresOn = '2026-11-29';
  expect(registrationDocumentIssues(boat, now)[0].reason).toBe('invalid');
  boat.documents.registration.expiresOn = '2099-01-01';
  boat.documents.registration.scanStatus = 'not_scanned';
  expect(registrationDocumentIssues(boat, now)[0].reason).toBe('scan');
});

test('photo rejection is shown next to the action and releases the local busy state', async () => {
  const React = (await import('react')).default,
    { render, screen, fireEvent, waitFor } = await import('@testing-library/react'),
    { default: ListingPhotoUpload } = await import('../src/components/ListingPhotoUpload.jsx');
  const message =
      'File safety scanning is unavailable. Your file was not saved. Please try later or contact support.',
    onUpload = vi.fn().mockRejectedValue(new Error(message));
  render(<ListingPhotoUpload boat={{ hasPhoto: false }} onUpload={onUpload} />);
  fireEvent.change(screen.getByLabelText('Choose boat photo'), {
    target: { files: [new File(['synthetic-photo'], 'boat.png', { type: 'image/png' })] },
  });
  fireEvent.change(screen.getByLabelText('Photo description for screen readers'), {
    target: { value: 'The boat at its boarding pier' },
  });
  fireEvent.click(
    screen.getByLabelText(
      'I have publishing rights and confirm this photo contains no personal or private information.',
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Save photo for review' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(message));
  expect(screen.getByRole('button', { name: 'Save photo for review' }).disabled).toBe(false);
  expect(onUpload).toHaveBeenCalledTimes(1);
});
