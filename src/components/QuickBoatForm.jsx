/** @file Minimal private boat draft form; operating details are completed before activation. */
import { useI18n } from '../i18n/I18nProvider.jsx';
import { types } from '../domain/booking.js';
import AmenityPicker from './AmenityPicker.jsx';
export default function QuickBoatForm({ details, onChange, onSave, busy, creating }) {
  const { t } = useI18n();
  const update = (key, value) => onChange({ ...details, [key]: value });
  return (
    <form
      className="fleet-details quick-registration"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <h3>{t('Quick boat registration')}</h3>
      <p>
        {t(
          'Save the basics now. Documents, pricing and operating details can be completed later with our team. This draft cannot accept bookings.',
        )}
      </p>
      <label>
        {t('Boat name')}
        <input
          required
          minLength={2}
          maxLength={80}
          value={details.name}
          onChange={(event) => update('name', event.target.value)}
        />
      </label>
      <label>
        {t('Boat type')}
        <select value={details.type} onChange={(event) => update('type', event.target.value)}>
          {types.slice(1).map((type) => (
            <option key={type} value={type}>
              {t(type)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('Boarding pier')}
        <select value={details.pier} onChange={(event) => update('pier', event.target.value)}>
          {['Assi Ghat', 'Dashashwamedh Ghat'].map((pier) => (
            <option key={pier} value={pier}>
              {t(pier)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('Declared passenger capacity')}
        <input
          required
          type="number"
          min={1}
          max={60}
          value={details.capacity}
          onChange={(event) => update('capacity', Number(event.target.value))}
        />
      </label>
      <p>
        {t(
          'Your signed-in account supplies the owner contact details. Capacity is confirmed during verification.',
        )}
      </p>
      <details className="optional-amenities">
        <summary>{t('Amenities (optional)')}</summary>
        <AmenityPicker
          value={details.amenities}
          onChange={(value) => update('amenities', value)}
          disabled={busy}
        />
      </details>
      <button className="primary" disabled={busy}>
        {t(creating ? 'Save basic registration' : 'Save basic details')}
      </button>
    </form>
  );
}
