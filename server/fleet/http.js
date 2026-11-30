/** @file Compatibility HTTP helper; production handlers live in server/http. */
import { fleetRequest as handle } from '../http/fleet-controller.js';
export function fleetRequest(options) {
  return handle({ ...options, services: options.services || options.repo });
}
