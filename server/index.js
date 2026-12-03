import { deliveryActivity } from './services/delivery-activity.js';
import { ServiceHealth } from './services/service-health.js';
import { scannerHealth } from './fleet/scanner-health.js';
import { DeliveryRecordsService } from './services/delivery-records.js';
/** @file Server composition root: configures storage, providers, workers and graceful shutdown. */
import { digest } from './errors.js';
import { Operations } from './services/operations.js';
import { operationsWebhook } from './operations/webhook.js';
import { independentAlerts, operationsWorker } from './operations/worker.js';
import { instanceId } from './services/operations.js';
import { Refunds } from './services/refunds.js';
import { aftercareWorker } from './aftercare/worker.js';
import { OwnerVerification } from './services/owner-verification.js';
import { identityProvider } from './verification/provider.js';
import { createTextbeeGateway } from './services/textbee.js';
import { createSmsService } from './services/sms.js';
import { MongoSmsStore } from './repositories/mongo-sms.js';
import { openApplication } from './runtime.js';
import { createSharedEmailService } from './services/email.js';
import { createHttpApp } from './http/app.js';
import { productionConfig } from './config.js';
import { MongoOutboxStore } from './repositories/mongo-outbox.js';
import { PaymentAttemptService } from './services/payment-attempts.js';
import { createPaymentService } from './services/payments.js';
import { createRazorpayGateway } from './services/razorpay.js';
const config = productionConfig();
const opsWebhook = operationsWebhook(),
  independent = independentAlerts({ webhook: opsWebhook });
let repository;
try {
  repository = await openApplication();
} catch {
  const incidentId = 'database:startup:' + instanceId();
  await independent.send(
    {
      incidentId,
      code: 'database',
      severity: 'critical',
      state: 'open',
      at: new Date().toISOString(),
    },
    digest(process.env.OPS_APPLICATION_ID || 'nautica') +
      ':' +
      incidentId +
      ':' +
      Math.floor(Date.now() / 900000),
  );
  independent.close();
  throw new Error('Shared database startup failed. Check private server configuration.');
}
repository.ops = new Operations(repository, { webhook: opsWebhook });
const mode = process.env.NAUTICA_BOOKING_MODE || 'seats';
if (!['seats', 'private'].includes(mode))
  throw new Error('NAUTICA_BOOKING_MODE must be seats or private.');
const port = Number(process.env.PORT || 3001),
  host = process.env.HOST || '127.0.0.1';
const smsGateway = createTextbeeGateway({
  onHealth: (ok) => repository.ops.service('textbee', ok),
});
repository.verification = new OwnerVerification(repository, {
  sms: smsGateway,
  provider: identityProvider(process.env, fetch, (ok) => repository.ops.service('identity', ok)),
});
repository.smsEnabled = smsGateway.enabled;
repository.smsAdminEnabled = Boolean(smsGateway.config.adminTo);
const deliveryRecords = new DeliveryRecordsService(repository);
const smsService = createSmsService(new MongoSmsStore(repository.database), smsGateway, {
  records: deliveryRecords,
  onActivity: deliveryActivity(repository.activity, 'sms'),
});
const emailService = createSharedEmailService(new MongoOutboxStore(repository.database), {
  records: deliveryRecords,
  onHealth: (ok) => repository.ops.service('smtp', ok),
  onActivity: deliveryActivity(repository.activity, 'email'),
});
const gateway = createRazorpayGateway({
  keyId: process.env.RAZORPAY_KEY_ID,
  keySecret: process.env.RAZORPAY_KEY_SECRET,
  webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
  onHealth: (ok) => repository.ops.service('razorpay', ok),
});
const refunds = new Refunds(repository, gateway);
const aftercare = aftercareWorker({
  refunds,
  reminders: repository.reminders,
  emailService,
  smsService,
  remindersEnabled: process.env.DOCUMENT_REMINDERS_ENABLED !== 'false',
});
const payments = createPaymentService(new PaymentAttemptService(repository), gateway, {
  mode,
  refunds,
});
const monitor = operationsWorker({
  repo: repository,
  sender: independent,
  emailService,
  smsService,
});
const scan = repository.fleet.scan;
repository.fleet.scan = async (bytes) => {
  try {
    const result = await scan(bytes);
    repository.ops.service('documents', true).catch(() => {});
    return result;
  } catch (error) {
    repository.ops.service('documents', error.status === 400).catch(() => {});
    throw error;
  }
};
repository.serviceHealth = new ServiceHealth(repository, {
  entries: [
    {
      id: 'smtp',
      name: 'Gmail / SMTP',
      enabled: emailService.status().enabled,
      configured: emailService.status().configured,
      probe: () => emailService.verify(),
    },
    {
      id: 'textbee',
      name: 'TextBee SMS',
      enabled: smsGateway.config.enabled,
      configured: smsGateway.enabled,
      probe: () => smsGateway.verify(),
    },
    {
      id: 'razorpay',
      name: 'Razorpay payments and refunds',
      enabled: config.paymentMode === 'razorpay',
      configured: gateway.enabled,
    },
    {
      id: 'identity',
      name: 'Identity verification provider',
      enabled: Boolean(process.env.IDENTITY_BRIDGE_URL),
      configured: repository.verification.provider.enabled,
    },
    {
      id: 'documents',
      name: 'ClamAV document scanner',
      enabled: true,
      configured: Boolean(process.env.CLAMAV_HOST),
      probe: () => scannerHealth(),
    },
    {
      id: 'mfa',
      name: 'Admin two-factor authentication',
      type: 'built-in',
      enabled: true,
      configured: repository.mfa.configured,
      readiness: true,
    },
    {
      id: 'mobile-otp',
      name: 'Mobile verification codes',
      type: 'built-in',
      enabled: smsGateway.config.enabled,
      configured: repository.verification.mobileEnabled(),
      readiness: true,
    },
    {
      id: 'email-verification',
      name: 'Email verification and password reset',
      type: 'built-in',
      enabled: emailService.status().enabled,
      configured: emailService.status().configured && Boolean(config.publicOrigin),
      readiness: true,
    },
    {
      id: 'aftercare',
      name: 'Refund processing worker',
      type: 'built-in',
      enabled: true,
      configured: true,
      state: () => aftercare.state(),
    },
    {
      id: 'reminders',
      name: 'Document expiry reminder worker',
      type: 'built-in',
      enabled: process.env.DOCUMENT_REMINDERS_ENABLED !== 'false',
      configured: true,
      state: () => aftercare.state(),
    },
    {
      id: 'monitor',
      name: 'Operational monitoring worker',
      type: 'built-in',
      enabled: true,
      configured: true,
      state: () => ({ lastSuccessAt: monitor.lastSuccessAt }),
    },
    {
      id: 'webhook',
      name: 'Operational alert webhook',
      enabled: Boolean(process.env.OPERATIONS_WEBHOOK_URL),
      configured: opsWebhook.enabled,
      state: () => repository.ops.webhookStatus || {},
      stateEvidence: 'Recent operational evidence',
    },
    {
      id: 'backup',
      name: 'Backup restoration verification',
      type: 'built-in',
      enabled: true,
      configured: true,
    },
  ],
});
let draining = false;
const server = createHttpApp({
  isDraining: () => draining,
  application: repository,
  mode,
  proxyToken: process.env.NAUTICA_PROXY_TOKEN || '',
  emailService,
  smsService,
  ...config,
  payments,
  refunds,
  aftercare,
  trustedProxyIPs: (process.env.TRUSTED_PROXY_IPS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
});
server.listen(port, host, () => {
  if (process.connected && process.send) {
    const address = server.address();
    process.send(
      { type: 'nautica-api-ready', host: address.address, port: address.port },
      () => {},
    );
  }
  console.log(`Nautica server: http://${host}:${server.address().port} (${mode} bookings)`);
  console.log(emailService.status().reason);
  console.log('Shared MongoDB storage; this replica has no local database fallback.');
  if (smsGateway.enabled)
    console.log(
      'Booking SMS enabled; admin SMS ' +
        (repository.smsAdminEnabled ? 'enabled.' : 'disabled until SMS_ADMIN_TO is configured.'),
    );
  else if (smsGateway.config.enabled)
    console.log(
      'Booking SMS configuration is incomplete. Set TEXTBEE_API_KEY and TEXTBEE_DEVICE_ID privately.',
    );
  emailService.start();
  smsService.start();
  aftercare.start();
  monitor.start();
});
let shuttingDown = false;
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    draining = true;
    const deadline = setTimeout(() => {
      server.closeAllConnections();
      process.exit(1);
    }, 55000);
    deadline.unref();
    server.close(async () => {
      try {
        await monitor.stop();
        await aftercare.stop();
        await Promise.all([emailService.stop(), smsService.stop()]);
        await repository.close();
        clearTimeout(deadline);
        process.exit(0);
      } catch {
        process.exit(1);
      }
    });
    server.closeIdleConnections();
  });
