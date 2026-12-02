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
