# Daily three-hour boat trips

Each boat can sell seats independently on these three departures, in the boarding
pier's local time:

| Trip | Departure | End     |
| ---- | --------- | ------- |
| 1    | 11:00 AM  | 2:00 PM |
| 2    | 2:00 PM   | 5:00 PM |
| 3    | 5:00 PM   | 8:00 PM |

`src/domain/schedule.js` owns the public labels, start times and durations. The
home trip selector, booking screen, receipts and admin filters use these labels.
One seat can be sold once per trip: booking seat 01 at 11 AM does not reserve it
at 2 PM or 5 PM. Inventory keys still include boat, date and departure. Payment
holds expire under the existing rules. Cancellation releases only its own trip.
New reservations after the trip's departure are rejected by the backend, including
attempts to use an old client. Payment capture after departure goes through the
existing refund-attention workflow rather than issuing a late boarding pass.

## Helping occupancy

The seat-selection screen shows live availability for all three trips. A
suggestion prioritizes a trip already carrying confirmed passengers, provided
there is enough room for the entire party, then the earliest eligible departure.
Guests can choose any eligible trip; changing trips clears selected seats and
creates a fresh booking request key. Failed availability reads, departed trips,
full trips and insufficient party capacity cannot be selected as alternatives.
The existing automatic seat picker fills available seat numbers without blocking
remaining seats for other customers.

This improves discovery of remaining inventory and helps consolidate demand. It
does not guarantee full occupancy or maximum revenue: demand, fares and operating
costs still matter. Existing group fares and extras have not been silently changed
to per-seat pricing, and no automatic discounts or dynamic pricing were added.
There is no turnaround buffer between the requested trips; the operator must
schedule boarding/disembarking and any maintenance within its operating plan.

## History and safe rollout

Do not rewrite old booking slots. The retired sunrise/morning/sunset/evening
labels retain their original one-hour duration for historical tickets, payment
reconciliation, refund deadlines, journey history and boarding verification.
New orders can use only the three current trips. If active retired inventory or
holds overlap a current trip, that departure is blocked for the whole boat.
An admin must resolve the existing booking through the normal reviewed workflow;
the system does not move passengers automatically. Expired holds stop blocking.

A shared per-boat/per-day transaction fence in `maintenance` serializes reservation
checks across replicas. Overlap checks and seat writes happen inside the same
majority transaction. The three current trips meet at endpoints and do not overlap.
Availability is a periodically refreshed hint; the transactional checkout check
is authoritative.

JavaScript and MongoDB history calculations use the same start times and variable
durations. Upcoming journeys remain in progress until the actual end time, and
cancellation deadlines are measured from departure, never by subtracting one hour
from the end of a three-hour trip. Boarding verification opens 30 minutes before
departure and remains bounded by the trip's end.

Tests cover three departures sharing the same seat, concurrent booking across
replicas, cancellation isolation, retired-slot overlap, past departures, timezone
boundaries and customer choice of suggested or alternative departures.
