/**
 * Pustaka Sekolah — Pusat Lisensi (khusus penyedia aplikasi) v0.3.0
 * File gabungan hasil build (tools/build-gs.mjs). Jangan diedit langsung;
 * ubah sumbernya di repositori lalu build ulang.
 *
 * Cara pasang: spreadsheet baru milik penyedia → Ekstensi → Apps Script → tempel file ini →
 * Simpan → muat ulang → menu "Pusat Lisensi" → "1. Siapkan Pusat" → Deploy Web App.
 */

// ============================================================
// central-script/Config.gs
// ============================================================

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
  VERSION: '0.3.0',
  API_VERSION: 1,
  SCHEMA_VERSION: 2,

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

// ============================================================
// apps-script/Auth.gs
// ============================================================

/**
 * Autentikasi dan sesi.
 *
 * Password: PBKDF2-HMAC-SHA256 (salt acak per akun + pepper di Script Properties).
 * Sesi: token acak dikirim ke frontend; yang disimpan di sheet hanya SHA-256 token.
 */

var PEPPER_PROPERTY = 'PASSWORD_PEPPER';

function getPepper_() {
  var props = PropertiesService.getScriptProperties();
  var pepper = props.getProperty(PEPPER_PROPERTY);
  if (!pepper) {
    pepper = randomToken_();
    props.setProperty(PEPPER_PROPERTY, pepper);
  }
  return pepper;
}

function utf8Bytes_(text) {
  return Utilities.newBlob(String(text)).getBytes();
}

/** PBKDF2-HMAC-SHA256, satu blok (32 byte). Salt efektif = salt + pepper. */
function pbkdf2Sha256Hex_(password, salt, iterations) {
  var key = utf8Bytes_(password);
  var msg = utf8Bytes_(salt).concat([0, 0, 0, 1]);
  var u = Utilities.computeHmacSha256Signature(msg, key);
  var t = u.slice();
  for (var i = 1; i < iterations; i++) {
    u = Utilities.computeHmacSha256Signature(u, key);
    for (var j = 0; j < t.length; j++) t[j] ^= u[j];
  }
  return bytesToHex_(t);
}

function hashPassword_(password, salt, iterations) {
  return pbkdf2Sha256Hex_(password, salt + getPepper_(), iterations);
}

function makePasswordRecord_(password) {
  var salt = randomToken_().slice(0, 32);
  var iterations = APP.PASSWORD_ITERATIONS;
  return { passwordHash: hashPassword_(password, salt, iterations), salt: salt, iterations: iterations };
}

function validateNewPassword_(password) {
  if (typeof password !== 'string' || password.length < APP.PASSWORD_MIN_LENGTH) {
    throw AppError_(ERR.VALIDATION, 'Password minimal ' + APP.PASSWORD_MIN_LENGTH + ' karakter.', { field: 'newPassword' });
  }
  if (password.length > 128) {
    throw AppError_(ERR.VALIDATION, 'Password terlalu panjang (maksimal 128 karakter).', { field: 'newPassword' });
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw AppError_(ERR.VALIDATION, 'Password harus mengandung huruf dan angka.', { field: 'newPassword' });
  }
}

function normalizeUsername_(username) {
  return String(username || '').trim().toLowerCase();
}

function publicUser_(u) {
  return {
    userId: u.userId,
    username: u.username,
    nama: u.nama,
    role: u.role,
    status: u.status,
    mustChangePassword: !!u.mustChangePassword,
    lastLoginAt: u.lastLoginAt || ''
  };
}

// ---------- Handler ----------

function authLogin_(payload, ctx) {
  var username = normalizeUsername_(requireString_(payload, 'username', { label: 'Username', max: 64 }));
  var password = payload && typeof payload.password === 'string' ? payload.password : '';
  if (!password) throw AppError_(ERR.VALIDATION, 'Password wajib diisi.', { field: 'password' });
  if (password.length > 128) throw AppError_(ERR.VALIDATION, 'Username atau password salah.');

  var users = Table_('USERS');
  var user = users.findOne('username', username);
  var genericError = AppError_(ERR.UNAUTHENTICATED, 'Username atau password salah.');

  if (!user) {
    // Samakan waktu respons dengan akun yang ada agar username tidak mudah ditebak.
    hashPassword_(password, 'dummy-salt', APP.PASSWORD_ITERATIONS);
    throw genericError;
  }
  if (user.status !== STATUS_AKUN.AKTIF) {
    throw AppError_(ERR.FORBIDDEN, 'Akun tidak aktif. Hubungi admin perpustakaan sekolah.');
  }
  if (user.lockedUntil && user.lockedUntil > nowIso_()) {
    throw AppError_(ERR.LOCKED, 'Akun dikunci sementara karena terlalu banyak percobaan gagal. Coba lagi setelah ' + APP.LOCK_MINUTES + ' menit.');
  }

  var hash = hashPassword_(password, user.salt, user.iterations || APP.PASSWORD_ITERATIONS);
  if (!constantTimeEquals_(hash, user.passwordHash)) {
    var failed = (user.failedAttempts || 0) + 1;
    var patch = { failedAttempts: failed };
    if (failed >= APP.MAX_FAILED_LOGIN) {
      patch.failedAttempts = 0;
      patch.lockedUntil = addMinutesIso_(APP.LOCK_MINUTES);
      logActivity_({ user: user }, 'auth.locked', 'USERS', user.userId, 'Akun dikunci sementara setelah ' + failed + ' kali gagal login');
    }
    users.update(user._row, patch);
    throw genericError;
  }

  var now = nowIso_();
  users.update(user._row, { failedAttempts: 0, lockedUntil: '', lastLoginAt: now });

  var session = createSession_(user, payload.userAgent);
  logActivity_({ user: user }, 'auth.login', 'USERS', user.userId, 'Login berhasil');

  user.lastLoginAt = now;
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    user: publicUser_(user),
    mustChangePassword: !!user.mustChangePassword
  };
}

function createSession_(user, userAgent) {
  var token = randomToken_();
  var tokenHash = sha256Hex_(token);
  var now = nowIso_();
  var expiresAt = addMinutesIso_(APP.SESSION_HOURS * 60);
  var row = {
    sessionId: newId_('SES'),
    tokenHash: tokenHash,
    userId: user.userId,
    createdAt: now,
    expiresAt: expiresAt,
    lastSeenAt: now,
    revokedAt: '',
    userAgent: String(userAgent || '').slice(0, 200)
  };
  Table_('SESSIONS').insert(row);
  cacheSession_(tokenHash, row);
  return { token: token, expiresAt: expiresAt, sessionId: row.sessionId };
}

function cacheSession_(tokenHash, row) {
  CacheService.getScriptCache().put('sess:' + tokenHash, JSON.stringify({
    sessionId: row.sessionId, userId: row.userId, expiresAt: row.expiresAt, revokedAt: row.revokedAt || ''
  }), APP.SESSION_CACHE_SECONDS);
}

/**
 * Validasi token dan kembalikan konteks { user, session }.
 * Dipanggil router untuk setiap route non-publik.
 */
function requireSession_(token, route) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
    throw AppError_(ERR.UNAUTHENTICATED, 'Sesi tidak valid. Silakan login kembali.');
  }
  var tokenHash = sha256Hex_(token);
  var cache = CacheService.getScriptCache();
  var cached = cache.get('sess:' + tokenHash);
  var session = cached ? JSON.parse(cached) : null;

  if (!session) {
    var row = Table_('SESSIONS').findOne('tokenHash', tokenHash);
    if (!row) throw AppError_(ERR.UNAUTHENTICATED, 'Sesi tidak ditemukan. Silakan login kembali.');
    session = { sessionId: row.sessionId, userId: row.userId, expiresAt: row.expiresAt, revokedAt: row.revokedAt || '' };
    cacheSession_(tokenHash, session);
  }
  if (session.revokedAt) throw AppError_(ERR.UNAUTHENTICATED, 'Sesi sudah berakhir. Silakan login kembali.');
  if (session.expiresAt <= nowIso_()) throw AppError_(ERR.UNAUTHENTICATED, 'Sesi kedaluwarsa. Silakan login kembali.');

  var user = Table_('USERS').findOne('userId', session.userId);
  if (!user || user.status !== STATUS_AKUN.AKTIF) {
    throw AppError_(ERR.UNAUTHENTICATED, 'Akun tidak aktif. Silakan hubungi admin perpustakaan.');
  }
  if (user.mustChangePassword && !(route && route.allowWhenPasswordChangeRequired)) {
    throw AppError_(ERR.PASSWORD_CHANGE_REQUIRED, 'Anda harus mengganti password sementara terlebih dahulu.');
  }
  session.tokenHash = tokenHash;
  return { user: user, session: session };
}

function revokeSessionByHash_(tokenHash) {
  var sessions = Table_('SESSIONS');
  var rowNumber = sessions.findRowNumber('tokenHash', tokenHash);
  if (rowNumber) sessions.update(rowNumber, { revokedAt: nowIso_() });
  CacheService.getScriptCache().remove('sess:' + tokenHash);
}

/** Cabut semua sesi aktif milik user, kecuali tokenHash yang dikecualikan. */
function revokeUserSessions_(userId, exceptTokenHash) {
  var sessions = Table_('SESSIONS');
  var cache = CacheService.getScriptCache();
  var now = nowIso_();
  sessions.all().forEach(function (s) {
    if (s.userId !== userId || s.revokedAt || s.tokenHash === exceptTokenHash) return;
    sessions.update(s._row, { revokedAt: now });
    cache.remove('sess:' + s.tokenHash);
  });
}

function authLogout_(payload, ctx) {
  revokeSessionByHash_(ctx.session.tokenHash);
  logActivity_(ctx, 'auth.logout', 'USERS', ctx.user.userId, 'Logout');
  return { loggedOut: true };
}

function authMe_(payload, ctx) {
  return { user: publicUser_(ctx.user), expiresAt: ctx.session.expiresAt };
}

function authChangePassword_(payload, ctx) {
  var oldPassword = payload && typeof payload.oldPassword === 'string' ? payload.oldPassword : '';
  var newPassword = payload ? payload.newPassword : '';
  var user = ctx.user;

  var oldHash = hashPassword_(oldPassword, user.salt, user.iterations || APP.PASSWORD_ITERATIONS);
  if (!constantTimeEquals_(oldHash, user.passwordHash)) {
    throw AppError_(ERR.VALIDATION, 'Password lama salah.', { field: 'oldPassword' });
  }
  validateNewPassword_(newPassword);
  if (newPassword === oldPassword) {
    throw AppError_(ERR.VALIDATION, 'Password baru harus berbeda dari password lama.', { field: 'newPassword' });
  }

  var rec = makePasswordRecord_(newPassword);
  Table_('USERS').update(user._row, {
    passwordHash: rec.passwordHash, salt: rec.salt, iterations: rec.iterations,
    mustChangePassword: false, updatedAt: nowIso_(), updatedBy: user.userId
  });
  revokeUserSessions_(user.userId, ctx.session.tokenHash);
  logActivity_(ctx, 'auth.changePassword', 'USERS', user.userId, 'Password diganti; sesi lain dicabut');
  user.mustChangePassword = false;
  return { user: publicUser_(user) };
}

function authLogoutAll_(payload, ctx) {
  revokeUserSessions_(ctx.user.userId, ctx.session.tokenHash);
  logActivity_(ctx, 'auth.logoutAll', 'USERS', ctx.user.userId, 'Semua sesi lain dicabut');
  return { done: true };
}

/** Reset oleh pemilik spreadsheet (lewat menu). Mengaktifkan akun dan membuka kunci. */
function resetPasswordByOwner_(username) {
  var users = Table_('USERS');
  var user = users.findOne('username', username);
  if (!user) throw new Error('Username "' + username + '" tidak ditemukan di sheet USERS.');
  var temp = generateTempPassword_();
  var rec = makePasswordRecord_(temp);
  users.update(user._row, {
    passwordHash: rec.passwordHash, salt: rec.salt, iterations: rec.iterations,
    mustChangePassword: true, failedAttempts: 0, lockedUntil: '', status: STATUS_AKUN.AKTIF,
    updatedAt: nowIso_(), updatedBy: 'pemilik-spreadsheet'
  });
  revokeUserSessions_(user.userId);
  logActivity_({ systemActor: 'pemilik-spreadsheet' }, 'users.resetPassword', 'USERS', user.userId,
    'Reset password ' + username + ' melalui menu spreadsheet');
  return temp;
}

/** Hapus baris sesi yang sudah kedaluwarsa/dicabut lebih dari 7 hari. Dijalankan trigger harian. */
function cleanupSessions() {
  withLock_(function () {
    var sessions = Table_('SESSIONS');
    var cutoff = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    var rows = sessions.all().filter(function (s) {
      return (s.revokedAt && s.revokedAt < cutoff) || (s.expiresAt && s.expiresAt < cutoff);
    });
    // Hapus dari bawah agar nomor baris di atasnya tidak bergeser.
    rows.sort(function (a, b) { return b._row - a._row; }).forEach(function (s) {
      sessions.deleteRow(s._row);
    });
  });
}

// ============================================================
// apps-script/Db.gs
// ============================================================

/**
 * Lapisan akses data Google Sheets.
 *
 * - Kolom dipetakan dari baris header (baris 1), sehingga urutan kolom bebas.
 * - Nilai dikonversi sesuai tipe di SCHEMA saat dibaca dan ditulis.
 * - Baca/tulis memakai operasi batch (getValues/setValues). Isi sheet dibaca
 *   paling banyak sekali per eksekusi, lalu dilayani dari memori.
 * - Penulisan yang mengubah stok/status harus dibungkus withLock_() (router
 *   melakukannya otomatis untuk route bertanda lock: true).
 */

var DB_CACHE_ = {}; // tabel (header + salinan isi) per eksekusi

/** Tabel yang hanya ditambah barisnya dan bisa sangat besar: isinya tidak dibaca utuh. */
// Tabel yang terus bertambah (log, kunjungan): saat dibuka hanya header yang dibaca.
// Isi dibaca bila perlu (all/find) atau sebagian dari bawah (recent) — menambah baris
// tidak lagi membaca seluruh sheet.
var APPEND_ONLY_TABLES_ = { LOG_AKTIVITAS: true, KUNJUNGAN: true };
var RECENT_CHUNK_ = 500;

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet_(name) {
  var sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) {
    throw AppError_(ERR.NOT_SETUP, 'Sheet "' + name + '" belum ada. Jalankan menu Setup pada spreadsheet.');
  }
  return sheet;
}

function Table_(name) {
  if (DB_CACHE_[name]) return DB_CACHE_[name];
  var specs = getTableSpec_(name);
  var typeByName = {};
  specs.forEach(function (s) { typeByName[s.name] = s.type; });

  var sheet = getSheet_(name);
  // Tabel yang hanya ditambah (log) cukup dibaca header-nya; tabel lain dibaca
  // utuh sekali (header + isi) dalam satu panggilan.
  var snap = null;      // array baris (tanpa header), indeks 0 = baris 2
  var lastRowKnown = -1;
  var headers;
  if (APPEND_ONLY_TABLES_[name]) {
    headers = readHeadersCached_(name, sheet);
  } else {
    var all = sheet.getDataRange().getValues();
    headers = all.length ? all[0].map(String) : [];
    snap = all.slice(1);
    lastRowKnown = headers.some(function (h) { return h; }) || snap.length ? all.length : 0;
  }
  var indexByName = {};
  headers.forEach(function (h, i) { if (h) indexByName[h] = i; });
  specs.forEach(function (s) {
    if (indexByName[s.name] === undefined) {
      throw AppError_(ERR.NOT_SETUP, 'Kolom "' + s.name + '" tidak ada di sheet ' + name + '. Jalankan menu Setup untuk memperbarui struktur.');
    }
  });

  // Salinan isi sheet untuk satu eksekusi: dibaca sekali (satu panggilan
  // getValues), lalu semua pencarian berikutnya dilayani dari memori. Setiap
  // penulisan lewat tabel ini memperbarui salinan agar tetap sama dengan sheet.
  var maxRowsKnown = -1;

  function lastRow_() {
    if (lastRowKnown < 0) lastRowKnown = sheet.getLastRow();
    return lastRowKnown;
  }
  function load_() {
    if (snap) return snap;
    var lr = lastRow_();
    snap = lr < 2 || !headers.length ? [] : sheet.getRange(2, 1, lr - 1, headers.length).getValues();
    return snap;
  }
  function invalidate_() { snap = null; lastRowKnown = -1; maxRowsKnown = -1; }

  var table = {
    name: name,
    sheet: sheet,
    headers: headers,
    width: headers.length,
    typeOf: function (field) { return typeByName[field] || 'string'; },
    col: function (field) {
      var i = indexByName[field];
      if (i === undefined) throw AppError_(ERR.INTERNAL, 'Kolom tidak dikenal: ' + name + '.' + field);
      return i + 1;
    },

    /** Semua baris sebagai objek. Setiap objek punya properti _row (nomor baris saat dibaca). */
    all: function () {
      var values = load_();
      var out = [];
      for (var r = 0; r < values.length; r++) {
        var row = values[r];
        if (isEmptyRow_(row)) continue;
        out.push(rowToObject_(table, row, r + 2));
      }
      return out;
    },

    /** Cari baris pertama dengan field === value. */
    findOne: function (field, value) {
      var row = table.findRowNumber(field, value);
      return row ? table.getRow(row) : null;
    },

    findRowNumber: function (field, value) {
      var values = load_();
      var c = table.col(field) - 1;
      var needle = String(value);
      for (var i = 0; i < values.length; i++) {
        if (String(values[i][c]) === needle) return i + 2;
      }
      return 0;
    },

    getRow: function (rowNumber) {
      var values = load_();
      var row = values[rowNumber - 2];
      if (!row) row = headers.map(function () { return ''; });
      return rowToObject_(table, row, rowNumber);
    },

    insert: function (obj) {
      return table.insertMany([obj])[0];
    },

    insertMany: function (objs) {
      if (!objs.length) return [];
      var start = lastRow_() + 1;
      var needed = start + objs.length - 1;
      if (maxRowsKnown < 0) maxRowsKnown = sheet.getMaxRows();
      if (needed > maxRowsKnown) {
        var add = Math.max(needed - maxRowsKnown, 100);
        sheet.insertRowsAfter(maxRowsKnown, add);
        maxRowsKnown += add;
      }
      var rows = objs.map(function (o) { return objectToRow_(table, o); });
      var range = sheet.getRange(start, 1, rows.length, headers.length);
      range.setNumberFormats(rows.map(function () { return numberFormatsFor_(table); }));
      range.setValues(rows);
      lastRowKnown = start + rows.length - 1;
      if (snap) {
        while (snap.length < start - 2) snap.push(headers.map(function () { return ''; }));
        rows.forEach(function (r) { snap.push(r.slice()); });
      }
      return objs.map(function (o, i) {
        var copy = shallowCopy_(o);
        copy._row = start + i;
        return copy;
      });
    },

    /**
     * Perbarui sebagian field pada baris tertentu. Kolom yang diubah ditulis
     * dalam satu panggilan setValues (rentang dari kolom terkiri sampai
     * terkanan yang berubah; kolom di antaranya ditulis ulang dengan nilai
     * yang sama dari salinan).
     */
    update: function (rowNumber, patch) {
      var fields = Object.keys(patch).filter(function (f) { return f !== '_row'; });
      if (!fields.length) return;
      var cells = {};
      var minC = Infinity, maxC = -1;
      fields.forEach(function (f) {
        var c = table.col(f) - 1;
        cells[c] = toCell_(table.typeOf(f), patch[f]);
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      });
      var values = load_();
      var current = values[rowNumber - 2];
      if (!current) {
        // Baris di luar salinan (seharusnya tidak terjadi): tulis per sel.
        Object.keys(cells).forEach(function (c) { sheet.getRange(rowNumber, Number(c) + 1).setValue(cells[c]); });
        invalidate_();
        return;
      }
      var line = [];
      for (var c = minC; c <= maxC; c++) {
        var v = Object.prototype.hasOwnProperty.call(cells, c) ? cells[c] : current[c];
        line.push(v);
        current[c] = v;
      }
      sheet.getRange(rowNumber, minC + 1, 1, line.length).setValues([line]);
    },

    /** Kosongkan satu baris (dianggap terhapus; nomor baris lain tidak bergeser). */
    clear: function (rowNumber) {
      sheet.getRange(rowNumber, 1, 1, headers.length).clearContent();
      if (snap && snap[rowNumber - 2]) snap[rowNumber - 2] = headers.map(function () { return ''; });
    },

    /** Hapus baris fisik (nomor baris di bawahnya bergeser; salinan dibaca ulang). */
    deleteRow: function (rowNumber) {
      sheet.deleteRow(rowNumber);
      maxRowsKnown = -1;
      if (snap && snap.length >= rowNumber - 1) {
        snap.splice(rowNumber - 2, 1);
        if (lastRowKnown >= rowNumber) lastRowKnown--;
      } else {
        invalidate_();
      }
    },

    /**
     * Baris dengan field >= minValue (string ISO tanggal/waktu), dibaca dari baris
     * terbawah per potongan sampai satu potongan tidak berisi baris yang cocok.
     * Untuk tabel yang diisi berurutan waktu (kunjungan): tidak perlu membaca seluruh sheet.
     */
    recent: function (field, minValue) {
      var min = String(minValue);
      var keep = function (o) { return String(o[field]) >= min; };
      if (snap) return table.all().filter(keep);
      var lr = lastRow_();
      var out = [];
      var end = lr;
      var size = RECENT_CHUNK_;
      while (end >= 2) {
        var start = Math.max(2, end - size + 1);
        var vals = sheet.getRange(start, 1, end - start + 1, headers.length).getValues();
        var found = false;
        for (var i = vals.length - 1; i >= 0; i--) {
          if (isEmptyRow_(vals[i])) continue;
          var o = rowToObject_(table, vals[i], start + i);
          if (keep(o)) { out.push(o); found = true; }
        }
        if (!found) break;
        end = start - 1;
        size = Math.min(size * 2, 8000);
      }
      return out.reverse();
    },

    /** Paksa baca ulang dari sheet pada akses berikutnya. */
    refresh: invalidate_
  };

  DB_CACHE_[name] = table;
  return table;
}

/**
 * Header tabel log disimpan di CacheService (1 jam) agar setiap
 * penulisan log tidak perlu membaca baris header lagi. Cache dikosongkan
 * setiap kali Setup/migrasi mengubah struktur sheet.
 */
function headerCacheKey_(name) {
  return 'hdr:' + name + ':' + APP.SCHEMA_VERSION;
}

function readHeadersCached_(name, sheet) {
  var cache = CacheService.getScriptCache();
  var key = headerCacheKey_(name);
  var hit = cache.get(key);
  if (hit) {
    try { return JSON.parse(hit); } catch (e) { /* baca ulang */ }
  }
  var lastCol = sheet.getLastColumn();
  var headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  cache.put(key, JSON.stringify(headers), 3600);
  return headers;
}

function clearHeaderCache_() {
  var cache = CacheService.getScriptCache();
  Object.keys(APPEND_ONLY_TABLES_).forEach(function (name) { cache.remove(headerCacheKey_(name)); });
}

function isEmptyRow_(row) {
  for (var i = 0; i < row.length; i++) {
    if (row[i] !== '' && row[i] !== null) return false;
  }
  return true;
}

function rowToObject_(table, row, rowNumber) {
  var obj = { _row: rowNumber };
  for (var i = 0; i < table.headers.length; i++) {
    var h = table.headers[i];
    if (!h) continue;
    obj[h] = fromCell_(table.typeOf(h), row[i]);
  }
  return obj;
}

function objectToRow_(table, obj) {
  return table.headers.map(function (h) {
    return toCell_(table.typeOf(h), obj[h]);
  });
}

function numberFormatsFor_(table) {
  return table.headers.map(function (h) {
    var t = table.typeOf(h);
    return (t === 'number' || t === 'bool') ? 'General' : '@';
  });
}

function toCell_(type, value) {
  if (value === undefined || value === null) return '';
  switch (type) {
    case 'number':
      if (value === '') return '';
      var n = Number(value);
      return isFinite(n) ? n : '';
    case 'bool':
      return value === true || value === 'true' || value === 'TRUE';
    case 'json':
      return typeof value === 'string' ? value : JSON.stringify(value);
    case 'date':
      if (value instanceof Date) return Utilities.formatDate(value, APP.TIMEZONE, 'yyyy-MM-dd');
      return String(value);
    case 'datetime':
      if (value instanceof Date) return value.toISOString();
      return String(value);
    default:
      return String(value);
  }
}

function fromCell_(type, value) {
  switch (type) {
    case 'number':
      if (value === '' || value === null) return null;
      var n = Number(value);
      return isFinite(n) ? n : null;
    case 'bool':
      return value === true || value === 'TRUE' || value === 'true';
    case 'json':
      if (value === '' || value === null) return null;
      try { return JSON.parse(value); } catch (e) { return null; }
    case 'date':
      // Jika sel terlanjur berformat tanggal (diedit manual), kembalikan ke YYYY-MM-DD.
      if (value instanceof Date) return Utilities.formatDate(value, APP.TIMEZONE, 'yyyy-MM-dd');
      return value === null ? '' : String(value);
    case 'datetime':
      if (value instanceof Date) return value.toISOString();
      return value === null ? '' : String(value);
    default:
      if (value instanceof Date) return value.toISOString();
      return value === null ? '' : String(value);
  }
}

function ensureRows_(sheet, neededLastRow) {
  var maxRows = sheet.getMaxRows();
  if (neededLastRow > maxRows) {
    sheet.insertRowsAfter(maxRows, Math.max(neededLastRow - maxRows, 100));
  }
}

function shallowCopy_(o) {
  var out = {};
  Object.keys(o).forEach(function (k) { out[k] = o[k]; });
  return out;
}

/** Jalankan fn dalam kunci script (mencegah transaksi bersamaan merusak data). */
var LOCK_DEPTH_ = 0;

function withLock_(fn) {
  if (LOCK_DEPTH_ > 0) return fn(); // sudah memegang kunci (panggilan bersarang)
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(APP.LOCK_WAIT_MS);
  } catch (e) {
    throw AppError_(ERR.BUSY, 'Server sedang sibuk memproses permintaan lain. Coba lagi beberapa detik lagi.');
  }
  // Data yang dibaca sebelum kunci didapat bisa sudah diubah permintaan lain.
  resetDbCache_();
  LOCK_DEPTH_++;
  try {
    return fn();
  } finally {
    LOCK_DEPTH_--;
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

/** Kosongkan cache header (dipakai setelah setup mengubah struktur sheet). */
function resetDbCache_() {
  DB_CACHE_ = {};
}

// ============================================================
// apps-script/Http.gs
// ============================================================

/**
 * Titik masuk Web App (dipakai bersama oleh backend sekolah dan Pusat Lisensi).
 * Daftar aksi ada di getRoutes_() masing-masing proyek (Routes.gs).
 *
 * Request  (POST, body JSON, Content-Type text/plain agar tidak memicu CORS preflight):
 *   { "action": "auth.login", "token": "...", "requestId": "...", "payload": { ... } }
 * Response:
 *   { "ok": true,  "data": { ... }, "meta": { "apiVersion": 1, "serverTime": "..." } }
 *   { "ok": false, "error": { "code": "VALIDATION", "message": "...", "details": {...} }, "meta": {...} }
 *
 * Opsi route:
 *   public  — tanpa sesi.
 *   roles   — daftar role yang diizinkan (default: semua role yang login).
 *   lock    — jalankan di dalam LockService (wajib untuk operasi yang mengubah data).
 *   idempotent — jika requestId dikirim, respons di-cache sehingga kiriman ganda
 *                (mis. tombol ditekan dua kali / jaringan putus) tidak diproses dua kali.
 *   allowWhenPasswordChangeRequired — tetap boleh diakses walau password sementara belum diganti.
 *
 * Hook opsional: beforeRoute_(action, route) — dipanggil sebelum aksi dijalankan
 * (backend sekolah memakainya untuk memeriksa lisensi).
 */

function doPost(e) {
  return jsonOutput_(handleRequest_(e && e.postData ? e.postData.contents : ''));
}

/** GET hanya untuk cek koneksi dari browser (tanpa data sensitif). */
function doGet(e) {
  return jsonOutput_(envelope_(true, { app: APP.NAME, version: APP.VERSION, apiVersion: APP.API_VERSION, message: 'Gunakan POST untuk mengakses API.' }));
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function envelope_(ok, dataOrError) {
  var res = { ok: ok, meta: { apiVersion: APP.API_VERSION, serverTime: nowIso_() } };
  if (ok) res.data = dataOrError; else res.error = dataOrError;
  return res;
}

function handleRequest_(raw) {
  try {
    resetDbCache_();
    if (typeof raw !== 'string' || !raw) throw AppError_(ERR.BAD_REQUEST, 'Permintaan kosong.');
    if (raw.length > APP.MAX_REQUEST_BYTES) throw AppError_(ERR.BAD_REQUEST, 'Ukuran permintaan terlalu besar.');

    var req;
    try { req = JSON.parse(raw); } catch (e) { throw AppError_(ERR.BAD_REQUEST, 'Format permintaan bukan JSON yang valid.'); }
    if (!req || typeof req !== 'object') throw AppError_(ERR.BAD_REQUEST, 'Format permintaan tidak valid.');

    var action = String(req.action || '');
    var routes = getRoutes_();
    var route = Object.prototype.hasOwnProperty.call(routes, action) ? routes[action] : null;
    if (!route) throw AppError_(ERR.NOT_FOUND, 'Aksi "' + action.slice(0, 60) + '" tidak dikenal.');

    var payload = req.payload && typeof req.payload === 'object' ? req.payload : {};
    var requestId = typeof req.requestId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(req.requestId) ? req.requestId : '';

    if (action !== 'system.info' && !isSetupComplete_()) {
      throw AppError_(ERR.NOT_SETUP, 'Database belum disiapkan. Jalankan menu Setup pada spreadsheet.');
    }
    if (action !== 'system.info' && typeof autoMigrate_ === 'function') autoMigrate_();
    if (typeof beforeRoute_ === 'function') beforeRoute_(action, route);

    var run = function () {
      var ctx = { requestId: requestId };
      if (!route.public) {
        var auth = requireSession_(req.token, route);
        ctx.user = auth.user;
        ctx.session = auth.session;
        if (route.roles && route.roles.indexOf(ctx.user.role) < 0) {
          throw AppError_(ERR.FORBIDDEN, 'Anda tidak memiliki akses untuk aksi ini.');
        }
      }

      var idemKey = route.idempotent && requestId && ctx.user ? 'idem:' + ctx.user.userId + ':' + requestId : '';
      if (idemKey) {
        var prev = CacheService.getScriptCache().get(idemKey);
        if (prev) return JSON.parse(prev);
      }
      var data = route.handler(payload, ctx);
      var res = envelope_(true, data);
      if (idemKey) {
        var str = JSON.stringify(res);
        if (str.length < 90000) CacheService.getScriptCache().put(idemKey, str, APP.IDEMPOTENCY_TTL_SECONDS);
      }
      return res;
    };

    if (!route.lock) return run();
    var out = withLock_(run); // withLock_ memanggil SpreadsheetApp.flush() sebelum kunci dilepas
    // Data berubah: ringkasan dashboard di cache tidak berlaku lagi.
    try { CacheService.getScriptCache().remove('dash:summary'); } catch (e) { /* abaikan */ }
    // Tanda bagi aplikasi: semua perubahan sudah benar-benar ditulis ke spreadsheet.
    if (out && out.ok && out.meta) out.meta.saved = true;
    return out;
  } catch (err) {
    if (err && err.isAppError) {
      return envelope_(false, { code: err.code, message: err.message, details: err.details });
    }
    console.error('INTERNAL: ' + (err && err.stack ? err.stack : err));
    return envelope_(false, { code: ERR.INTERNAL, message: 'Terjadi kesalahan pada server. Coba lagi; jika berulang, hubungi pengelola aplikasi.' });
  }
}

function isSetupComplete_() {
  return PropertiesService.getScriptProperties().getProperty('SETUP_COMPLETE') === 'true';
}

// ============================================================
// central-script/Licenses.gs
// ============================================================

/** Pengelolaan lisensi sekolah (super admin / operator) dan endpoint pengecekan publik. */

var LICENSE_STATUS = { AKTIF: 'aktif', NONAKTIF: 'nonaktif' };
var DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Kode format PSTK-XXXX-XXXX-XXXX-XXXX (32 karakter tanpa yang mirip: 0/O, 1/I). ~80 bit acak. */
function generateLicenseKey_() {
  var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var hex = randomToken_();
  var parts = [];
  for (var g = 0; g < 4; g++) {
    var s = '';
    for (var i = 0; i < 4; i++) {
      var idx = (g * 4 + i) * 2;
      s += alphabet.charAt(parseInt(hex.substr(idx, 2), 16) % alphabet.length);
    }
    parts.push(s);
  }
  return 'PSTK-' + parts.join('-');
}

/** Status efektif: nonaktif > kedaluwarsa > aktif. */
function effectiveLicenseStatus_(lic) {
  if (lic.status === LICENSE_STATUS.NONAKTIF) return 'nonaktif';
  if (lic.berlakuSampai && todayLocal_() > lic.berlakuSampai) return 'kedaluwarsa';
  return 'aktif';
}

function licenseView_(lic, jual) {
  return {
    lisensiId: lic.lisensiId,
    kodeLisensi: lic.kodeLisensi,
    namaPemegang: lic.namaPemegang,
    kontak: lic.kontak,
    namaSekolah: lic.namaSekolah,
    status: lic.status,
    statusEfektif: effectiveLicenseStatus_(lic),
    berlakuSampai: lic.berlakuSampai || '',
    catatan: lic.catatan,
    terikat: !!lic.instanceId,
    terikatAt: lic.terikatAt || '',
    lastCheckAt: lic.lastCheckAt || '',
    lastVersion: lic.lastVersion || '',
    namaSekolahTerlapor: lic.namaSekolahTerlapor || '',
    npsnTerlapor: lic.npsnTerlapor || '',
    jumlahAkun: lic.jumlahAkun,
    createdAt: lic.createdAt,
    penjualan: jual ? { harga: Number(jual.harga) || 0, tanggalBayar: jual.tanggalBayar || '', nomorPesanan: jual.nomorPesanan || '', statusBayar: jual.statusBayar } : null
  };
}

// ---------- Penjualan (satu baris per lisensi) ----------

var STATUS_BAYAR = { LUNAS: 'lunas', REFUND: 'refund' };

/** Tabel penjualan, atau null bila sheet belum dibuat (hanya membaca; tidak membuat sheet). */
function penjualanTable_() {
  return getSpreadsheet_().getSheetByName('PENJUALAN') ? Table_('PENJUALAN') : null;
}

function penjualanOf_(lisensiId) {
  var t = penjualanTable_();
  return t ? t.findOne('lisensiId', lisensiId) : null;
}

/** Periksa isian penjualan. undefined = tidak dikirim, null = kosong (tidak dicatat). */
function readPenjualan_(payload) {
  if (payload.harga === undefined) return undefined;
  var harga = String(payload.harga === null ? '' : payload.harga).trim();
  var tanggal = optionalDate_(payload, 'tanggalBayar', 'Tanggal bayar');
  var nomor = optionalString_(payload, 'nomorPesanan', { label: 'Nomor pesanan', max: 80 });
  if (harga === '') {
    if (tanggal || nomor) throw AppError_(ERR.VALIDATION, 'Isi harga agar pembelian tercatat (0 bila gratis).', { field: 'harga' });
    return null;
  }
  if (!/^\d{1,10}$/.test(harga)) throw AppError_(ERR.VALIDATION, 'Harga harus angka tanpa titik atau koma.', { field: 'harga' });
  return {
    harga: Number(harga), tanggalBayar: tanggal || todayLocal_(), nomorPesanan: nomor,
    statusBayar: payload.statusBayar ? requireString_(payload, 'statusBayar', { label: 'Status pembayaran', oneOf: [STATUS_BAYAR.LUNAS, STATUS_BAYAR.REFUND] }) : STATUS_BAYAR.LUNAS
  };
}

/** Simpan data penjualan satu lisensi. Dipanggil di dalam lock, setelah siapkanPenjualan_(). */
function savePenjualan_(lisensiId, data, ctx) {
  var t = penjualanTable_();
  var lama = t ? t.findOne('lisensiId', lisensiId) : null;
  var now = nowIso_();
  if (!data) {
    if (lama) t.clear(lama._row);
    return null;
  }
  var isi = { harga: data.harga, tanggalBayar: data.tanggalBayar, nomorPesanan: data.nomorPesanan, statusBayar: data.statusBayar, updatedAt: now, updatedBy: ctx.user.userId };
  if (lama) { t.update(lama._row, isi); return isi; }
  isi.lisensiId = lisensiId; isi.createdAt = now; isi.createdBy = ctx.user.userId;
  return t.insert(isi);
}

/** Buat sheet PENJUALAN bila belum ada. Harus di dalam lock dan sebelum tabel lain dipakai. */
function siapkanPenjualan_() {
  if (!getSpreadsheet_().getSheetByName('PENJUALAN')) ensureSheets_();
}

function optionalDate_(payload, field, label) {
  var v = optionalString_(payload, field, { label: label, max: 10 });
  if (v && !DATE_PATTERN.test(v)) throw AppError_(ERR.VALIDATION, label + ' harus berformat YYYY-MM-DD.', { field: field });
  return v;
}

// ---------- Endpoint publik: dipanggil server-ke-server oleh Code.gs sekolah ----------

function licenseCheck_(payload) {
  var kode = String(payload.kodeLisensi || '').trim().toUpperCase();
  var instanceId = String(payload.instanceId || '');
  if (!/^PSTK(-[A-Z0-9]{4}){4}$/.test(kode) || !/^[0-9a-f-]{32,36}$/i.test(instanceId)) {
    return { status: 'tidak_dikenal', berlakuSampai: '', pesan: 'Kode lisensi tidak dikenal.' };
  }
  var table = Table_('LISENSI');
  var lic = table.findOne('kodeLisensi', kode);
  if (!lic) return { status: 'tidak_dikenal', berlakuSampai: '', pesan: 'Kode lisensi tidak dikenal.' };

  var now = nowIso_();
  if (lic.instanceId && lic.instanceId !== instanceId) {
    logActivity_({ systemActor: 'license.check' }, 'license.rejectedOtherInstance', 'LISENSI', lic.lisensiId,
      'Kode dipakai dari spreadsheet lain (' + String(payload.namaSekolah || '-').slice(0, 80) + ')');
    return {
      status: 'terikat_lain', berlakuSampai: '',
      pesan: 'Kode lisensi ini sudah terpasang di spreadsheet lain. Hubungi penyedia aplikasi untuk memindahkan lisensi.'
    };
  }

  var patch = {
    lastCheckAt: now,
    lastVersion: String(payload.version || '').slice(0, 20),
    namaSekolahTerlapor: String(payload.namaSekolah || '').slice(0, 150),
    npsnTerlapor: String(payload.npsn || '').slice(0, 8),
    jumlahAkun: Math.max(0, Math.min(1000, Number(payload.jumlahAkun) || 0))
  };
  if (!lic.instanceId) {
    patch.instanceId = instanceId;
    patch.terikatAt = now;
    logActivity_({ systemActor: 'license.check' }, 'license.bound', 'LISENSI', lic.lisensiId,
      'Lisensi diaktifkan pada spreadsheet baru');
  }
  table.update(lic._row, patch);

  var status = effectiveLicenseStatus_(lic);
  var pesan = status === 'aktif' ? 'Lisensi aktif.'
    : status === 'kedaluwarsa' ? 'Masa berlaku lisensi berakhir pada ' + lic.berlakuSampai + '.'
    : 'Lisensi dinonaktifkan oleh penyedia aplikasi.';
  return { status: status, berlakuSampai: lic.berlakuSampai || '', pesan: pesan };
}

/**
 * Cek kode dari halaman installer (/pasang/) TANPA mengikat ke spreadsheet dan tanpa
 * mengubah data. Hanya mengembalikan status ringkas yang aman ditampilkan ke pemegang kode.
 */
function licensePeek_(payload) {
  var kode = String(payload.kodeLisensi || '').trim().toUpperCase().replace(/\s+/g, '');
  var unknown = { status: 'tidak_dikenal', pesan: 'Kode lisensi tidak dikenal. Periksa kembali kode dari penyedia aplikasi.' };
  if (!/^PSTK(-[A-Z0-9]{4}){4}$/.test(kode)) return unknown;
  var lic = Table_('LISENSI').findOne('kodeLisensi', kode);
  if (!lic) return unknown;
  var status = effectiveLicenseStatus_(lic);
  var pesan = status === 'aktif'
    ? (lic.instanceId ? 'Kode sudah dipakai di sebuah spreadsheet. Lanjutkan hanya jika Anda memasang ulang di spreadsheet yang sama.' : 'Kode valid dan siap dipakai.')
    : status === 'kedaluwarsa' ? 'Masa berlaku lisensi berakhir pada ' + lic.berlakuSampai + '.'
    : 'Lisensi dinonaktifkan. Hubungi penyedia aplikasi.';
  return {
    status: status,
    terpakai: !!lic.instanceId,
    namaSekolah: lic.namaSekolah || '',
    berlakuSampai: lic.berlakuSampai || '',
    pesan: pesan
  };
}

// ---------- Super admin / operator ----------

function licensesList_(payload, ctx) {
  var jual = {};
  var tj = penjualanTable_();
  if (tj) tj.all().forEach(function (p) { jual[p.lisensiId] = p; });
  var items = Table_('LISENSI').all().map(function (l) { return licenseView_(l, jual[l.lisensiId]); });
  items.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
  var weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  var summary = { total: items.length, aktif: 0, nonaktif: 0, kedaluwarsa: 0, belumDipakai: 0, aktif7Hari: 0 };
  items.forEach(function (l) {
    summary[l.statusEfektif]++;
    if (!l.terikat) summary.belumDipakai++;
    if (l.lastCheckAt && l.lastCheckAt >= weekAgo) summary.aktif7Hari++;
  });
  return { items: items, summary: summary, fitur: ['penjualan'], version: APP.VERSION };
}

function licensesCreate_(payload, ctx) {
  var namaPemegang = requireString_(payload, 'namaPemegang', { label: 'Nama pemegang', max: 120 });
  var kontak = optionalString_(payload, 'kontak', { label: 'Kontak', max: 120 });
  var namaSekolah = optionalString_(payload, 'namaSekolah', { label: 'Nama sekolah', max: 150 });
  var berlakuSampai = optionalDate_(payload, 'berlakuSampai', 'Berlaku sampai');
  var catatan = optionalString_(payload, 'catatan', { label: 'Catatan', max: 500 });
  var penjualan = readPenjualan_(payload);
  if (penjualan) siapkanPenjualan_();

  var table = Table_('LISENSI');
  var kode;
  do { kode = generateLicenseKey_(); } while (table.findRowNumber('kodeLisensi', kode));

  var now = nowIso_();
  var lic = table.insert({
    lisensiId: newId_('LIS'), kodeLisensi: kode, namaPemegang: namaPemegang, kontak: kontak,
    namaSekolah: namaSekolah, status: LICENSE_STATUS.AKTIF, berlakuSampai: berlakuSampai, catatan: catatan,
    instanceId: '', terikatAt: '', lastCheckAt: '', lastVersion: '', namaSekolahTerlapor: '', npsnTerlapor: '', jumlahAkun: '',
    createdAt: now, createdBy: ctx.user.userId, updatedAt: now, updatedBy: ctx.user.userId
  });
  var jual = penjualan ? savePenjualan_(lic.lisensiId, penjualan, ctx) : null;
  logActivity_(ctx, 'licenses.create', 'LISENSI', lic.lisensiId, 'Membuat lisensi untuk ' + namaPemegang);
  return { license: licenseView_(lic, jual) };
}

function licensesUpdate_(payload, ctx) {
  var id = requireString_(payload, 'lisensiId', { label: 'ID lisensi', max: 40 });
  var penjualan = readPenjualan_(payload);
  if (penjualan) siapkanPenjualan_();
  var table = Table_('LISENSI');
  var lic = table.findOne('lisensiId', id);
  if (!lic) throw AppError_(ERR.NOT_FOUND, 'Lisensi tidak ditemukan.');

  var patch = {};
  if (payload.namaPemegang !== undefined) patch.namaPemegang = requireString_(payload, 'namaPemegang', { label: 'Nama pemegang', max: 120 });
  if (payload.kontak !== undefined) patch.kontak = optionalString_(payload, 'kontak', { label: 'Kontak', max: 120 });
  if (payload.namaSekolah !== undefined) patch.namaSekolah = optionalString_(payload, 'namaSekolah', { label: 'Nama sekolah', max: 150 });
  if (payload.catatan !== undefined) patch.catatan = optionalString_(payload, 'catatan', { label: 'Catatan', max: 500 });
  if (payload.berlakuSampai !== undefined) patch.berlakuSampai = optionalDate_(payload, 'berlakuSampai', 'Berlaku sampai');
  if (payload.status !== undefined) patch.status = requireString_(payload, 'status', { label: 'Status', oneOf: [LICENSE_STATUS.AKTIF, LICENSE_STATUS.NONAKTIF] });
  if (!Object.keys(patch).length && penjualan === undefined) return { license: licenseView_(lic, penjualanOf_(id)) };

  patch.updatedAt = nowIso_();
  patch.updatedBy = ctx.user.userId;
  table.update(lic._row, patch);
  logActivity_(ctx, 'licenses.update', 'LISENSI', lic.lisensiId, 'Mengubah lisensi ' + lic.kodeLisensi, patch);
  Object.keys(patch).forEach(function (k) { lic[k] = patch[k]; });
  var jual = penjualan === undefined ? penjualanOf_(id) : savePenjualan_(id, penjualan, ctx);
  return { license: licenseView_(lic, jual) };
}

/** Lepas ikatan spreadsheet, agar kode dapat diaktifkan di spreadsheet baru (pindah akun/salinan). */
function licensesResetBinding_(payload, ctx) {
  var id = requireString_(payload, 'lisensiId', { label: 'ID lisensi', max: 40 });
  var table = Table_('LISENSI');
  var lic = table.findOne('lisensiId', id);
  if (!lic) throw AppError_(ERR.NOT_FOUND, 'Lisensi tidak ditemukan.');
  table.update(lic._row, { instanceId: '', terikatAt: '', updatedAt: nowIso_(), updatedBy: ctx.user.userId });
  logActivity_(ctx, 'licenses.resetBinding', 'LISENSI', lic.lisensiId, 'Melepas ikatan spreadsheet lisensi ' + lic.kodeLisensi);
  lic.instanceId = '';
  lic.terikatAt = '';
  return { license: licenseView_(lic, penjualanOf_(id)) };
}

function activityList_(payload, ctx) {
  var rows = Table_('LOG_AKTIVITAS').all();
  rows.sort(function (a, b) { return String(b.waktu).localeCompare(String(a.waktu)); });
  return {
    items: rows.slice(0, 100).map(function (r) {
      return { waktu: r.waktu, username: r.username, aksi: r.aksi, entitasId: r.entitasId, ringkasan: r.ringkasan };
    })
  };
}

// ============================================================
// apps-script/Log.gs
// ============================================================

/** Jejak aktivitas (LOG_AKTIVITAS). Jangan pernah mencatat password atau token mentah. */

function logActivity_(ctx, aksi, entitas, entitasId, ringkasan, data) {
  try {
    var user = ctx && ctx.user ? ctx.user : null;
    Table_('LOG_AKTIVITAS').insert({
      logId: newId_('LOG'),
      waktu: nowIso_(),
      userId: user ? user.userId : (ctx && ctx.systemActor) || 'sistem',
      username: user ? user.username : (ctx && ctx.systemActor) || 'sistem',
      aksi: aksi,
      entitas: entitas || '',
      entitasId: entitasId || '',
      ringkasan: ringkasan || '',
      data: data ? sanitizeForLog_(data) : ''
    });
  } catch (e) {
    // Kegagalan log tidak boleh menggagalkan transaksi utama, tetapi harus terlihat di log eksekusi.
    console.error('Gagal menulis LOG_AKTIVITAS: ' + e.message);
  }
}

// ============================================================
// central-script/Routes.gs
// ============================================================

/** Daftar aksi API Pusat Lisensi. */
function getRoutes_() {
  var staff = [ROLES.ADMIN, ROLES.PETUGAS];
  return {
    'system.info': { handler: centralInfo_, public: true },

    // Dipanggil oleh Code.gs sekolah (server ke server).
    'license.check': { handler: licenseCheck_, public: true, lock: true },
    // Dipanggil halaman installer /pasang/ — hanya membaca.
    'license.peek': { handler: licensePeek_, public: true },

    'auth.login': { handler: authLogin_, public: true, lock: true },
    'auth.logout': { handler: authLogout_, lock: true, allowWhenPasswordChangeRequired: true },
    'auth.logoutAll': { handler: authLogoutAll_, lock: true },
    'auth.me': { handler: authMe_, allowWhenPasswordChangeRequired: true },
    'auth.changePassword': { handler: authChangePassword_, lock: true, allowWhenPasswordChangeRequired: true },

    'licenses.list': { handler: licensesList_, roles: staff },
    'licenses.create': { handler: licensesCreate_, roles: staff, lock: true, idempotent: true },
    'licenses.update': { handler: licensesUpdate_, roles: staff, lock: true, idempotent: true },
    'licenses.resetBinding': { handler: licensesResetBinding_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'activity.list': { handler: activityList_, roles: [ROLES.ADMIN] },

    'users.list': { handler: usersList_, roles: [ROLES.ADMIN] },
    'users.create': { handler: usersCreate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'users.update': { handler: usersUpdate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'users.resetPassword': { handler: usersResetPassword_, roles: [ROLES.ADMIN], lock: true, idempotent: true }
  };
}

function centralInfo_() {
  return { app: APP.NAME, kind: 'pusat', version: APP.VERSION, apiVersion: APP.API_VERSION, setupComplete: isSetupComplete_() };
}

// ============================================================
// central-script/Schema.gs
// ============================================================

/** Skema spreadsheet Pusat Lisensi. Lihat SchemaCommon.gs untuk aturan format kolom. */
var CENTRAL_SCHEMA_CACHE_ = null;

function getSchema_() {
  if (CENTRAL_SCHEMA_CACHE_) return CENTRAL_SCHEMA_CACHE_;
  var c = commonSchema_();
  CENTRAL_SCHEMA_CACHE_ = {
    LISENSI: withAudit_([
      'lisensiId', 'kodeLisensi', 'namaPemegang', 'kontak', 'namaSekolah', 'status',
      'berlakuSampai:date', 'catatan',
      // Diisi otomatis saat sekolah melakukan aktivasi / pengecekan:
      'instanceId', 'terikatAt:datetime', 'lastCheckAt:datetime', 'lastVersion',
      'namaSekolahTerlapor', 'npsnTerlapor', 'jumlahAkun:number'
    ]),
    // Data pembelian per lisensi. Sengaja di sheet terpisah (bukan kolom di LISENSI) agar pengecekan
    // lisensi sekolah tetap berjalan walau sheet ini belum dibuat; dibuat otomatis saat pertama dipakai.
    PENJUALAN: withAudit_(['lisensiId', 'harga:number', 'tanggalBayar:date', 'nomorPesanan', 'statusBayar']),
    USERS: c.USERS,
    SESSIONS: c.SESSIONS,
    LOG_AKTIVITAS: c.LOG_AKTIVITAS
  };
  return CENTRAL_SCHEMA_CACHE_;
}

// ============================================================
// apps-script/SchemaCommon.gs
// ============================================================

/**
 * Bagian skema yang dipakai bersama oleh backend sekolah dan Pusat Lisensi,
 * plus fungsi pembuat/pemeriksa struktur sheet.
 *
 * Format kolom: 'namaKolom' (string) atau 'namaKolom:tipe'.
 * Tipe: string | number | bool | date (YYYY-MM-DD) | datetime (ISO 8601 UTC) | json
 *
 * Aturan:
 * - Kolom diakses berdasarkan nama header, bukan posisi. Kolom baru boleh
 *   ditambahkan di kanan; jangan mengganti nama kolom yang sudah dipakai.
 * - ID tidak pernah memakai nomor baris.
 * - Kolom string/date/datetime/json diformat sebagai teks biasa ('@') agar
 *   Sheets tidak mengubah nilainya (mis. ISBN, tanggal, atau teks diawali '=').
 *
 * Setiap proyek mendefinisikan getSchema_() yang mengembalikan { NAMA_SHEET: [kolom...] }.
 */

function withAudit_(cols) {
  return cols.concat(['createdAt:datetime', 'createdBy', 'updatedAt:datetime', 'updatedBy']);
}

/** Sheet akun, sesi, dan log — dipakai Auth.gs, Users.gs, Log.gs. */
function commonSchema_() {
  return {
    USERS: withAudit_([
      'userId', 'username', 'nama', 'role', 'status',
      'passwordHash', 'salt', 'iterations:number', 'mustChangePassword:bool',
      'failedAttempts:number', 'lockedUntil:datetime', 'lastLoginAt:datetime'
    ]),
    SESSIONS: [
      'sessionId', 'tokenHash', 'userId', 'createdAt:datetime', 'expiresAt:datetime',
      'lastSeenAt:datetime', 'revokedAt:datetime', 'userAgent'
    ],
    LOG_AKTIVITAS: [
      'logId', 'waktu:datetime', 'userId', 'username', 'aksi', 'entitas', 'entitasId',
      'ringkasan', 'data:json'
    ]
  };
}

function parseColumnSpec_(spec) {
  var parts = String(spec).split(':');
  return { name: parts[0], type: parts[1] || 'string' };
}

function getTableSpec_(sheetName) {
  var cols = getSchema_()[sheetName];
  if (!cols) throw new Error('Tabel tidak dikenal: ' + sheetName);
  return cols.map(parseColumnSpec_);
}

/**
 * Buat sheet yang belum ada dan tambahkan kolom yang belum ada (di kanan).
 * Tidak pernah menghapus atau memindahkan data. Harus dipanggil di dalam withLock_.
 */
function ensureSheets_() {
  var ss = getSpreadsheet_();
  var sheetsCreated = 0;
  var columnsAdded = 0;

  Object.keys(getSchema_()).forEach(function (name) {
    var specs = getTableSpec_(name);
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheetsCreated++;
    }
    var lastCol = sheet.getLastColumn();
    var headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
    var missing = specs.filter(function (s) { return headers.indexOf(s.name) < 0; });
    if (missing.length) {
      var startCol = headers.length + 1;
      var needCols = startCol + missing.length - 1;
      if (needCols > sheet.getMaxColumns()) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), needCols - sheet.getMaxColumns());
      }
      sheet.getRange(1, startCol, 1, missing.length).setValues([missing.map(function (s) { return s.name; })]);
      columnsAdded += missing.length;
      headers = headers.concat(missing.map(function (s) { return s.name; }));
    }
    // Format kolom: teks biasa untuk string/tanggal agar Sheets tidak mengubah nilai.
    var maxRows = sheet.getMaxRows();
    if (maxRows > 1) {
      specs.forEach(function (s) {
        var col = headers.indexOf(s.name) + 1;
        var fmt = (s.type === 'number' || s.type === 'bool') ? 'General' : '@';
        sheet.getRange(2, col, maxRows - 1, 1).setNumberFormat(fmt);
      });
    }
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  });

  resetDbCache_();
  clearHeaderCache_();
  return { sheetsCreated: sheetsCreated, columnsAdded: columnsAdded };
}

function checkSchema_() {
  var ss = getSpreadsheet_();
  var problems = [];
  var names = Object.keys(getSchema_());
  names.forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (!sheet) { problems.push('- Sheet ' + name + ' belum ada'); return; }
    var lastCol = sheet.getLastColumn();
    var headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
    var missing = getTableSpec_(name).filter(function (s) { return headers.indexOf(s.name) < 0; });
    if (missing.length) problems.push('- ' + name + ': kolom ' + missing.map(function (s) { return s.name; }).join(', ') + ' belum ada');
  });
  return { checked: names.length, problems: problems };
}

/** Buat akun pertama dengan password sementara jika sheet USERS masih kosong. */
function createFirstAccountIfNone_(username, nama, role) {
  var users = Table_('USERS');
  if (users.all().length) return null;
  var tempPassword = generateTempPassword_();
  var rec = makePasswordRecord_(tempPassword);
  var now = nowIso_();
  var u = users.insert({
    userId: newId_('USR'), username: username, nama: nama, role: role,
    status: STATUS_AKUN.AKTIF, passwordHash: rec.passwordHash, salt: rec.salt, iterations: rec.iterations,
    mustChangePassword: true, failedAttempts: 0, lockedUntil: '', lastLoginAt: '',
    createdAt: now, createdBy: 'setup', updatedAt: now, updatedBy: 'setup'
  });
  return { username: u.username, tempPassword: tempPassword };
}

// ============================================================
// central-script/Setup.gs
// ============================================================

/**
 * Menu & setup spreadsheet Pusat Lisensi (dijalankan sekali oleh penyedia aplikasi).
 *   1. Buat spreadsheet baru, tempel dist/Pusat.gs di Apps Script.
 *   2. Menu "Pusat Lisensi" > "1. Siapkan Pusat" → akun superadmin dibuat.
 *   3. Deploy Web App (Execute as: Me, Who has access: Anyone).
 *   4. Isi URL Web App ini di APP.LICENSE_SERVER_URL (apps-script/Config.gs) dan
 *      CONFIG.CENTRAL_API_URL (frontend), lalu build ulang Code.gs.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Pusat Lisensi')
    .addItem('1. Siapkan Pusat', 'menuSetupPusat')
    .addItem('2. Reset Password Super Admin', 'menuResetSuperadmin')
    .addSeparator()
    .addItem('Info Deployment', 'menuInfoPusat')
    .addToUi();
}

function menuSetupPusat() {
  var ui = SpreadsheetApp.getUi();
  var r = setupPusat_();
  installTriggersPusat_();
  var msg = 'Pusat Lisensi siap (' + r.sheetsCreated + ' sheet baru, ' + r.columnsAdded + ' kolom baru).';
  if (r.admin) {
    msg += '\n\nAkun super admin:\n  Username : ' + r.admin.username + '\n  Password sementara : ' + r.admin.tempPassword +
      '\n\nCatat sekarang — wajib diganti saat login pertama di panel /pusat/.';
  }
  msg += '\n\nLangkah berikutnya: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).';
  ui.alert('Setup selesai', msg, ui.ButtonSet.OK);
}

/**
 * Alternatif tanpa menu: di editor Apps Script pilih fungsi "siapkanPusat" lalu klik Jalankan.
 * Hasil (termasuk password sementara superadmin) tampil di panel "Log eksekusi".
 */
function siapkanPusat() {
  var r = setupPusat_();
  installTriggersPusat_();
  console.log('Pusat Lisensi siap (' + r.sheetsCreated + ' sheet baru, ' + r.columnsAdded + ' kolom baru).');
  if (r.admin) {
    console.log('Akun super admin → username: ' + r.admin.username + ' | password sementara: ' + r.admin.tempPassword +
      ' (wajib diganti saat login pertama di panel /pusat/)');
  } else {
    console.log('Akun superadmin sudah ada. Lupa password? Jalankan fungsi "resetPasswordSuperadmin".');
  }
  console.log('Langkah berikutnya: Terapkan/Deploy → Deployment baru → Aplikasi web (Execute as: Me, Who has access: Anyone).');
}

/** Alternatif tanpa menu untuk mereset password akun "superadmin". Hasil tampil di Log eksekusi. */
function resetPasswordSuperadmin() {
  var temp = withLock_(function () { return resetPasswordByOwner_('superadmin'); });
  console.log('Password sementara superadmin: ' + temp);
}

function menuResetSuperadmin() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('Reset Password', 'Username (default: superadmin):', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var username = normalizeUsername_(res.getResponseText() || 'superadmin');
  try {
    var temp = withLock_(function () { return resetPasswordByOwner_(username); });
    ui.alert('Password direset', 'Username : ' + username + '\nPassword sementara : ' + temp, ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Gagal', e.message, ui.ButtonSet.OK);
  }
}

function menuInfoPusat() {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  SpreadsheetApp.getUi().alert(APP.NAME,
    'Versi : ' + APP.VERSION + '\nSetup selesai : ' + (isSetupComplete_() ? 'ya' : 'belum') +
    '\n\nURL Web App : ' + (url || '(belum di-deploy)') +
    '\n\nURL ini dipakai di APP.LICENSE_SERVER_URL (Code.gs sekolah) dan CONFIG.CENTRAL_API_URL (frontend).',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function setupPusat_() {
  return withLock_(function () {
    var counts = ensureSheets_();
    getPepper_();
    var admin = createFirstAccountIfNone_('superadmin', 'Super Admin', ROLES.ADMIN);
    PropertiesService.getScriptProperties().setProperty('SETUP_COMPLETE', 'true');
    logActivity_({ systemActor: 'setup' }, 'system.setup', 'LISENSI', '', 'Setup Pusat Lisensi' + (admin ? ', akun superadmin dibuat' : ''));
    return { sheetsCreated: counts.sheetsCreated, columnsAdded: counts.columnsAdded, admin: admin };
  });
}

function installTriggersPusat_() {
  var exists = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'cleanupSessions'; });
  if (!exists) ScriptApp.newTrigger('cleanupSessions').timeBased().everyDays(1).atHour(2).create();
}

// ============================================================
// apps-script/Users.gs
// ============================================================

/** Pengelolaan akun petugas dalam satu sekolah (hanya role admin). */

var USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

function usersList_(payload, ctx) {
  return {
    items: Table_('USERS').all().map(publicUser_)
  };
}

function usersCreate_(payload, ctx) {
  var username = normalizeUsername_(requireString_(payload, 'username', {
    label: 'Username', max: 32, pattern: USERNAME_PATTERN,
    patternMessage: 'Username 3–32 karakter: huruf kecil, angka, titik, garis bawah, atau strip.'
  }));
  var nama = requireString_(payload, 'nama', { label: 'Nama', max: 100 });
  var role = requireString_(payload, 'role', { label: 'Peran', oneOf: [ROLES.ADMIN, ROLES.PETUGAS] });

  var users = Table_('USERS');
  if (users.findRowNumber('username', username)) {
    throw AppError_(ERR.CONFLICT, 'Username "' + username + '" sudah dipakai.', { field: 'username' });
  }
  var tempPassword = generateTempPassword_();
  var rec = makePasswordRecord_(tempPassword);
  var now = nowIso_();
  var user = users.insert({
    userId: newId_('USR'),
    username: username,
    nama: nama,
    role: role,
    status: STATUS_AKUN.AKTIF,
    passwordHash: rec.passwordHash,
    salt: rec.salt,
    iterations: rec.iterations,
    mustChangePassword: true,
    failedAttempts: 0,
    lockedUntil: '',
    lastLoginAt: '',
    createdAt: now, createdBy: ctx.user.userId, updatedAt: now, updatedBy: ctx.user.userId
  });
  logActivity_(ctx, 'users.create', 'USERS', user.userId, 'Membuat akun ' + username + ' (' + role + ')');
  // Password sementara hanya dikembalikan sekali, tidak pernah disimpan dalam bentuk teks.
  return { user: publicUser_(user), tempPassword: tempPassword };
}

function usersUpdate_(payload, ctx) {
  var userId = requireString_(payload, 'userId', { label: 'ID akun', max: 40 });
  var users = Table_('USERS');
  var user = users.findOne('userId', userId);
  if (!user) throw AppError_(ERR.NOT_FOUND, 'Akun tidak ditemukan.');

  var patch = {};
  if (payload.nama !== undefined) patch.nama = requireString_(payload, 'nama', { label: 'Nama', max: 100 });
  if (payload.role !== undefined) patch.role = requireString_(payload, 'role', { label: 'Peran', oneOf: [ROLES.ADMIN, ROLES.PETUGAS] });
  if (payload.status !== undefined) patch.status = requireString_(payload, 'status', { label: 'Status', oneOf: [STATUS_AKUN.AKTIF, STATUS_AKUN.NONAKTIF] });

  var losesAdmin = user.role === ROLES.ADMIN && user.status === STATUS_AKUN.AKTIF &&
    ((patch.role && patch.role !== ROLES.ADMIN) || (patch.status && patch.status !== STATUS_AKUN.AKTIF));
  if (losesAdmin && countActiveAdmins_(users) <= 1) {
    throw AppError_(ERR.CONFLICT, 'Harus ada minimal satu admin aktif.');
  }
  if (!Object.keys(patch).length) return { user: publicUser_(user) };

  patch.updatedAt = nowIso_();
  patch.updatedBy = ctx.user.userId;
  users.update(user._row, patch);
  if (patch.status === STATUS_AKUN.NONAKTIF) revokeUserSessions_(user.userId);

  logActivity_(ctx, 'users.update', 'USERS', user.userId, 'Mengubah akun ' + user.username, patch);
  Object.keys(patch).forEach(function (k) { user[k] = patch[k]; });
  return { user: publicUser_(user) };
}

function usersResetPassword_(payload, ctx) {
  var userId = requireString_(payload, 'userId', { label: 'ID akun', max: 40 });
  var users = Table_('USERS');
  var user = users.findOne('userId', userId);
  if (!user) throw AppError_(ERR.NOT_FOUND, 'Akun tidak ditemukan.');

  var tempPassword = generateTempPassword_();
  var rec = makePasswordRecord_(tempPassword);
  users.update(user._row, {
    passwordHash: rec.passwordHash, salt: rec.salt, iterations: rec.iterations,
    mustChangePassword: true, failedAttempts: 0, lockedUntil: '',
    updatedAt: nowIso_(), updatedBy: ctx.user.userId
  });
  revokeUserSessions_(user.userId, user.userId === ctx.user.userId ? ctx.session.tokenHash : null);
  logActivity_(ctx, 'users.resetPassword', 'USERS', user.userId, 'Reset password akun ' + user.username);
  return { tempPassword: tempPassword };
}

function countActiveAdmins_(users) {
  return users.all().filter(function (u) {
    return u.role === ROLES.ADMIN && u.status === STATUS_AKUN.AKTIF;
  }).length;
}

// ============================================================
// apps-script/Util.gs
// ============================================================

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
