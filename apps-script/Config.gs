/**
 * @OnlyCurrentDoc
 * (Anotasi di atas membatasi izin script hanya ke spreadsheet ini, bukan seluruh Google Drive.)
 */

/**
 * Konfigurasi aplikasi (backend).
 *
 * Satu spreadsheet = satu sekolah. Script ini terikat (bound) ke spreadsheet
 * template yang disalin oleh setiap sekolah, lalu di-deploy sebagai Web App
 * oleh akun Google sekolah tersebut.
 */
var APP = {
  NAME: 'Pustaka Sekolah',
  VERSION: '0.1.0',
  // Naikkan jika kontrak API berubah tidak kompatibel. Frontend memeriksa nilai ini.
  API_VERSION: 1,
  SCHEMA_VERSION: 1,

  TIMEZONE: 'Asia/Jakarta',

  SESSION_HOURS: 8,
  SESSION_CACHE_SECONDS: 600,

  // PBKDF2-HMAC-SHA256. Disimpan per akun sehingga bisa dinaikkan tanpa merusak akun lama.
  PASSWORD_ITERATIONS: 1000,
  PASSWORD_MIN_LENGTH: 8,
  MAX_FAILED_LOGIN: 5,
  LOCK_MINUTES: 15,

  MAX_REQUEST_BYTES: 1024 * 1024,
  LOCK_WAIT_MS: 20000,
  IDEMPOTENCY_TTL_SECONDS: 600
};

var ROLES = {
  ADMIN: 'admin',     // petugas utama: juga mengelola akun petugas lain
  PETUGAS: 'petugas'
};

var STATUS_AKUN = {
  AKTIF: 'aktif',
  NONAKTIF: 'nonaktif'
};
