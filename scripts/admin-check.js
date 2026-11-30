/** @file Read-only admin MFA setup diagnostics; never prints keys, seeds or account identifiers. */
import { connectMongo } from '../server/repositories/mongo-connection.js';
import { secretBox } from '../server/security/totp.js';
console.log(
  'Server UTC time: ' +
    new Date().toISOString() +
    '. Compare with a trusted clock; this is not a time synchronization test.',
);
let connection;
try {
  const box = secretBox(process.env.ADMIN_MFA_ENCRYPTION_KEY);
  if (!box.configured) {
    console.error(
      'Admin MFA key: missing or invalid. Set ADMIN_MFA_ENCRYPTION_KEY to 64 hexadecimal characters in the private server .env, then restart the backend.',
    );
    console.error('Reuse the existing shared key for enrolled accounts; do not overwrite it.');
    process.exitCode = 1;
  } else {
    console.log('Admin MFA key format: valid.');
    connection = await connectMongo(process.env);
    let total = 0,
      enrollment = 0,
      legacy = 0,
      unreadable = 0;
    for await (const admin of connection.db
      .collection('admins')
      .find({}, { projection: { id: 1, mfa: 1, mfaEnrollmentAllowed: 1 } })) {
      total++;
      if (admin.mfa?.secret) {
        try {
          box.open(admin.mfa.secret, admin.id);
        } catch {
          unreadable++;
        }
      } else if (admin.mfaEnrollmentAllowed) enrollment++;
      else legacy++;
    }
    console.log(
      `Admin accounts: ${total}. Awaiting first enrollment: ${enrollment}. Legacy accounts needing trusted console recovery: ${legacy}. Unreadable MFA records: ${unreadable}.`,
    );
    if (!total) {
      console.error('Run npm run admin:create against the same database used by the backend.');
      process.exitCode = 1;
    }
    if (legacy) {
      console.error('Use the documented trusted admin:mfa:reset procedure for legacy accounts.');
      process.exitCode = 1;
    }
    if (unreadable) {
      console.error(
        'Restore the original shared MFA key; investigate replica configuration before resetting accounts.',
      );
      process.exitCode = 1;
    }
    console.log(
      'Run this check with the same private environment as the backend; restart it after configuration changes.',
    );
  }
} catch (error) {
  console.error(
    error.diagnostics?.message ||
      'Admin setup check failed. Check private database connectivity and permissions.',
  );
  process.exitCode = 1;
} finally {
  await connection?.close();
}
