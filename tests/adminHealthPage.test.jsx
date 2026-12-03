/** @file Admin health routing, status visibility, filters and expiration of private views. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App.jsx';
import AdminHealthPage from '../src/components/AdminHealthPage.jsx';
test('health route shows safe evidence, supports filters and clears records on sign-out', async () => {
  vi.mocked(fetch).mockImplementation(async (path) => {
    if (path === '/api/admin/session') return Response.json({ username: 'admin' });
    if (path === '/api/admin/logout') return Response.json({ ok: true });
    if (path === '/api/admin/service-health')
      return Response.json({
        checkedAt: new Date().toISOString(),
        activeIncidents: 1,
        replicas: [],
        services: [
          {
            id: 'db',
            name: 'Shared database',
            type: 'built-in',
            status: 'healthy',
            evidence: 'Database dependency check',
          },
          {
            id: 'smtp',
            name: 'Gmail / SMTP',
            type: 'integration',
            status: 'unavailable',
            evidence: 'Read-only connectivity check',
          },
          {
            id: 'identity',
            name: 'Identity verification provider',
            type: 'integration',
            status: 'not-checked',
            evidence: 'No recent operational evidence',
          },
        ],
      });
    return Response.json({ error: 'Sign in' }, { status: 401 });
  });
  window.history.replaceState({}, '', '/admin/health/');
  try {
    render(<App />);
    await screen.findByText('Gmail / SMTP');
    expect(screen.getByRole('heading', { level: 1, name: 'Service health' })).toBeTruthy();
    expect(screen.getByText('Unavailable')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Needs attention' }));
    expect(screen.queryByText('Shared database')).toBeNull();
    expect(screen.queryByText('Identity verification provider')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Third-party services' }));
    expect(screen.getByText('Identity verification provider')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(screen.queryByText('Gmail / SMTP')).toBeNull());
  } finally {
    window.history.replaceState({}, '', '/');
  }
});
test('health data is never requested before admin authentication', async () => {
  const requests = [];
  vi.mocked(fetch).mockImplementation(async (path) => {
    requests.push(path);
    return Response.json({ error: 'Sign in' }, { status: 401 });
  });
  render(<AdminHealthPage />);
  await screen.findByRole('button', { name: 'Sign in as admin' });
  expect(requests).toEqual(['/api/admin/session']);
});
