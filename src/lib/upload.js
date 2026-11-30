/** @file Bounded local file reading and upload requests; uncertain outcomes require refreshing boat details. */
import { request } from './api.js';
export const UPLOAD_TIMEOUT_MESSAGE =
  'Upload timed out. Reload boat details before trying again; the file may already be saved.';
export function readUpload(file, { timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    let done = false;
    const finish = (error, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      error ? reject(error) : resolve(value);
    };
    const timer = setTimeout(() => {
      finish(new Error('Reading the file timed out. Choose the file again.'));
      reader.abort();
    }, timeoutMs);
    reader.onload = () => {
      const value = reader.result;
      if (typeof value !== 'string' || !value.includes(','))
        return finish(new Error('Unable to read file.'));
      finish(null, value.slice(value.indexOf(',') + 1));
    };
    reader.onerror = () => finish(new Error('Unable to read file.'));
    reader.onabort = () => finish(new Error('File reading was cancelled. Choose the file again.'));
    try {
      reader.readAsDataURL(file);
    } catch {
      finish(new Error('Unable to read file.'));
    }
  });
}
export async function uploadRequest(path, body, { timeoutMs = 45000 } = {}) {
  let timer;
  const controller = new AbortController();
  try {
    return await Promise.race([
      request(path, { method: 'POST', body, signal: controller.signal }),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(UPLOAD_TIMEOUT_MESSAGE));
          controller.abort();
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
