/** @file Keyboard-accessible language and appearance controls shared by all main headers. */
import LanguageSwitcher, { useI18n } from '../i18n/I18nProvider.jsx';
import { useTheme } from '../theme/ThemeProvider.jsx';
export default function DisplayPreferences() {
  const { t } = useI18n(),
    { theme, setPreference } = useTheme();
  return (
    <div className="display-preferences">
      <LanguageSwitcher />
      <button
        type="button"
        className="theme-toggle"
        aria-label={t(theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')}
        title={t(theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')}
        onClick={() => setPreference(theme === 'dark' ? 'light' : 'dark')}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {theme === 'dark' ? (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
            </>
          ) : (
            <path d="M21 12.8A9 9 0 0 1 11.2 3 9 9 0 1 0 21 12.8Z" />
          )}
        </svg>
      </button>
    </div>
  );
}
