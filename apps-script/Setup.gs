/**
 * Menu & setup database pada spreadsheet sekolah.
 *
 * Alur sekolah:
 *   1. Buat salinan template (File > Buat salinan / link .../copy).
 *   2. Menu "Pustaka Sekolah" > "1. Siapkan Database" → membuat semua sheet + akun admin.
 *   3. Deploy sebagai Web App (Execute as: Me, Who has access: Anyone).
 *   4. Tempel URL Web App di aplikasi (layar Hubungkan Sekolah), lalu login.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu(APP.NAME)
    .addItem('1. Siapkan Database', 'menuSetup')
    .addItem('2. Reset Password Admin', 'menuResetAdmin')
    .addSeparator()
    .addItem('Periksa Struktur Database', 'menuCheckSchema')
    .addItem('Info Deployment & Versi', 'menuInfo')
    .addToUi();
}

function menuSetup() {
  var ui = SpreadsheetApp.getUi();
  var confirm = ui.alert(
    'Siapkan Database',
    'Langkah ini membuat/memperbarui semua sheet yang dibutuhkan. Data yang sudah ada TIDAK dihapus.\n\nLanjutkan?',
    ui.ButtonSet.YES_NO
  );
  if (confirm !== ui.Button.YES) return;

  var result = setupDatabase_();
  installTriggers_();

  var msg = 'Database siap (' + result.sheetsCreated + ' sheet baru, ' + result.columnsAdded + ' kolom baru).';
  if (result.admin) {
    msg += '\n\nAkun admin dibuat:\n  Username : ' + result.admin.username +
      '\n  Password sementara : ' + result.admin.tempPassword +
      '\n\nCatat sekarang — password ini tidak ditampilkan lagi dan wajib diganti saat login pertama.';
  }
  msg += '\n\nLangkah berikutnya: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone), lalu tempel URL Web App di aplikasi.';
  ui.alert('Setup selesai', msg, ui.ButtonSet.OK);
}

function menuResetAdmin() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('Reset Password Admin', 'Masukkan username akun yang akan direset (default: admin):', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var username = normalizeUsername_(res.getResponseText() || 'admin');
  try {
    var temp = withLock_(function () { return resetPasswordByOwner_(username); });
    ui.alert('Password direset',
      'Username : ' + username + '\nPassword sementara : ' + temp +
      '\n\nAkun juga diaktifkan dan dibuka kuncinya. Semua sesi login akun ini dicabut.', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Gagal', e.message, ui.ButtonSet.OK);
  }
}

function menuCheckSchema() {
  var report = checkSchema_();
  var ui = SpreadsheetApp.getUi();
  if (!report.problems.length) {
    ui.alert('Struktur database', 'Semua ' + report.checked + ' sheet sesuai skema versi ' + APP.SCHEMA_VERSION + '.', ui.ButtonSet.OK);
  } else {
    ui.alert('Struktur database perlu diperbarui',
      report.problems.join('\n') + '\n\nJalankan menu "1. Siapkan Database" untuk memperbaiki (data tidak dihapus).', ui.ButtonSet.OK);
  }
}

function menuInfo() {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  SpreadsheetApp.getUi().alert('Info ' + APP.NAME,
    'Versi backend : ' + APP.VERSION + '\nVersi API : ' + APP.API_VERSION + '\nVersi skema : ' + APP.SCHEMA_VERSION +
    '\nSetup selesai : ' + (isSetupComplete_() ? 'ya' : 'belum') +
    '\n\nURL Web App : ' + (url || '(belum di-deploy)') +
    '\n\nCatatan: setelah memperbarui kode, buat versi deployment baru (Deploy > Manage deployments > Edit > New version) agar URL tetap sama.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

// ---------- Logika setup (tanpa UI, dapat diuji) ----------

/**
 * Buat sheet yang belum ada, tambahkan kolom yang belum ada (di kanan),
 * isi SETTINGS default, dan buat akun admin pertama jika belum ada akun.
 * Idempoten: aman dijalankan berulang kali.
 */
function setupDatabase_() {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    var sheetsCreated = 0;
    var columnsAdded = 0;

    Object.keys(SCHEMA).forEach(function (name) {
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
    getPepper_();

    var now = nowIso_();
    var current = {};
    Table_('SETTINGS').all().forEach(function (r) { current[r.key] = true; });
    var defaults = {};
    Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
      if (!current[k]) defaults[k] = DEFAULT_SETTINGS[k];
    });
    defaults.schemaVersion = String(APP.SCHEMA_VERSION);
    if (!current.setupAt) defaults.setupAt = now;
    writeSettings_(defaults, 'setup');

    var admin = null;
    var users = Table_('USERS');
    if (!users.all().length) {
      var tempPassword = generateTempPassword_();
      var rec = makePasswordRecord_(tempPassword);
      var u = users.insert({
        userId: newId_('USR'), username: 'admin', nama: 'Admin Perpustakaan', role: ROLES.ADMIN,
        status: STATUS_AKUN.AKTIF, passwordHash: rec.passwordHash, salt: rec.salt, iterations: rec.iterations,
        mustChangePassword: true, failedAttempts: 0, lockedUntil: '', lastLoginAt: '',
        createdAt: now, createdBy: 'setup', updatedAt: now, updatedBy: 'setup'
      });
      admin = { username: u.username, tempPassword: tempPassword };
    }

    PropertiesService.getScriptProperties().setProperty('SETUP_COMPLETE', 'true');
    logActivity_({ systemActor: 'setup' }, 'system.setup', 'SETTINGS', '',
      'Setup database: ' + sheetsCreated + ' sheet baru, ' + columnsAdded + ' kolom baru' + (admin ? ', akun admin dibuat' : ''));

    return { sheetsCreated: sheetsCreated, columnsAdded: columnsAdded, admin: admin };
  });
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

function checkSchema_() {
  var ss = getSpreadsheet_();
  var problems = [];
  var names = Object.keys(SCHEMA);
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

function installTriggers_() {
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'cleanupSessions';
  });
  if (!exists) {
    ScriptApp.newTrigger('cleanupSessions').timeBased().everyDays(1).atHour(2).create();
  }
}
