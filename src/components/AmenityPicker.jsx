/** @file Select common amenities without typing; preserve optional custom and legacy values. */
import { useState, useId } from 'react';
import { amenityOptions } from '../domain/fleet.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
export default function AmenityPicker({ value = [], onChange, disabled = false }) {
  const { t } = useI18n(),
    [custom, setCustom] = useState(''),
    id = useId();
  function add(item) {
    const text = item.trim();
    if (
      text.length < 2 ||
      text.length > 60 ||
      value.length >= 12 ||
      value.some((existing) => existing.toLowerCase() === text.toLowerCase())
    )
      return;
    onChange([...value, text]);
    setCustom('');
  }
  return (
    <fieldset className="amenity-picker" disabled={disabled}>
      <legend>{t('Amenities (optional)')}</legend>
      <label htmlFor={id}>{t('Add an amenity')}</label>
      <select
        id={id}
        value=""
        onChange={(event) => add(event.target.value)}
        disabled={disabled || value.length >= 12}
      >
        <option value="">{t('Choose an amenity')}</option>
        {amenityOptions.map((item) => (
          <option
            key={item}
            value={item}
            disabled={value.some((existing) => existing.toLowerCase() === item.toLowerCase())}
          >
            {t(item)}
          </option>
        ))}
      </select>
      <ul className="amenity-selections">
        {value.map((item, index) => (
          <li key={item}>
            <span>{t(item)}</span>
            <button
              type="button"
              aria-label={t('Remove amenity: {{amenity}}', { amenity: t(item) })}
              onClick={() => onChange(value.filter((_, i) => i !== index))}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <details>
        <summary>{t('Add a custom amenity')}</summary>
        <label>
          {t('Custom amenity')}
          <input
            value={custom}
            maxLength={60}
            onChange={(event) => setCustom(event.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={custom.trim().length < 2 || value.length >= 12}
          onClick={() => add(custom)}
        >
          {t('Add amenity')}
        </button>
      </details>
      <p>{t('Choose only amenities actually available. Maximum 12. You can add them later.')}</p>
    </fieldset>
  );
}
