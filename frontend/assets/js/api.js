// Klien API: semua permintaan ke Web App Apps Script milik sekolah.
// Body dikirim sebagai text/plain agar browser tidak mengirim CORS preflight
// (Apps Script tidak menangani OPTIONS). Respons Apps Script mengizinkan origin mana pun.
import { CONFIG } from './config.js';
import { store } from './store.js';

const API_URL_PATTERN = /^https:\/\/script\.google\.com\/(macros|a\/macros\/[A-Za-z0-9.-]+)\/s\/[A-Za-z0-9_-]{20,}\/exec$/;

export class ApiError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details || null;
  }
}

export function normalizeApiUrl(input) {
  return String(input || '').trim().replace(/\/dev$/, '/exec').replace(/\?.*$/, '');
}

// Hanya untuk pengembangan lokal (tools/dev-server.mjs): backend tiruan di localhost.
const DEV_URL_PATTERN = /^http:\/\/(localhost|127\.0\.0\.1):\d+\/mock(-pusat)?\/exec$/;
const IS_LOCAL_DEV = ['localhost', '127.0.0.1'].includes(location.hostname);

export function isValidApiUrl(url) {
  return API_URL_PATTERN.test(url) || (IS_LOCAL_DEV && DEV_URL_PATTERN.test(url));
}

export function newRequestId() {
  return crypto.randomUUID().replace(/-/g, '');
}

const listeners = new Set();
/** Dipanggil saat sesi berakhir / perlu ganti password (untuk diarahkan ulang oleh app). */
export function onAuthProblem(fn) {
  listeners.add(fn);
}

export async function api(action, payload = {}, opts = {}) {
  const url = opts.url || store.getApiUrl();
  if (!url) throw new ApiError('NO_API_URL', 'Perangkat ini belum terhubung ke sekolah.');
  const token = opts.token !== undefined ? opts.token : store.getToken();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs || CONFIG.REQUEST_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, payload, token: token || undefined, requestId: opts.requestId }),
      redirect: 'follow',
      credentials: 'omit',
      signal: controller.signal,
    });
  } catch (e) {
    if (e.name === 'AbortError') {
      throw new ApiError('TIMEOUT', 'Server terlalu lama merespons. Periksa koneksi internet lalu coba lagi.');
    }
    throw new ApiError(
      'NETWORK',
      navigator.onLine
        ? 'Tidak dapat terhubung ke server sekolah. Pastikan URL Web App benar dan akses deployment diatur ke "Anyone".'
        : 'Perangkat sedang offline. Periksa koneksi internet.'
    );
  } finally {
    clearTimeout(timer);
  }

  let json;
  try {
    json = await res.json();
  } catch {
    throw new ApiError('BAD_RESPONSE', 'Respons server tidak dikenali. Pastikan URL yang dipakai adalah URL Web App (berakhiran /exec).');
  }
  if (!json || typeof json.ok !== 'boolean') {
    throw new ApiError('BAD_RESPONSE', 'Respons server tidak dikenali.');
  }
  if (!json.ok) {
    const err = new ApiError(json.error?.code || 'UNKNOWN', json.error?.message || 'Terjadi kesalahan.', json.error?.details);
    if (err.code === 'UNAUTHENTICATED' || err.code === 'PASSWORD_CHANGE_REQUIRED') {
      if (token) listeners.forEach((fn) => fn(err));
    }
    throw err;
  }
  return json.data;
}
