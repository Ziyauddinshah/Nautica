/** @file Read-only recipient/booking lookups for delivery services; no notification policy. */
import { MongoQueryRepository } from './queries/base.js';
export class DeliveryRecordRepository extends MongoQueryRepository {
  booking(id) {
    return this.collection('bookings').findOne({ _id: id });
  }
  boat(id) {
    return this.collection('boats').findOne({ _id: id });
  }
  recipient(id, email) {
    return this.collection('users').findOne({ _id: id, email });
  }
}
