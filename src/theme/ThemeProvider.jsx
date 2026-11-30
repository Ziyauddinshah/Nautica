/** @file Non-sensitive appearance preference with system and cross-tab synchronization. */
import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
export const THEME_KEY = 'nautica.web.theme';
const valid = (value) => (['light', 'dark', 'system'].includes(value) ? value : 'system');
function storedPreference() {
  try {
    return valid(localStorage.getItem(THEME_KEY));
  } catch {
    return 'system';
  }
}
function systemTheme() {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', theme === 'dark' ? '#0b1420' : '#fbfcfc');
}
export function initializeTheme() {
  const preference = storedPreference();
  applyTheme(preference === 'system' ? systemTheme() : preference);
}
const Context = createContext({ preference: 'system', theme: 'light', setPreference() {} });
export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(storedPreference);
  const [system, setSystem] = useState(systemTheme);
  const theme = preference === 'system' ? system : preference;
  useLayoutEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, preference);
    } catch {}
  }, [preference]);
  useEffect(() => {
    let media;
    try {
      media = window.matchMedia('(prefers-color-scheme: dark)');
    } catch {
      return;
    }
    const changed = () => setSystem(media.matches ? 'dark' : 'light');
    changed();
    media.addEventListener?.('change', changed);
    if (!media.addEventListener) media.addListener?.(changed);
    return () => {
      media.removeEventListener?.('change', changed);
      if (!media.removeEventListener) media.removeListener?.(changed);
    };
  }, []);
  useEffect(() => {
    const changed = (event) => {
      if (event.key === THEME_KEY) setPreference(valid(event.newValue));
      if (event.key === null) setPreference('system');
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  return (
    <Context.Provider
      value={{ preference, theme, setPreference: (next) => setPreference(valid(next)) }}
    >
      {children}
    </Context.Provider>
  );
}
export const useTheme = () => useContext(Context);
