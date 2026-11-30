/** @file Compatibility HTTP helper; production handlers live in server/http. */
import { verificationRequest as handle } from '../http/verification-controller.js';
export function verificationRequest(options) {
  return handle({ ...options, services: options.services || options.repo });
}
