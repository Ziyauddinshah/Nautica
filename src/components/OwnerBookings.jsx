/** @file Approved owners see only the minimum booking information needed for their own vessels. */
import { useEffect, useState } from 'react';
import { request } from '../lib/api.js';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { money } from '../domain/booking.js';
import useBackgroundRefresh from '../hooks/useBackgroundRefresh.js';
export default function OwnerBookings() {
  const { t, locale } = useI18n();
  const [data, setData] = useState(null),
    [offset, setOffset] = useState(0),
    [error, setError] = useState(''),
    [refresh, setRefresh] = useState(0);
  const background = useBackgroundRefresh(true);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    request('/api/owner/bookings?' + new URLSearchParams({ offset }), { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [offset, refresh, background]);
  return (
    <details className="aftercare-panel">
      <summary>{t('Bookings for my approved boats')}</summary>
      <p>
        {t(
          'Passenger contact information is provided only to operate the booked journey. Do not use it for marketing.',
        )}
      </p>
      <button className="outline" onClick={() => setRefresh((value) => value + 1)}>
        {t('Refresh bookings')}
      </button>
      {error ? (
        <p role="alert">{t(error)}</p>
      ) : !data ? (
        <p role="status">{t('Loading bookings…')}</p>
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <caption>{t('Bookings for my approved boats')}</caption>
              <thead>
                <tr>
                  {['Booking', 'Vessel', 'Trip', 'Seats', 'Passenger', 'Payment'].map((label) => (
                    <th scope="col" key={label}>
                      {t(label)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.bookings.map((record) => (
                  <tr key={record.id}>
                    <td>
                      {record.id}
                      <small>{t(record.status)}</small>
                    </td>
                    <td>{record.boat.name}</td>
                    <td>
                      {record.trip.date}
                      <small>{t(record.trip.slot)}</small>
                    </td>
                    <td>{record.trip.seats.join(', ')}</td>
                    <td>
                      {record.passenger.name}
                      <small>{record.passenger.phone}</small>
                    </td>
                    <td>
                      {money(record.payment.amount, 'INR', locale)}
                      <small>{t(record.payment.status)}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.bookings.length && <p>{t('No bookings for your approved boats yet.')}</p>}
          <div className="admin-pagination">
            <button
              className="outline"
              disabled={!offset}
              onClick={() => setOffset((value) => Math.max(0, value - 50))}
            >
              {t('Previous')}
            </button>
            <span>
              {t('Page')} {Math.floor(offset / 50) + 1} · {data.total}
            </span>
            <button
              className="outline"
              disabled={offset + 50 >= data.total}
              onClick={() => setOffset((value) => value + 50)}
            >
              {t('Next')}
            </button>
          </div>
        </>
      )}
    </details>
  );
}
