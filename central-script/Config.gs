/**
 * @OnlyCurrentDoc
 * (Script Pusat hanya mengakses spreadsheet Pusat Lisensi ini.)
 */

/**
 * Konfigurasi PUSAT LISENSI — milik penyedia aplikasi (super admin).
 * Spreadsheet ini menyimpan daftar lisensi sekolah. Data perpustakaan sekolah
 * tidak pernah dikirim ke sini.
 */
var APP = {
  NAME: 'Pusat Lisensi Pustaka Sekolah',
  VERSION: '0.2.0',
  API_VERSION: 1,
  SCHEMA_VERSION: 1,

  TIMEZONE: 'Asia/Jakarta',

  SESSION_HOURS: 8,
  SESSION_CACHE_SECONDS: 600,

  PASSWORD_ITERATIONS: 1000,
  PASSWORD_MIN_LENGTH: 10,
  MAX_FAILED_LOGIN: 5,
  LOCK_MINUTES: 15,

  MAX_REQUEST_BYTES: 256 * 1024,
  LOCK_WAIT_MS: 20000,
  IDEMPOTENCY_TTL_SECONDS: 600
};

var ROLES = {
  ADMIN: 'superadmin',   // kelola lisensi + akun pusat
  PETUGAS: 'operator'    // kelola lisensi saja
};

var STATUS_AKUN = {
  AKTIF: 'aktif',
  NONAKTIF: 'nonaktif'
};
