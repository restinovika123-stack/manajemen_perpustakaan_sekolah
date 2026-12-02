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
  VERSION: '0.2.0',
  // Naikkan jika kontrak API berubah tidak kompatibel. Frontend memeriksa nilai ini.
  API_VERSION: 1,
  SCHEMA_VERSION: 2,

  TIMEZONE: 'Asia/Jakarta',

  SESSION_HOURS: 8,
  SESSION_CACHE_SECONDS: 600,

  // PBKDF2-HMAC-SHA256. Disimpan per akun sehingga bisa dinaikkan tanpa merusak akun lama.
  PASSWORD_ITERATIONS: 1000,
  PASSWORD_MIN_LENGTH: 8,
  MAX_FAILED_LOGIN: 5,
  LOCK_MINUTES: 15,

  // URL Web App Pusat Lisensi milik penyedia aplikasi (berakhiran /exec).
  // Kosong = lisensi tidak diperiksa (untuk pengembangan / pemakaian sendiri).
  LICENSE_SERVER_URL: '',
  LICENSE_CHECK_HOURS: 12,        // cek ulang ke pusat setiap 12 jam
  LICENSE_RETRY_MINUTES: 30,      // jika pusat tidak terjangkau, coba lagi 30 menit kemudian
  LICENSE_GRACE_DAYS: 7,          // tetap boleh dipakai selama ini bila pusat tidak terjangkau

  // Alamat aplikasi web (frontend), mis. https://pustaka-sekolah.pages.dev — diisi saat build
  // dari build.config.json. Dipakai dialog "Pasang Otomatis" untuk tombol "Buka aplikasi".
  APP_URL: '',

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
