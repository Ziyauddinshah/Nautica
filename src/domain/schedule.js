/** @file Three non-overlapping daily trips; retired schedules remain readable for existing bookings. */
export const dailyTrips = [
  { label: 'Trip 1 · 11:00 AM–2:00 PM', start: '11:00', hours: 3 },
  { label: 'Trip 2 · 2:00 PM–5:00 PM', start: '14:00', hours: 3 },
  { label: 'Trip 3 · 5:00 PM–8:00 PM', start: '17:00', hours: 3 },
];
export const historicalTrips = [
  { label: 'Sunrise · 5:30 AM', start: '05:30', hours: 1 },
  { label: 'Morning · 9:00 AM', start: '09:00', hours: 1 },
  { label: 'Sunset · 5:00 PM', start: '17:00', hours: 1 },
  { label: 'Evening · 7:30 PM', start: '19:30', hours: 1 },
];
export const tripSchedules = [...dailyTrips, ...historicalTrips];
export const scheduleFor = (slot) => tripSchedules.find((trip) => trip.label === slot);
export function overlappingSlots(slot) {
  const current = scheduleFor(slot);
  if (!current) return [];
  const minutes = (trip) => Number(trip.start.slice(0, 2)) * 60 + Number(trip.start.slice(3));
  return tripSchedules
    .filter(
      (trip) =>
        trip.label !== slot &&
        minutes(trip) < minutes(current) + current.hours * 60 &&
        minutes(current) < minutes(trip) + trip.hours * 60,
    )
    .map((trip) => trip.label);
}
