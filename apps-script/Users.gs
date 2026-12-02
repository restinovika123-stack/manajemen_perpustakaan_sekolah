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
