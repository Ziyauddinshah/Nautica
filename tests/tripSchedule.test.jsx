/** @file Daily trip suggestions use live availability and never force a customer's choice. */
import React from 'react';
import { test, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import TripSlotPicker from '../src/components/TripSlotPicker.jsx';
import { dailyTrips } from '../src/domain/schedule.js';
import { boats } from '../src/domain/booking.js';
test('three live trip choices recommend an occupied trip and disable departures without enough seats', async () => {
  const onChange = vi.fn();
  vi.mocked(fetch).mockImplementation(async (path) => {
    const slot = new URL(path, 'http://localhost').searchParams.get('slot');
    const index = dailyTrips.findIndex((trip) => trip.label === slot);
    return new Response(
      JSON.stringify({
        bookedSeats: index === 1 ? ['01'] : [],
        confirmedSeats: index === 1 ? ['01'] : [],
        remaining: index === 2 ? 1 : 5,
        hasDeparted: false,
      }),
    );
  });
  render(
    <TripSlotPicker
      boat={boats[0]}
      trip={{ boatId: boats[0].id, date: '2027-01-01', slot: dailyTrips[0].label, guests: 2 }}
      onChange={onChange}
    />,
  );
  await screen.findByText('Suggested trip');
  const preferred = screen.getByRole('button', { name: /Trip 2/ });
  expect(within(preferred).getByText('Suggested trip')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Trip 3/ }).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /Trip 1/ }));
  expect(onChange).toHaveBeenCalledWith(dailyTrips[0].label);
  fireEvent.click(preferred);
  expect(onChange).toHaveBeenLastCalledWith(dailyTrips[1].label);
});
