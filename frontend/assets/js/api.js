// Klien API: semua permintaan ke Web App Apps Script milik sekolah.
// Body dikirim sebagai text/plain agar browser tidak mengirim CORS preflight
// (Apps Script tidak menangani OPTIONS). Respons Apps Script mengizinkan origin mana pun.
import { CONFIG } from './config.js';
import { store, IS_DEMO, DEMO_API_URL } from './store.js';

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

// ---- Cache baca sementara (di memori tab) ----
// Data master jarang berubah tetapi diminta oleh banyak halaman. Hasilnya
// disimpan sebentar; setiap aksi tulis (ber-requestId) atau aksi auth.*
// mengosongkan seluruh cache sehingga data yang baru disimpan langsung tampil.
const CACHE_TTL_MS = {
  'master.options': 5 * 60000,
  'settings.get': 5 * 60000,
  'system.info': 2 * 60000,
  'kategori.list': 5 * 60000,
  'jenisKoleksi.list': 5 * 60000,
  'tahun.list': 5 * 60000,
  'kelas.list': 5 * 60000,
  'holidays.list': 5 * 60000,
};
const cache = new Map();    // key → { at, data }
const inflight = new Map(); // key → Promise (permintaan baca identik digabung)

// ---- Status penyimpanan (untuk indikator "Menyimpan…" / "Tersimpan") ----
const saveListeners = new Set();
let saveSeq = 0;
/** fn({ type: 'start' | 'done' | 'error', id, action, error }) */
export function onSaveStatus(fn) {
  saveListeners.add(fn);
  return () => saveListeners.delete(fn);
}
function emitSave(ev) {
  saveListeners.forEach((fn) => { try { fn(ev); } catch { /* abaikan */ } });
}

export function clearApiCache() {
  cache.clear();
}

/**
 * Laporan yang periodenya sudah ditutup buku membawa `tutupBuku` dari server: tampilkan
 * keterangan di bawah judul halaman. Laporan lain (punya `dari`) menghapus keterangan lama.
 */
function noteClosing(data) {
  if (typeof document === 'undefined' || !data || typeof data !== 'object' || !('dari' in data || 'tutupBuku' in data)) return data;
  const page = document.querySelector('#main .page');
  if (!page) return data;
  page.querySelector('.closing-notice')?.remove();
  if (data.tutupBuku) {
    const el = document.createElement('div');
    el.className = 'alert alert-info closing-notice';
    el.setAttribute('role', 'note');
    const b = document.createElement('b');
    b.textContent = 'Periode sudah ditutup buku. ';
    el.append(b, document.createTextNode(String(data.tutupBuku.pesan || '')));
    const head = page.querySelector('.page-head');
    if (head) head.after(el); else page.prepend(el);
  }
  return data;
}

export async function api(action, payload = {}, opts = {}) {
  const url = opts.url || store.getApiUrl();
  if (!url) throw new ApiError('NO_API_URL', 'Perangkat ini belum terhubung ke sekolah.');
  const token = opts.token !== undefined ? opts.token : store.getToken();

  const isWrite = !!opts.requestId || action.startsWith('auth.');
  if (isWrite) {
    clearApiCache();
    if (!opts.requestId || opts.silent) return send(url, token, action, payload, opts);
    const id = ++saveSeq;
    emitSave({ type: 'start', id, action });
    try {
      const data = await send(url, token, action, payload, opts);
      emitSave({ type: 'done', id, action });
      return data;
    } catch (err) {
      emitSave({ type: 'error', id, action, error: err });
      throw err;
    }
  }
  const key = JSON.stringify([url, token || '', action, payload]);
  const ttl = CACHE_TTL_MS[action];
  if (ttl && !opts.fresh) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return structuredClone(hit.data);
  }
  if (inflight.has(key)) return structuredClone(await inflight.get(key));
  const p = send(url, token, action, payload, opts);
  inflight.set(key, p);
  try {
    const data = await p;
    if (ttl) cache.set(key, { at: Date.now(), data });
    return structuredClone(data);
  } finally {
    inflight.delete(key);
  }
}

async function send(url, token, action, payload, opts) {
  if (IS_DEMO && url === DEMO_API_URL) return sendDemo(token, action, payload, opts);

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
  return noteClosing(json.data);
}

/** Mode demo: backend sekolah yang asli dijalankan di browser dengan data dummy. */
async function sendDemo(token, action, payload, opts) {
  const { demoCall } = await import('./demo/backend.js');
  const json = await demoCall(JSON.stringify({ action, payload, token: token || undefined, requestId: opts.requestId }));
  if (!json.ok) {
    const err = new ApiError(json.error?.code || 'UNKNOWN', json.error?.message || 'Terjadi kesalahan.', json.error?.details);
    if ((err.code === 'UNAUTHENTICATED' || err.code === 'PASSWORD_CHANGE_REQUIRED') && token) listeners.forEach((fn) => fn(err));
    throw err;
  }
  return noteClosing(json.data);
}
