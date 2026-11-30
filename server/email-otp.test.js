/** @file Email OTP messages contain the code and expiry, without link tokens or provider diagnostics. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSharedEmailService } from './services/email.js';
const config = {
  configured: true,
  enabled: true,
  user: 'sender@gmail.com',
  siteOrigin: 'https://example.test',
};
test('verification codes are mailed as text in both languages without any verification URL', async () => {
  const sent = [],
    service = createSharedEmailService(
      {},
      {
        config,
        transport: {
          sendMail: async (message) => {
            sent.push(message);
            return { accepted: [message.to] };
          },
        },
      },
    );
  try {
    for (const language of ['en', 'hi'])
      assert.equal(
        await service.sendVerification({ email: 'guest@example.test', code: '012345', language }),
        true,
      );
    for (const mail of sent) {
      assert.ok(mail.text.includes('012345'));
      assert.ok(mail.text.includes('10'));
      assert.ok(!mail.text.includes('https://'));
      assert.ok(!mail.text.includes('undefined'));
    }
  } finally {
    await service.stop();
  }
});
