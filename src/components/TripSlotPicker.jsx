/** @file Live daily-trip choices help guests find seats and consolidate demand without changing fares. */
import { useEffect, useState } from 'react';
import { dailyTrips } from '../domain/schedule.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { getAvailability } from '../lib/api.js';
export default function TripSlotPicker({ boat, trip, onChange }) {
  const { t } = useI18n();
  const [result, setResult] = useState(null);
  const key = boat.id + ':' + trip.date;
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      const rows = await Promise.allSettled(
        dailyTrips.map((slot) => getAvailability({ ...trip, slot: slot.label }, controller.signal)),
      );
      if (!controller.signal.aborted)
        setResult({
          key,
          rows: rows.map((row, index) =>
            row.status === 'fulfilled' && Array.isArray(row.value?.bookedSeats)
              ? {
                  ...row.value,
                  slot: dailyTrips[index].label,
                  remaining:
                    row.value.remaining ??
                    Math.max(0, boat.capacity - row.value.bookedSeats.length),
                  index,
                }
              : { slot: dailyTrips[index].label, unavailable: true, index },
          ),
        });
      pending = false;
    }
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [key, boat.capacity]);
  const rows = result?.key === key ? result.rows : [];
  const eligible = rows.filter(
    (row) =>
      !row.unavailable && !row.hasDeparted && !row.scheduleConflict && row.remaining >= trip.guests,
  );
  const suggested = [...eligible].sort(
    (a, b) =>
      (b.confirmedSeats?.length || 0) - (a.confirmedSeats?.length || 0) || a.index - b.index,
  )[0];
  return (
    <section className="trip-slot-picker" aria-label={t('Daily boat trips')}>
      <h3>{t('Three daily trips · 3 hours each')}</h3>
      <p>{t('Times are local to the boarding pier. Seats are booked separately for each trip.')}</p>
      <div className="daily-trip-options">
        {dailyTrips.map((slot) => {
          const row = rows.find((item) => item.slot === slot.label);
          const disabled =
            !row ||
            row.unavailable ||
            row.hasDeparted ||
            row.scheduleConflict ||
            row.remaining < trip.guests;
          return (
            <button
              type="button"
              key={slot.label}
              className={`daily-trip ${trip.slot === slot.label ? 'selected' : ''}`}
              aria-pressed={trip.slot === slot.label}
              disabled={disabled}
              onClick={() => onChange(slot.label)}
            >
              <strong>{t(slot.label)}</strong>
              <span>
                {!row
                  ? t('Checking seats…')
                  : row.unavailable
                    ? t('Availability unavailable')
                    : row.hasDeparted
                      ? t('Departed')
                      : row.scheduleConflict
                        ? t('Overlapping earlier booking')
                        : t('{{count}} seats remaining', { count: row.remaining })}
              </span>
              {row && !disabled && suggested?.slot === slot.label && (
                <small>{t('Suggested trip')}</small>
              )}
              {row &&
                !row.unavailable &&
                !row.hasDeparted &&
                !row.scheduleConflict &&
                row.remaining < trip.guests && (
                  <small>{t('Not enough seats for your group')}</small>
                )}
            </button>
          );
        })}
      </div>
      <small>
        {t(
          'Suggestions prioritize a trip already filling, then the earliest available trip. You can choose any available trip.',
        )}
      </small>
    </section>
  );
}
