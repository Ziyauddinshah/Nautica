/** @file Safety scan state uses text and symbols as well as theme-aware colors. */
import { useI18n } from '../i18n/I18nProvider.jsx';
export default function ScanStatus({ status }) {
  const { t } = useI18n();
  const state = status === 'clean' ? 'clean' : status === 'rejected' ? 'rejected' : 'pending';
  return (
    <span className={'scan-status scan-status-' + state}>
      <span aria-hidden="true">{state === 'clean' ? '✓' : state === 'rejected' ? '✕' : '◷'}</span>
      {t(state === 'clean' ? 'Clean' : state === 'rejected' ? 'Rejected' : 'Awaiting scan')}
    </span>
  );
}
