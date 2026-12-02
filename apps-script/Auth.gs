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
      sessions.sheet.deleteRow(s._row);
    });
  });
}
