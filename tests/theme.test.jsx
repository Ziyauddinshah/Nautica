/** @file Appearance preferences follow system changes, persist explicit choices and tolerate unavailable storage. */
import React from 'react';
import { afterEach, test, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ThemeProvider, THEME_KEY, initializeTheme } from '../src/theme/ThemeProvider.jsx';
import CustomerAccount from '../src/components/CustomerAccount.jsx';
import DisplayPreferences from '../src/components/DisplayPreferences.jsx';
function system(dark = false) {
  const listeners = new Set();
  const media = {
    matches: dark,
    addEventListener: (name, fn) => listeners.add(fn),
    removeEventListener: (name, fn) => listeners.delete(fn),
  };
  vi.spyOn(window, 'matchMedia').mockReturnValue(media);
  return (next) =>
    act(() => {
      media.matches = next;
      for (const listener of listeners) listener();
    });
}
afterEach(() => {
  delete document.documentElement.dataset.theme;
  document.documentElement.style.removeProperty('color-scheme');
});
test('system appearance changes until the user selects a persistent explicit override', () => {
  const changeSystem = system(false);
  render(
    <ThemeProvider>
      <DisplayPreferences />
    </ThemeProvider>,
  );
  expect(document.documentElement.dataset.theme).toBe('light');
  changeSystem(true);
  expect(document.documentElement.dataset.theme).toBe('dark');
  fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
  expect(localStorage.getItem(THEME_KEY)).toBe('light');
  changeSystem(false);
  changeSystem(true);
  expect(document.documentElement.dataset.theme).toBe('light');
  act(() =>
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, newValue: 'system' })),
  );
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(localStorage.length).toBe(1);
});
test('saved appearance initializes before React and synchronizes changes from another tab', () => {
  system(false);
  localStorage.setItem(THEME_KEY, 'dark');
  initializeTheme();
  expect(document.documentElement.dataset.theme).toBe('dark');
  render(
    <ThemeProvider>
      <DisplayPreferences />
    </ThemeProvider>,
  );
  act(() =>
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, newValue: 'light' })),
  );
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeTruthy();
  act(() =>
    window.dispatchEvent(
      new StorageEvent('storage', { key: THEME_KEY, newValue: 'untrusted-value' }),
    ),
  );
  expect(document.documentElement.dataset.theme).toBe('light');
});
test('appearance switching still works when local storage and system preference APIs are unavailable', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Blocked');
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Blocked');
  });
  vi.spyOn(window, 'matchMedia').mockImplementation(() => {
    throw new Error('Unavailable');
  });
  initializeTheme();
  render(
    <ThemeProvider>
      <DisplayPreferences />
    </ThemeProvider>,
  );
  expect(document.documentElement.dataset.theme).toBe('light');
  fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(document.documentElement.style.colorScheme).toBe('dark');
});

test('the account header exposes an icon-only theme action instead of a theme dropdown', () => {
  system(false);
  render(
    <ThemeProvider>
      <CustomerAccount user={undefined} onUser={() => {}} currency="INR" onCurrency={() => {}} />
    </ThemeProvider>,
  );
  const toggle = screen.getByRole('button', { name: 'Switch to dark mode' });
  expect(toggle.textContent).toBe('');
  expect(screen.queryByRole('combobox', { name: 'Color theme' })).toBeNull();
  fireEvent.click(toggle);
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeTruthy();
});
