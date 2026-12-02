/** Utilitas umum. Fungsi berakhiran '_' tidak dapat dipanggil dari luar (google.script.run). */

function AppError_(code, message, details) {
  var err = new Error(message);
  err.isAppError = true;
  err.code = code;
  err.details = details || null;
  return err;
}

var ERR = {
  BAD_REQUEST: 'BAD_REQUEST',
  VALIDATION: 'VALIDATION',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  PASSWORD_CHANGE_REQUIRED: 'PASSWORD_CHANGE_REQUIRED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  LOCKED: 'LOCKED',
  BUSY: 'BUSY',
  NOT_SETUP: 'NOT_SETUP',
  LICENSE_REQUIRED: 'LICENSE_REQUIRED',
  LICENSE_INACTIVE: 'LICENSE_INACTIVE',
  INTERNAL: 'INTERNAL'
};

function nowIso_() {
  return new Date().toISOString();
}

/** Tanggal hari ini (YYYY-MM-DD) menurut zona waktu sekolah. */
function todayLocal_() {
  return Utilities.formatDate(new Date(), APP.TIMEZONE, 'yyyy-MM-dd');
}

function addMinutesIso_(minutes) {
  return new Date(Date.now() + minutes * 60000).toISOString();
}

/** ID acak berawalan, mis. USR-3f9a1c0b7d2e. Tidak bergantung pada nomor baris. */
function newId_(prefix) {
  return prefix + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
}

function bytesToHex_(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] & 0xff;
    out += (b < 16 ? '0' : '') + b.toString(16);
  }
  return out;
}

function sha256Hex_(text) {
  return bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
}

/** Token acak ~244 bit (UUID v4 dihasilkan dari SecureRandom). */
function randomToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

/** Perbandingan string yang waktunya tidak bergantung pada posisi perbedaan. */
function constantTimeEquals_(a, b) {
  a = String(a);
  b = String(b);
  var diff = a.length ^ b.length;
  var len = Math.max(a.length, b.length);
  for (var i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** Password sementara yang mudah dibaca (tanpa karakter mirip seperti 0/O, 1/l). */
function generateTempPassword_() {
  var alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var hex = randomToken_();
  var out = '';
  for (var i = 0; i < 10; i++) {
    out += alphabet.charAt(parseInt(hex.substr(i * 2, 2), 16) % alphabet.length);
  }
  // Pastikan memenuhi aturan: ada huruf dan angka.
  return out.slice(0, 8) + String(parseInt(hex.substr(40, 2), 16) % 10) + String(parseInt(hex.substr(42, 2), 16) % 10);
}

// ---------- Validasi input ----------

function requireString_(payload, field, opts) {
  opts = opts || {};
  var value = payload == null ? undefined : payload[field];
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw AppError_(ERR.VALIDATION, 'Isian "' + (opts.label || field) + '" tidak valid.', { field: field });
  }
  value = String(value).trim();
  if (!value && !opts.optional) {
    throw AppError_(ERR.VALIDATION, 'Isian "' + (opts.label || field) + '" wajib diisi.', { field: field });
  }
  var max = opts.max || 500;
  if (value.length > max) {
    throw AppError_(ERR.VALIDATION, 'Isian "' + (opts.label || field) + '" maksimal ' + max + ' karakter.', { field: field });
  }
  if (value && opts.pattern && !opts.pattern.test(value)) {
    throw AppError_(ERR.VALIDATION, opts.patternMessage || ('Format "' + (opts.label || field) + '" tidak valid.'), { field: field });
  }
  if (value && opts.oneOf && opts.oneOf.indexOf(value) < 0) {
    throw AppError_(ERR.VALIDATION, 'Pilihan "' + (opts.label || field) + '" tidak valid.', { field: field });
  }
  return value;
}

function optionalString_(payload, field, opts) {
  opts = opts || {};
  opts.optional = true;
  return requireString_(payload, field, opts);
}

/** Hapus kunci sensitif sebelum data masuk ke log. */
function sanitizeForLog_(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  var out = Array.isArray(obj) ? [] : {};
  Object.keys(obj).forEach(function (k) {
    if (/password|token|hash|salt|pepper/i.test(k)) {
      out[k] = '[disembunyikan]';
    } else {
      out[k] = sanitizeForLog_(obj[k]);
    }
  });
  return out;
}
