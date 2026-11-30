/** @file Architectural regression checks prevent HTTP, workflow and database code from mixing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { architectureIssues } from '../scripts/check-architecture.js';
import { ApplicationService } from './services/application.js';
test('boundary checks reject database access in controllers and business services', () => {
  assert.ok(
    architectureIssues(
      'server/http/example.js',
      "import { X } from '../repositories/x.js'; repo.collection('users').findOne({});",
    ).length,
  );
  assert.ok(
    architectureIssues('server/services/example.js', 'const query = { $expr: { $gt: [1, 0] } };')
      .length,
  );
  assert.ok(
    architectureIssues(
      'server/repositories/example.js',
      "import { Workflow } from '../services/example.js';",
    ).length,
  );
  assert.deepEqual(
    architectureIssues('server/http/example.js', 'await services.fleet.submit(id, actor, input);'),
    [],
  );
  assert.deepEqual(
    architectureIssues(
      'server/services/example.js',
      'await this.persistence.ownedBooking({id,userId});',
    ),
    [],
  );
});
test('payment recovery service works through injected persistence without a MongoDB driver or HTTP objects', async () => {
  const calls = [],
    access = {
      async ownedPayment(key, userId) {
        calls.push({ key, userId });
        return null;
      },
      async ownedBooking() {
        throw new Error('Missing attempts must not read another booking');
      },
    };
  const application = new ApplicationService({ config: {} }, { repositories: { access } });
  const requestKey = '00000000-0000-0000-0000-000000000000';
  assert.deepEqual(await application.paymentStatus(requestKey, { id: 'owner' }, 1234), {
    status: 'not_found',
    serverNow: 1234,
  });
  assert.deepEqual(calls, [{ key: requestKey, userId: 'owner' }]);
  await assert.rejects(application.paymentStatus('invalid', { id: 'owner' }), { status: 400 });
  assert.equal(calls.length, 1);
});
