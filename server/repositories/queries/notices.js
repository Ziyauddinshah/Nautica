import { digest } from '../../errors.js';
/** @file notices persistence operations; only this tier constructs and executes MongoDB queries. */
import { MongoQueryRepository } from './base.js';
export class NoticeRepository extends MongoQueryRepository {
  enqueueNoticeOutboxUpdateOne({ jobId, fields, target, session }) {
    return this.collection('outbox').updateOne(
      {
        _id: jobId,
      },
      {
        $setOnInsert: {
          ...fields,
          recipient: target.email || null,
          messageId: `<${digest(jobId)}@nautica.invalid>`,
        },
      },
      {
        upsert: true,
        session,
      },
    );
  }
  enqueueNoticeSmsOutboxUpdateOne({ jobId, fields, target, session }) {
    return this.collection('sms_outbox').updateOne(
      {
        _id: jobId,
      },
      {
        $setOnInsert: {
          ...fields,
          recipient: target.phone || null,
        },
      },
      {
        upsert: true,
        session,
      },
    );
  }
}
