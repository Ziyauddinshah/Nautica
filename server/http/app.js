import { activityRequest } from '../services/activity.js';
/** @file HTTP routing, request validation, session authorization and safe responses. */
import { activeRefundPolicy } from '../domain/policy-consent.js';
import { verificationRequest } from './verification-controller.js';
import { fleetRequest } from './fleet-controller.js';
import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { projectRoot } from '../database-path.js';
import { isIP } from 'node:net';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { passView, bookingView, emailServiceView } from '../views.js';
import { ApiError, digest } from '../errors.js';
export function createHttpApp({
  mode = 'seats',
  production = false,
  publicOrigin = '',
  emailService = null,
  smsService = null,
  paymentMode = production ? 'disabled' : 'demo',
  payments = null,
  trustedProxyIPs = [],
  proxyToken = '',
  application = null,
  refunds = null,
  aftercare = null,
  clock = () => Date.now(),
  isDraining = () => false,
} = {}) {
  const services = application;
  if (!services) throw new TypeError('Application services are required.');
  const attempts = new Map(),
    userAttempts = new Map();
  function clientIP(req) {
    const peer = req.socket.remoteAddress,
      proof = req.headers['x-nautica-proxy-token'];
    const verified =
      proxyToken.length >= 32 &&
      typeof proof === 'string' &&
      Buffer.byteLength(proof) === Buffer.byteLength(proxyToken) &&
      timingSafeEqual(Buffer.from(proof), Buffer.from(proxyToken));
    if (!verified && !trustedProxyIPs.includes(peer)) return peer;
    const forwarded = req.headers['x-forwarded-for']?.split(',').at(-1)?.trim();
    return forwarded && isIP(forwarded) ? forwarded : peer;
  }
  function userToken(req) {
    return (req.headers.cookie || '')
      .split(';')
      .map((value) => value.trim())
      .find((value) => value.startsWith('nautica_user='))
      ?.slice(13);
  }
  function userCookie(value, maxAge = 28800) {
    return `nautica_user=${value}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${maxAge}${production ? '; Secure' : ''}`;
  }
  async function throttle(req, category, identifier = '') {
    if (services.consumeLimits) return services.consumeLimits(category, clientIP(req), identifier);
    const now = Date.now();
    for (const [key, value] of userAttempts) if (value.until <= now) userAttempts.delete(key);
    if (userAttempts.size > 10000) throw new ApiError(429, 'Please try again later.');
    const keys = [
      category + ':ip:' + clientIP(req),
      ...(identifier ? [category + ':account:' + digest(identifier)] : []),
    ];
    for (const key of keys) {
      const value = userAttempts.get(key) || {
        count: 0,
        until: now + 900000,
      };
      if (
        value.count >=
        (category === 'forgot'
          ? key.includes(':account:')
            ? 3
            : 5
          : category === 'register'
            ? 10
            : 15)
      )
        throw new ApiError(429, 'Too many attempts. Try again after 15 minutes.');
      value.count++;
      userAttempts.set(key, value);
    }
  }
  function token(req) {
    return (req.headers.cookie || '')
      .split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith('nautica_admin='))
      ?.slice(14);
  }
  function mfaCookie(value, maxAge = 300) {
    return `nautica_admin_step=${value}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${maxAge}${production ? '; Secure' : ''}`;
  }
  function mfaToken(req) {
    return (req.headers.cookie || '')
      .split(';')
      .map((value) => value.trim())
      .find((value) => value.startsWith('nautica_admin_step='))
      ?.slice(19);
  }
  function cookie(value, maxAge = 28800) {
    return `nautica_admin=${value}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${maxAge}${production ? '; Secure' : ''}`;
  }
  const server = http.createServer(async (req, res) => {
    let activityId = null,
      responseEntityId = null;
    const identifyActor = async (actor) => {
      if (activityId) await services.activity.identify(activityId, actor);
    };
    res.once('finish', () => {
      if (activityId)
        services.activity
          .finish(activityId, res.statusCode, responseEntityId)
          .catch(() => console.error('ACTIVITY_REQUEST_COMPLETION_UNAVAILABLE'));
    });
    const language = req.headers['x-nautica-language'] === 'hi' ? 'hi' : 'en';
    const security = {
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self' https://checkout.razorpay.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.razorpay.com; font-src 'self'; connect-src 'self' https://*.razorpay.com; frame-src https://*.razorpay.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Referrer-Policy': 'no-referrer',
      ...(production
        ? {
            'Strict-Transport-Security': 'max-age=31536000',
          }
        : {}),
    };
    for (const [key, value] of Object.entries(security)) res.setHeader(key, value);
    const send = (status, data, headers = {}) => {
      responseEntityId =
        data?.booking?.id || data?.boat?.id || data?.user?.id || data?.refund?.id || null;
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        ...headers,
      });
      res.end(JSON.stringify(data));
    };
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/live' && ['GET', 'HEAD'].includes(req.method))
        return send(200, { ok: true });
      if (isDraining() && url.pathname.startsWith('/api/'))
        return send(
          503,
          { error: 'Service temporarily unavailable. Please try again.' },
          { Connection: 'close', 'Retry-After': '5' },
        );
      if (services.activity && activityRequest(req.method, url.pathname)) {
        await services.consumeLimits('activity-audit', clientIP(req));
        activityId = await services.activity.begin(req.method, url.pathname);
        if (activityId) res.setHeader('X-Request-ID', activityId);
      }
      if (url.pathname.startsWith('/api/')) {
        if (req.method === 'POST' && url.pathname === '/api/payments/razorpay/webhook') {
          const chunks = [];
          let size = 0;
          for await (const chunk of req) {
            chunks.push(chunk);
            size += chunk.length;
            if (size > 131072) throw new ApiError(413, 'Request is too large.');
          }
          if (!payments) throw new ApiError(503, 'Online booking is currently unavailable.');
          await payments.webhook(Buffer.concat(chunks), req.headers['x-razorpay-signature']);
          emailService?.kick();
          smsService?.kick();
          return send(200, {
            ok: true,
          });
        }
        if (req.method === 'POST') {
          const origin = req.headers.origin;
          const allowed =
            origin &&
            (origin === publicOrigin ||
              (!production && origin === `http://${req.headers.host}`) ||
              (!production && ['http://localhost:3000', 'http://127.0.0.1:3000'].includes(origin)));
          if (
            !allowed ||
            req.headers['x-nautica-request'] !== '1' ||
            !req.headers['content-type']?.startsWith('application/json')
          )
            throw new ApiError(403, 'Request origin could not be verified.');
        }
        const body = async (limit = 16384) => {
          let data = '';
          for await (const chunk of req) {
            data += chunk;
            if (Buffer.byteLength(data) > limit) throw new ApiError(413, 'Request is too large.');
          }
          try {
            return JSON.parse(data);
          } catch {
            throw new ApiError(400, 'Invalid JSON request.');
          }
        };
        const photoMatch = url.pathname.match(/^\/api\/boats\/(BT-[A-F0-9]{16})\/photo$/);
        if (req.method === 'GET' && photoMatch && services.fleet) {
          const bytes = await services.fleet.publicPhoto(photoMatch[1]);
          res.writeHead(200, {
            'Content-Type': 'image/jpeg',
            'Content-Length': bytes.length,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(bytes);
          return;
        }
        if (req.method === 'GET' && url.pathname === '/api/boats')
          return send(
            200,
            services.fleet
              ? await services.fleet.catalog()
              : {
                  boats: [],
                },
          );
        if (url.pathname === '/api/owner/application') {
          const user = await services.authenticateUser(userToken(req));
          await identifyActor('user:' + user.id);
          if (!services.ownerAccess)
            throw new ApiError(503, 'Boat owner access requires the online database.');
          if (req.method === 'GET') return send(200, await services.ownerAccess.status(user.id));
          if (req.method === 'POST') {
            await throttle(req, 'owner-application', user.id);
            return send(200, await services.ownerAccess.apply(user.id, await body()));
          }
        }
        if (req.method === 'GET' && url.pathname === '/api/owner/bookings') {
          const user = await services.authenticateUser(userToken(req));
          await identifyActor('user:' + user.id);
          if (!services.ownerAccess)
            throw new ApiError(503, 'Boat owner access requires the online database.');
          return send(
            200,
            await services.ownerAccess.bookings(user.id, Object.fromEntries(url.searchParams)),
          );
        }
        if (url.pathname.startsWith('/api/owner/verification')) {
          const user = await services.authenticateUser(userToken(req));
          await identifyActor('user:' + user.id);
          if (!services.ownerAccess)
            throw new ApiError(503, 'Boat owner access requires the online database.');
          await services.ownerAccess.requireApplicant(user.id);
          if (req.method === 'POST' && services.emailProof)
            await services.emailProof.require(user.id);
          return await verificationRequest({
            req,
            url,
            services,
            user,
            body,
            send,
            throttle,
            language,
          });
        }
        if (url.pathname.startsWith('/api/owner/boats')) {
          const user = await services.authenticateUser(userToken(req));
          await identifyActor('user:' + user.id);
          if (!services.ownerAccess)
            throw new ApiError(503, 'Boat owner access requires the online database.');
          await services.ownerAccess.requireRegistration(user.id);
          if (
            await fleetRequest({
              req,
              res,
              url,
              services,
              actor: {
                role: 'owner',
                id: user.id,
              },
              body,
              send,
              throttle,
              language,
            })
          )
            return;
        }
        if (
          ['GET', 'HEAD'].includes(req.method) &&
          ['/api/health', '/api/ready'].includes(url.pathname)
        ) {
          await services.health();
          return send(200, {
            ok: true,
          });
        }
        // Read-only recovery lookup: ownership and explicit projections apply even to pending attempts.
        if (req.method === 'GET' && url.pathname === '/api/payments/status') {
          const user = await services.authenticateUser(userToken(req));
          await identifyActor('user:' + user.id);
          await throttle(req, 'payment-status', user.id);
          if (!services.paymentStatus) throw new ApiError(503, 'Payment status is unavailable.');
          return send(
            200,
            await services.paymentStatus(url.searchParams.get('requestKey'), user, clock()),
          );
        }
        if (req.method === 'GET' && url.pathname === '/api/payments/config')
          return send(200, {
            cancellationPolicy: services.cancellations?.policy || activeRefundPolicy(),
            mode: paymentMode,
            enabled:
              paymentMode === 'demo' || (paymentMode === 'razorpay' && Boolean(payments?.enabled)),
          });
        if (
          req.method === 'POST' &&
          ['/api/payments/order', '/api/payments/verify'].includes(url.pathname)
        ) {
          const user = await services.authenticateUser(userToken(req));
          await identifyActor('user:' + user.id);
          if (paymentMode !== 'razorpay' || !payments?.enabled)
            throw new ApiError(503, 'Online booking is currently unavailable.');
          await throttle(req, 'checkout', user.id);
          const input = await body();
          if (!input || typeof input !== 'object')
            throw new ApiError(400, 'Invalid booking request.');
          if (url.pathname.endsWith('/order'))
            return send(
              201,
              await payments.order(
                {
                  ...input,
                  language,
                },
                user,
              ),
            );
          const booking = await payments.verify(input, user);
          emailService?.kick();
          smsService?.kick();
          return send(200, {
            booking: passView(booking),
          });
        }
        if (req.method === 'GET' && url.pathname === '/api/availability')
          return send(200, {
            ...(await services.availability(Object.fromEntries(url.searchParams))),
            mode,
          });
        if (req.method === 'POST' && url.pathname === '/api/bookings') {
          if (paymentMode !== 'demo' || production)
            throw new ApiError(503, 'Online booking is currently unavailable.');
          const user = await services.authenticateUser(userToken(req));
          await identifyActor('user:' + user.id);
          const input = await body();
          if (!input || typeof input !== 'object')
            throw new ApiError(400, 'Invalid booking request.');
          const booking = await services.createBooking(
            {
              ...input,
              email: user.email,
              language,
            },
            mode,
            user,
          );
          emailService?.kick();
          smsService?.kick();
          return send(201, {
            booking: passView(booking),
          });
        }
        if (req.method === 'POST' && url.pathname === '/api/user/forgot-password') {
          const input = await body();
          await throttle(
            req,
            'forgot',
            typeof input?.email === 'string' ? input.email.trim().toLowerCase().slice(0, 150) : '',
          );
          const settings = emailService?.status();
          const job = await services.requestPasswordReset(input, {
            enabled: settings?.passwordResetEnabled,
            siteOrigin: settings?.siteOrigin,
          });
          // Return the same response before SMTP completes, regardless of account existence.
          send(200, {
            message:
              'If this email is registered with us, you will receive a password reset link shortly. Check your inbox and spam folder.',
          });
          if (job)
            emailService.sendPasswordReset({
              ...job,
              language,
            });
          return;
        }
        if (req.method === 'POST' && url.pathname === '/api/user/reset-password') {
          await throttle(req, 'password-reset');
          await services.resetUserPassword(await body());
          return send(
            200,
            {
              ok: true,
              message: 'Password updated. Sign in with your new password.',
            },
            {
              'Set-Cookie': userCookie('', 0),
            },
          );
        }
        if (
          req.method === 'POST' &&
          ['/api/user/register', '/api/user/login'].includes(url.pathname)
        ) {
          const input = await body(),
            register = url.pathname.endsWith('/register');
          await throttle(
            req,
            register ? 'register' : 'login',
            typeof input?.email === 'string' ? input.email.trim().toLowerCase().slice(0, 150) : '',
          );
          const result = register
            ? await services.registerUser(input)
            : await services.loginUser(input);
          if (register && services.emailOtp && emailService?.sendVerification) {
            const settings = emailService.status();
            if (settings?.passwordResetEnabled)
              try {
                const job = await services.emailOtp.request(result.user.id, {
                  enabled: true,
                  siteOrigin: settings.siteOrigin,
                });
                if (job)
                  emailService.sendVerification({
                    ...job,
                    language,
                  });
              } catch {
                /* Account is valid; the signed-in customer can request another link. */
              }
          }
          return send(
            register ? 201 : 200,
            {
              user: result.user,
            },
            {
              'Set-Cookie': userCookie(result.token),
            },
          );
        }
        if (url.pathname.startsWith('/api/user/')) {
          const user = await services.authenticateUser(userToken(req));
          await identifyActor('user:' + user.id);
          if (
            req.method === 'POST' &&
            ['/api/user/email/request-code', '/api/user/email/verify-code'].includes(url.pathname)
          ) {
            const sending = url.pathname.endsWith('/request-code');
            await throttle(
              req,
              sending ? 'email-verification' : 'email-verification-check',
              user.id,
            );
            const input = await body();
            if (!services.emailOtp)
              throw new ApiError(
                503,
                'Verification email is temporarily unavailable. Please try again later.',
              );
            if (sending) {
              if (!emailService?.sendVerification)
                throw new ApiError(
                  503,
                  'Verification email is temporarily unavailable. Please try again later.',
                );
              const settings = emailService.status(),
                job = await services.emailOtp.request(user.id, {
                  enabled: settings.passwordResetEnabled,
                });
              send(200, {
                ok: true,
                resendAfter: 60,
                expiresIn: 600,
              });
              if (job)
                emailService.sendVerification({
                  ...job,
                  language,
                });
              return;
            }
            const result = await services.emailOtp.verify(user.id, input?.code);
            emailService?.kick();
            return send(200, result);
          }
          if (req.method === 'POST' && url.pathname === '/api/user/email/request') {
            await throttle(req, 'email-verification', user.id);
            if (!services.emailProof || !emailService?.sendVerification)
              throw new ApiError(
                503,
                'Verification email is temporarily unavailable. Please try again later.',
              );
            const settings = emailService.status(),
              job = await services.emailProof.request(user.id, {
                enabled: settings.passwordResetEnabled,
                siteOrigin: settings.siteOrigin,
              });
            send(200, {
              ok: true,
            });
            if (job)
              emailService.sendVerification({
                ...job,
                language,
              });
            return;
          }
          if (req.method === 'POST' && url.pathname === '/api/user/email/verify') {
            await throttle(req, 'email-verification-check', user.id);
            if (!services.emailProof) throw new ApiError(503, 'Verification is unavailable.');
            const input = await body();
            const result = await services.emailProof.verify(user.id, input?.token);
            emailService?.kick();
            return send(200, result);
          }
          const cancel = url.pathname.match(
            /^\/api\/user\/bookings\/(NTC-[A-F0-9]{12})\/cancellation$/,
          );
          if (req.method === 'POST' && cancel) {
            if (!services.cancellations)
              throw new ApiError(503, 'Cancellation service is unavailable.');
            await throttle(req, 'cancellation', user.id);
            const input = await body();
            const result = await services.cancellations[
              input?.action === 'withdraw' ? 'withdraw' : 'request'
            ](cancel[1], user, input);
            emailService?.kick();
            smsService?.kick();
            return send(200, {
              cancellation: result,
            });
          }
          if (req.method === 'GET' && url.pathname === '/api/user/next-journey')
            return send(200, {
              journey: services.nextJourney ? await services.nextJourney(user.id) : null,
            });
          if (req.method === 'GET' && url.pathname === '/api/user/session')
            return send(200, {
              user,
            });
          if (req.method === 'GET' && url.pathname === '/api/user/payments')
            return send(
              200,
              await services.userPayments(user.id, Object.fromEntries(url.searchParams)),
            );
          if (req.method === 'GET' && url.pathname === '/api/user/bookings')
            return send(
              200,
              await services.userBookings(user.id, Object.fromEntries(url.searchParams)),
            );
          const bookingMatch = url.pathname.match(/^\/api\/user\/bookings\/(NTC-[A-F0-9]{12})$/);
          if (req.method === 'GET' && bookingMatch)
            return send(200, {
              booking: await services.userBooking(user.id, bookingMatch[1]),
            });
          if (req.method === 'POST' && url.pathname === '/api/user/logout') {
            await services.logoutUser(userToken(req));
            return send(
              200,
              {
                ok: true,
              },
              {
                'Set-Cookie': userCookie('', 0),
              },
            );
          }
          if (req.method === 'POST' && url.pathname === '/api/user/password') {
            await throttle(req, 'password', user.id);
            await services.changeUserPassword(user.id, await body());
            return send(
              200,
              {
                ok: true,
              },
              {
                'Set-Cookie': userCookie('', 0),
              },
            );
          }
        }
        if (req.method === 'POST' && url.pathname === '/api/admin/login') {
          if (services.consumeLimits) await services.consumeLimits('admin-login', clientIP(req));
          const key = clientIP(req),
            now = Date.now();
          for (const [key, value] of attempts) if (now - value.since > 900000) attempts.delete(key);
          const attempt = attempts.get(key) || {
            since: now,
            count: 0,
          };
          if (attempt.count >= 5)
            throw new ApiError(429, 'Too many sign-in attempts. Try again after 15 minutes.');
          const input = await body();
          if (
            !input ||
            typeof input !== 'object' ||
            typeof input.username !== 'string' ||
            typeof input.password !== 'string' ||
            input.username.length > 80 ||
            input.password.length > 256
          )
            throw new ApiError(400, 'Invalid sign-in fields.');
          if (services.consumeLimits)
            await services.consumeLimits('admin-password', clientIP(req), input.username);
          try {
            const result = await services.loginAdmin(input.username, input.password);
            attempts.delete(key);
            if (result.mfaRequired) {
              if (token(req)) await services.logoutAdmin(token(req));
              return send(
                200,
                {
                  mfaRequired: true,
                  enrollmentRequired: result.enrollmentRequired,
                  viewId: result.viewId,
                  serverTime: result.serverTime,
                  expiresAt: result.expiresAt,
                },
                {
                  'Set-Cookie': [mfaCookie(result.challengeToken), cookie('', 0)],
                },
              );
            }
            return send(
              200,
              {
                username: result.username,
              },
              {
                'Set-Cookie': cookie(result.token),
              },
            );
          } catch (error) {
            if (error.status === 401) {
              attempt.count++;
              attempts.set(key, attempt);
            }
            throw error;
          }
        }
        if (
          req.method === 'POST' &&
          ['/api/admin/mfa/setup', '/api/admin/mfa/verify'].includes(url.pathname)
        ) {
          if (!services.mfa)
            throw new ApiError(503, 'Admin authentication is temporarily unavailable.');
          const step = mfaToken(req);
          await throttle(req, 'admin-mfa', await services.mfa.subject(step));
          if (url.pathname.endsWith('/setup')) return send(200, await services.mfa.setup(step));
          const result = await services.mfa.verify(step, await body());
          return send(
            200,
            {
              username: result.username,
              ...(result.recoveryCodes
                ? {
                    recoveryCodes: result.recoveryCodes,
                  }
                : {}),
            },
            {
              'Set-Cookie': [cookie(result.token), mfaCookie('', 0)],
            },
          );
        }
        if (url.pathname.startsWith('/api/admin/')) {
          const username = await services.authenticateAdmin(token(req));
          await identifyActor('admin:' + username);
          if (req.method === 'GET' && url.pathname === '/api/admin/activity-events')
            return send(
              200,
              await services.activity.list(Object.fromEntries(url.searchParams), {
                excludeRequestId: activityId,
              }),
            );
          if (req.method === 'GET' && url.pathname === '/api/admin/operations')
            return send(200, await services.ops.list(Object.fromEntries(url.searchParams)));
          if (req.method === 'POST' && url.pathname === '/api/admin/operations/delivery/retry') {
            await throttle(req, 'operations-admin', username);
            const result = await services.ops.retryDelivery(username);
            emailService?.kick();
            smsService?.kick();
            return send(200, result);
          }
          const retirement = url.pathname.match(
            /^\/api\/admin\/operations\/instances\/([a-zA-Z0-9_-]{1,60})\/retire$/,
          );
          if (req.method === 'POST' && retirement) {
            await throttle(req, 'operations-admin', username);
            return send(200, await services.ops.retire(retirement[1], username, await body()));
          }
          const incident = url.pathname.match(
            /^\/api\/admin\/operations\/([a-zA-Z0-9:_-]{1,100})\/(acknowledge|history)$/,
          );
          if (incident) {
            if (req.method === 'GET' && incident[2] === 'history')
              return send(200, await services.ops.history(incident[1]));
            if (req.method === 'POST' && incident[2] === 'acknowledge') {
              await throttle(req, 'operations-admin', username);
              return send(200, {
                alert: await services.ops.acknowledge(incident[1], username, await body()),
              });
            }
          }
          if (req.method === 'GET' && url.pathname === '/api/admin/security')
            return send(200, await services.mfa.status(username));
          if (req.method === 'POST' && url.pathname === '/api/admin/security/recovery') {
            await throttle(req, 'admin-mfa', username);
            return send(200, await services.mfa.rotate(username, await body()));
          }
          if (
            url.pathname.startsWith('/api/admin/fleet') &&
            (await fleetRequest({
              req,
              res,
              url,
              services,
              actor: {
                role: 'admin',
                id: username,
              },
              body,
              send,
              throttle,
              language,
            }))
          ) {
            if (req.method === 'POST') emailService?.kick();
            return;
          }
          const cancel = url.pathname.match(
            /^\/api\/admin\/bookings\/(NTC-[A-F0-9]{12})\/cancellation$/,
          );
          if (req.method === 'POST' && cancel) {
            if (!services.cancellations)
              throw new ApiError(503, 'Cancellation service is unavailable.');
            await throttle(req, 'cancellation-admin', username);
            const result = await services.cancellations.decide(cancel[1], username, await body());
            aftercare?.kick();
            emailService?.kick();
            smsService?.kick();
            return send(200, {
              cancellation: result,
            });
          }
          if (req.method === 'GET' && url.pathname === '/api/admin/refunds')
            return send(200, {
              ...(await services.cancellations.listRefunds(Object.fromEntries(url.searchParams))),
              providerConfigured: refunds?.gateway.enabled === true,
            });
          const refundAudit = url.pathname.match(
            /^\/api\/admin\/refunds\/(RF-[a-f0-9]{32})\/audit$/,
          );
          if (req.method === 'GET' && refundAudit)
            return send(200, await services.cancellations.auditForRefund(refundAudit[1]));
          const refundAction = url.pathname.match(
            /^\/api\/admin\/refunds\/(RF-[a-f0-9]{32})\/(reconcile|retry)$/,
          );
          if (req.method === 'POST' && refundAction) {
            if (!refunds) throw new ApiError(503, 'Refund service is unavailable.');
            await throttle(req, 'refund-admin', username);
            const result = await refunds[refundAction[2]](refundAction[1], username, await body());
            aftercare?.kick();
            return send(200, {
              refund: result,
            });
          }
          const failedPayment = url.pathname.match(
            /^\/api\/admin\/payments\/([a-zA-Z0-9_-]{1,100})\/refund$/,
          );
          if (req.method === 'POST' && failedPayment) {
            await throttle(req, 'refund-admin', username);
            const result = await services.cancellations.refundUnbooked(
              failedPayment[1],
              username,
              await body(),
            );
            aftercare?.kick();
            return send(200, {
              refund: result,
            });
          }
          if (req.method === 'POST' && url.pathname === '/api/admin/boarding/verify') {
            return send(200, await services.verifyBoarding(await body(), clock()));
          }
          if (req.method === 'GET' && url.pathname === '/api/admin/payment-attention')
            return send(200, {
              payments: (await payments?.attention()) || [],
            });
          if (req.method === 'GET' && url.pathname === '/api/admin/session')
            return send(200, {
              username,
            });
          if (req.method === 'GET' && url.pathname === '/api/admin/owner-applications')
            return send(200, await services.ownerAccess.list(Object.fromEntries(url.searchParams)));
          const ownerReview = url.pathname.match(
            /^\/api\/admin\/owner-applications\/([a-zA-Z0-9_-]{1,100})\/review$/,
          );
          if (req.method === 'POST' && ownerReview) {
            await throttle(req, 'owner-review', username);
            return send(
              200,
              await services.ownerAccess.review(ownerReview[1], username, await body()),
            );
          }
          if (req.method === 'GET' && url.pathname === '/api/admin/service-health') {
            if (!services.serviceHealth) throw new ApiError(503, 'Service health is unavailable.');
            return send(200, await services.serviceHealth.snapshot());
          }
          if (req.method === 'GET' && url.pathname === '/api/admin/activity')
            return send(200, await services.adminActivity());
          if (req.method === 'GET' && url.pathname === '/api/admin/payment-failures')
            return send(
              200,
              await services.adminPaymentFailures(Object.fromEntries(url.searchParams)),
            );
          if (req.method === 'GET' && url.pathname === '/api/admin/payment-records')
            return send(
              200,
              await services.adminPaymentRecords(Object.fromEntries(url.searchParams)),
            );
          if (req.method === 'GET' && url.pathname === '/api/admin/payments')
            return send(
              200,
              await services.adminReceivedPayments(Object.fromEntries(url.searchParams)),
            );
          if (req.method === 'GET' && url.pathname === '/api/admin/bookings') {
            const data = await services.adminBookings(Object.fromEntries(url.searchParams));
            return send(200, {
              ...data,
              paymentAttention: (await payments?.attention()) || [],
              bookings: await Promise.all(
                data.bookings.map(async (record) =>
                  bookingView(record, {
                    admin: true,
                    notifications: await services.notificationsFor(record.id),
                  }),
                ),
              ),
              emailService: emailServiceView(emailService),
              smsService: {
                configured: smsService?.status().configured === true,
              },
            });
          }
          const smsRetry = url.pathname.match(
            /^\/api\/admin\/bookings\/(NTC-[A-F0-9]{12})\/sms\/retry$/,
          );
          if (req.method === 'POST' && smsRetry) {
            if (!smsService?.status().configured)
              throw new ApiError(503, 'SMS service is unavailable.');
            if (!(await services.hasBooking(smsRetry[1])))
              throw new ApiError(404, 'Booking not found.');
            await smsService.retry(smsRetry[1]);
            return send(200, {
              ok: true,
            });
          }
          const retryMatch = url.pathname.match(
            /^\/api\/admin\/bookings\/(NTC-[A-F0-9]{12})\/emails\/retry$/,
          );
          if (req.method === 'POST' && retryMatch) {
            if (!emailService?.status().configured)
              throw new ApiError(503, 'Configure Gmail SMTP on the server before retrying email.');
            if (!(await services.hasBooking(retryMatch[1])))
              throw new ApiError(404, 'Booking not found.');
            await emailService.retry(retryMatch[1]);
            return send(200, {
              ok: true,
            });
          }
          if (req.method === 'POST' && url.pathname === '/api/admin/logout') {
            await services.logoutAdmin(token(req));
            return send(
              200,
              {
                ok: true,
              },
              {
                'Set-Cookie': cookie('', 0),
              },
            );
          }
        }
        throw new ApiError(404, 'Endpoint not found.');
      }
      if (!['GET', 'HEAD'].includes(req.method)) throw new ApiError(405, 'Method not allowed.');
      const base = resolve(projectRoot, 'dist'),
        path = resolve(base, '.' + decodeURIComponent(url.pathname));
      if (path !== base && !path.startsWith(base + sep)) throw new ApiError(404, 'Not found.');
      const filename = [
        '/owner',
        '/owner/',
        '/admin/operations',
        '/admin/operations/',
        '/admin/activity',
        '/admin/activity/',
        '/admin/health',
        '/admin/health/',
        '/admin/payments',
        '/admin/payments/',
        '/admin/owners',
        '/admin/owners/',
        '/admin/fleet',
        '/admin/fleet/',
        '/',
        '/admin',
        '/admin/',
        '/account',
        '/account/',
        '/verify-email',
        '/verify-email/',
        '/reset-password',
        '/reset-password/',
      ].includes(url.pathname)
        ? resolve(base, 'index.html')
        : path;
      let file;
      try {
        file = await readFile(filename);
      } catch {
        throw new ApiError(404, 'Page not found.');
      }
      const types = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.svg': 'image/svg+xml',
        '.woff2': 'font/woff2',
        '.woff': 'font/woff',
      };
      res.writeHead(200, {
        'Content-Type': types[extname(filename)] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': extname(filename) === '.html' ? 'no-cache' : 'public, max-age=3600',
      });
      res.end(req.method === 'HEAD' ? undefined : file);
    } catch (error) {
      if (!res.headersSent)
        send(
          error instanceof ApiError
            ? error.status
            : services.kind === 'mongodb' && error.name?.startsWith('Mongo')
              ? 503
              : 500,
          {
            error:
              !(error instanceof ApiError) || error.status >= 500
                ? 'Something went wrong. Please try again later.'
                : error.status === 403
                  ? 'This request could not be completed. Refresh the page and try again.'
                  : error.message,
            ...(error instanceof ApiError &&
            [401, 503].includes(error.status) &&
            [
              'FILE_SCAN_UNAVAILABLE',
              'FILE_SCAN_TIMEOUT',
              'ADMIN_AUTH_UNAVAILABLE',
              'ADMIN_MFA_RESTART',
            ].includes(error.details.publicCode)
              ? {
                  code: error.details.publicCode,
                }
              : {}),
            ...(error instanceof ApiError &&
            error.status === 429 &&
            Number.isInteger(error.details.retryAfter) &&
            error.details.retryAfter > 0 &&
            error.details.retryAfter <= 60
              ? {
                  retryAfter: error.details.retryAfter,
                }
              : {}),
            ...(error instanceof ApiError &&
            error.status === 409 &&
            Array.isArray(error.details.bookedSeats)
              ? {
                  bookedSeats: error.details.bookedSeats.filter(
                    (seat) => typeof seat === 'string' && /^\d{2}$/.test(seat),
                  ),
                }
              : {}),
          },
        );
    }
  });
  server.requestTimeout = 60000;
  return server;
}
