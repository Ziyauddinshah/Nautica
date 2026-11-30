/** @file Keyboard-accessible language and appearance controls shared by all main headers. */
import LanguageSwitcher, { useI18n } from '../i18n/I18nProvider.jsx';
import { useTheme } from '../theme/ThemeProvider.jsx';
export default function DisplayPreferences() {
  const { t } = useI18n(),
    { preference, setPreference } = useTheme();
  return (
    <div className="display-preferences">
      <LanguageSwitcher />
      <label className="theme-switch">
        <span className="sr-only">{t('Color theme')}</span>
        <select
          aria-label={t('Color theme')}
          value={preference}
          onChange={(event) => setPreference(event.target.value)}
        >
          <option value="system">{t('System setting')}</option>
          <option value="light">{t('Light mode')}</option>
          <option value="dark">{t('Dark mode')}</option>
        </select>
      </label>
    </div>
  );
}
