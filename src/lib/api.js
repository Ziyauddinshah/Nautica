/** @file Same-origin browser API client with safe response handling and language selection. */
export class ApiError extends Error {
  constructor(message, status, data = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}
export async function request(path, { method = 'GET', body, signal } = {}) {
  let response;
  let language = 'en';
  try {
    language = localStorage.getItem('nautica.language') === 'hi' ? 'hi' : 'en';
  } catch {}

  try {
    response = await fetch(path, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      signal: signal || AbortSignal.timeout(15000),
      headers: {
        'X-Nautica-Language': language,
        ...(body ? { 'Content-Type': 'application/json', 'X-Nautica-Request': '1' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('Unable to connect. Check your connection and try again.', 0);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError('Something went wrong. Please try again later.', response.status);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new ApiError('Something went wrong. Please try again later.', response.status);
  if (!response.ok)
    throw new ApiError(
      response.status === 401 && data.code === 'ADMIN_MFA_RESTART'
        ? 'This admin sign-in expired, reached its attempt limit or changed in another tab. Start sign in again.'
        : response.status === 503 && data.code === 'ADMIN_AUTH_UNAVAILABLE'
          ? 'Admin sign-in is temporarily unavailable. Contact the system administrator.'
          : response.status === 503 && data.code === 'FILE_SCAN_UNAVAILABLE'
            ? 'File safety scanning is unavailable. The file remains quarantined. Please try later or contact support.'
            : response.status === 503 && data.code === 'FILE_SCAN_TIMEOUT'
              ? 'File safety scanning timed out. The file remains quarantined. Please try again later.'
              : response.status >= 500 &&
                  ![
                    'Password safety checking is temporarily unavailable. Please try again later.',
                    'Verification email is temporarily unavailable. Please try again later.',
                    'Sign-in is busy. Please try again shortly.',
                  ].includes(data.error)
                ? 'Something went wrong. Please try again later.'
                : typeof data.error === 'string'
                  ? data.error
                  : 'This request could not be completed. Please try again.',
      response.status,
      {
        ...(response.status === 401 && data.code === 'ADMIN_MFA_RESTART'
          ? { restartSignIn: true }
          : {}),
        ...(response.status === 429 &&
        Number.isInteger(data.retryAfter) &&
        data.retryAfter > 0 &&
        data.retryAfter <= 60
          ? { retryAfter: data.retryAfter }
          : {}),
        ...(Array.isArray(data.bookedSeats)
          ? {
              bookedSeats: data.bookedSeats.filter(
                (seat) => typeof seat === 'string' && /^\d{2}$/.test(seat),
              ),
            }
          : {}),
      },
    );
  return data;
}
export const getAvailability = (trip, signal) =>
  request(
    '/api/availability?' +
      new URLSearchParams({ boatId: trip.boatId, date: trip.date, slot: trip.slot }),
    { signal },
  );
export const bookSeats = async (body) =>
  (await request('/api/bookings', { method: 'POST', body })).booking;
