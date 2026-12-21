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
