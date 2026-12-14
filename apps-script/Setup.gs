/**
 * Menu & setup database pada spreadsheet sekolah.
 *
 * Alur sekolah:
 *   1. Buat salinan template dari penyedia aplikasi (sudah berisi Code.gs).
 *   2. Menu "Pustaka Sekolah" > "▶ Pasang Otomatis" → masukkan kode lisensi,
 *      lalu semua sheet + akun admin dibuat.
 *   3. Deploy sebagai Web App (Execute as: Me, Who has access: Anyone).
 *   4. Tempel URL Web App di aplikasi (layar Hubungkan Sekolah), lalu login.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu(APP.NAME)
    .addItem('▶ Pasang Otomatis (mulai di sini)', 'menuInstall')
    .addItem('Buka Aplikasi / Info Pemasangan', 'menuInstallStatus')
    .addItem('Reset Password Admin', 'menuResetAdmin')
    .addSeparator()
    .addItem('Perbarui Struktur Database', 'menuSetup')
    .addItem('Aktivasi / Ganti Kode Lisensi', 'menuLicense')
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

  if (licensingEnabled_() && !hasActiveLicense_()) {
    if (!promptAndActivateLicense_(ui)) return;
  }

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

function menuLicense() {
  var ui = SpreadsheetApp.getUi();
  if (!licensingEnabled_()) {
    ui.alert('Lisensi', 'Versi ini tidak memerlukan lisensi.', ui.ButtonSet.OK);
    return;
  }
  var info = licensePublicInfo_();
  var current = info.status ? ('Status saat ini: ' + info.status + (info.berlakuSampai ? ' (berlaku sampai ' + info.berlakuSampai + ')' : '') + '\n\n') : '';
  var ok = ui.alert('Lisensi', current + 'Masukkan kode lisensi baru?', ui.ButtonSet.YES_NO);
  if (ok === ui.Button.YES) promptAndActivateLicense_(ui);
}

function promptAndActivateLicense_(ui) {
  var res = ui.prompt('Kode Lisensi',
    'Masukkan kode lisensi dari penyedia aplikasi (format PSTK-XXXX-XXXX-XXXX-XXXX):', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return false;
  try {
    var data = activateLicense_(res.getResponseText());
    ui.alert('Lisensi aktif', 'Lisensi berhasil diaktifkan' +
      (data.berlakuSampai ? ' dan berlaku sampai ' + data.berlakuSampai : '') + '.', ui.ButtonSet.OK);
    return true;
  } catch (e) {
    ui.alert('Lisensi gagal diaktifkan', e.message, ui.ButtonSet.OK);
    return false;
  }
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
      report.problems.join('\n') + '\n\nJalankan menu "Perbarui Struktur Database" untuk memperbaiki (data tidak dihapus).', ui.ButtonSet.OK);
  }
}

function menuInfo() {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  var lic = licensePublicInfo_();
  SpreadsheetApp.getUi().alert('Info ' + APP.NAME,
    'Versi backend : ' + APP.VERSION + '\nVersi API : ' + APP.API_VERSION + '\nVersi skema : ' + APP.SCHEMA_VERSION +
    '\nSetup selesai : ' + (isSetupComplete_() ? 'ya' : 'belum') +
    '\nLisensi : ' + (lic.enabled ? (lic.status || 'belum diaktifkan') + (lic.berlakuSampai ? ' s.d. ' + lic.berlakuSampai : '') : 'tidak diperlukan') +
    '\n\nURL Web App : ' + (url || '(belum di-deploy)') +
    '\n\nCatatan: setelah memperbarui kode, buat versi deployment baru (Deploy > Manage deployments > Edit > New version) agar URL tetap sama.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

// ---------- Logika setup (tanpa UI, dapat diuji) ----------

/**
 * Buat sheet/kolom yang belum ada, isi SETTINGS default, dan buat akun admin
 * pertama jika belum ada akun. Idempoten: aman dijalankan berulang kali.
 */
function setupDatabase_() {
  return withLock_(function () {
    var counts = ensureSheets_();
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

    var jenis = Table_('JENIS_KOLEKSI');
    if (!jenis.all().length) {
      jenis.insertMany(DEFAULT_JENIS_KOLEKSI.map(function (j, i) {
        return {
          jenisKoleksiId: newId_('JK'), kode: j[0], nama: j[1], kelompok: j[2], urutan: i + 1, status: 'aktif',
          createdAt: now, createdBy: 'setup', updatedAt: now, updatedBy: 'setup'
        };
      }));
    }

    var admin = createFirstAccountIfNone_('admin', 'Admin Perpustakaan', ROLES.ADMIN);

    PropertiesService.getScriptProperties().setProperty('SETUP_COMPLETE', 'true');
    PropertiesService.getScriptProperties().setProperty('SCHEMA_APPLIED', String(APP.SCHEMA_VERSION));
    logActivity_({ systemActor: 'setup' }, 'system.setup', 'SETTINGS', '',
      'Setup database: ' + counts.sheetsCreated + ' sheet baru, ' + counts.columnsAdded + ' kolom baru' + (admin ? ', akun admin dibuat' : ''));

    return { sheetsCreated: counts.sheetsCreated, columnsAdded: counts.columnsAdded, admin: admin };
  });
}

/**
 * Pembaruan struktur otomatis: bila Code.gs baru membawa versi skema lebih tinggi,
 * sheet/kolom baru dibuat pada permintaan pertama (tanpa menu Setup). Data lama tidak diubah.
 * Pemeriksaan cepat lewat Script Properties; hanya berjalan sekali per versi.
 */
function autoMigrate_() {
  var props = PropertiesService.getScriptProperties();
  var want = String(APP.SCHEMA_VERSION);
  if (props.getProperty('SCHEMA_APPLIED') === want) return;
  withLock_(function () {
    if (props.getProperty('SCHEMA_APPLIED') === want) return;
    var counts = ensureSheets_();
    writeSettings_({ schemaVersion: want }, 'migrasi');
    props.setProperty('SCHEMA_APPLIED', want);
    if (counts.sheetsCreated || counts.columnsAdded) {
      logActivity_({ systemActor: 'migrasi' }, 'system.migrate', 'SETTINGS', '',
        'Pembaruan struktur ke skema ' + want + ': ' + counts.sheetsCreated + ' sheet baru, ' + counts.columnsAdded + ' kolom baru');
    }
  });
  resetDbCache_();
}

function installTriggers_() {
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'cleanupSessions';
  });
  if (!exists) {
    ScriptApp.newTrigger('cleanupSessions').timeBased().everyDays(1).atHour(2).create();
  }
}
