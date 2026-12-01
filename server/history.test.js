/** @file Regression tests for history behavior using isolated fixtures. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journeyEnd, activeJourney, paymentRow, historyView } from './domain/history.js';
import { slots } from '../src/domain/booking.js';
test('journey boundaries use pier time zones and include a trip until its three-hour journey ends', () => {
  const record = {
    status: 'confirmed',
    boat: { pier: 'Assi Ghat' },
    trip: { date: '2026-11-21', slot: slots[0] },
  };
  assert.equal(journeyEnd(record).toISOString(), '2026-11-21T08:30:00.000Z');
  assert.equal(activeJourney(record, new Date('2026-11-21T06:00:00Z')), true);
  assert.equal(activeJourney(record, new Date('2026-11-21T08:30:00Z')), false);
  assert.equal(
    journeyEnd({ ...record, boat: { pier: 'Marina Bay' } }).toISOString(),
    '2026-11-21T06:00:00.000Z',
  );
  assert.equal(
    journeyEnd({
      ...record,
      boat: { pier: 'Lake Como' },
      trip: { date: '2026-07-21', slot: slots[2] },
    }).toISOString(),
    '2026-07-21T18:00:00.000Z',
  );
  assert.equal(activeJourney({ ...record, status: 'cancelled' }, new Date('2020-01-01')), false);
  assert.equal(journeyEnd({ ...record, trip: { date: '2026-02-31', slot: slots[0] } }), null);
  assert.throws(() => historyView({ view: 'invalid' }), { status: 400 });
});
test('migrated booking payments are visible without separate payment-attempt documents and exclude private fields', () => {
  const row = paymentRow({
    id: 'booking-1',
    boat: { id: 'b1', name: 'Boat', pier: 'Assi Ghat', private: 'secret' },
    trip: { date: '2026-11-21', slot: slots[0], seats: ['01'] },
    payment: {
      amount: 126000,
      status: 'demo_paid',
      method: 'UPI',
      reference: 'DEMO-1',
      secret: 'PRIVATE',
    },
    customer: { email: 'PRIVATE_EMAIL' },
    requestHash: 'PRIVATE_HASH',
  });
  assert.equal(row.amount, 126000);
  assert.equal(row.status, 'demo_paid');
  assert.equal(row.reference, 'DEMO-1');
  assert.ok(!JSON.stringify(row).includes('PRIVATE'));
  assert.ok(!JSON.stringify(row).includes('secret'));
});

test('retired slots keep their original one-hour duration and adjacent new trips do not overlap', async () => {
  const { scheduleFor, overlappingSlots, dailyTrips } = await import('../src/domain/schedule.js');
  const { assertBookableDeparture } = await import('./domain/booking.js');
  const boat = { pier: 'Assi Ghat' };
  const old = { boat, trip: { date: '2026-11-21', slot: 'Sunrise · 5:30 AM' } };
  assert.equal(journeyEnd(old).toISOString(), '2026-11-21T01:00:00.000Z');
  assert.equal(scheduleFor(slots[0]).hours, 3);
  assert.equal(dailyTrips.length, 3);
  assert.ok(!overlappingSlots(slots[0]).includes(slots[1]));
  assert.ok(overlappingSlots(slots[2]).includes('Sunset · 5:00 PM'));
  assert.throws(
    () =>
      assertBookableDeparture(
        { date: '2026-11-21', slot: slots[0] },
        boat,
        false,
        Date.parse('2026-11-21T05:30:00Z'),
      ),
    { status: 409 },
  );
  assert.doesNotThrow(() =>
    assertBookableDeparture(
      { date: '2026-11-21', slot: slots[1] },
      boat,
      false,
      Date.parse('2026-11-21T05:30:00Z'),
    ),
  );
  assert.throws(() => assertBookableDeparture(old.trip, boat, false, 0), { status: 400 });
});
