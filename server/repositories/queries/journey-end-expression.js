/** @file MongoDB expression for the same journey end instant as the pure domain model. */
import { tripSchedules } from '../../../src/domain/schedule.js';
import { pierZones, slotTimes } from '../../domain/history.js';
export function journeyEndExpression() {
  const zone = {
    $switch: {
      branches: Object.entries(pierZones).map(([pier, timeZone]) => ({
        case: { $eq: ['$boat.pier', pier] },
        then: timeZone,
      })),
      default: 'Asia/Kolkata',
    },
  };
  const time = {
    $switch: {
      branches: Object.entries(slotTimes).map(([slot, start]) => ({
        case: { $eq: ['$trip.slot', slot] },
        then: start,
      })),
      default: null,
    },
  };
  return {
    $dateAdd: {
      startDate: {
        $dateFromString: {
          dateString: { $concat: ['$trip.date', 'T', time, ':00'] },
          timezone: zone,
          onError: null,
          onNull: null,
        },
      },
      unit: 'hour',
      amount: {
        $switch: {
          branches: tripSchedules.map((trip) => ({
            case: { $eq: ['$trip.slot', trip.label] },
            then: trip.hours,
          })),
          default: 1,
        },
      },
    },
  };
}
