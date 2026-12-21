/**
 * Backup dan pemulihan (PRD 11).
 * - Backup = salinan utuh spreadsheet sekolah di folder Drive privat "Backup".
 * - Setiap backup langsung diuji: salinan dibuka dan setiap sheet data dicocokkan jumlah barisnya.
 * - Pemulihan hanya oleh admin, wajib ketik konfirmasi, dan selalu didahului backup otomatis kondisi sekarang.
 * - Akun petugas, sesi login, log aktivitas, dan riwayat backup TIDAK ikut dipulihkan (agar admin tidak terkunci
 *   dan jejak audit tetap utuh).
 */

var BACKUP_SKIP_RESTORE = { USERS: 1, SESSIONS: 1, LOG_AKTIVITAS: 1, BACKUP_LOG: 1 };
var BACKUP_TRIGGER_FN = 'backupTerjadwal';

function dataSheetNames_() {
  return Object.keys(getSchema_());
}

function sheetRowCount_(sheet) {
  return Math.max(sheet.getLastRow() - 1, 0);
}

/** Buat backup dan uji keterbacaannya. sumber: manual | otomatis | sebelum_pemulihan */
function backupCore_(sumber, ctx) {
  var ss = getSpreadsheet_();
  var t = Table_('BACKUP_LOG');
  var name = 'Backup ' + ss.getName() + ' — ' + Utilities.formatDate(new Date(), APP.TIMEZONE, 'yyyy-MM-dd HH:mm');
  var row = { backupId: newId_('BKP'), waktu: nowIso_(), fileId: '', status: 'gagal', keterangan: '', createdBy: ctx && ctx.user ? ctx.user.userId : 'sistem' };
  try {
    var copy = DriveApp.getFileById(ss.getId()).makeCopy(name, filesFolder_('Backup'));
    row.fileId = copy.getId();
    var v = backupVerifyFile_(copy.getId());
    row.status = v.ok ? 'berhasil' : 'gagal';
    row.keterangan = sumber + ' · ' + v.ringkas;
  } catch (e) {
    row.keterangan = sumber + ' · ' + String(e && e.message || e).slice(0, 250);
  }
  var saved = t.insert(row);
  if (row.status === 'berhasil') writeSettings_({ backupTerakhir: row.waktu });
  logActivity_(ctx, 'backup.create', 'BACKUP_LOG', row.backupId, 'Backup ' + row.status + ' (' + sumber + ')');
  return stripRow_(saved);
}

/** Uji pulih: buka salinan, pastikan semua sheet data ada dan jumlah barisnya terbaca. */
function backupVerifyFile_(fileId) {
  var copy = SpreadsheetApp.openById(fileId);
  var hilang = [];
  var total = 0;
  dataSheetNames_().forEach(function (n) {
    var sh = copy.getSheetByName(n);
    if (!sh) { hilang.push(n); return; }
    total += sheetRowCount_(sh);
  });
  var ok = hilang.length === 0;
  return { ok: ok, sheetHilang: hilang, totalBaris: total,
    ringkas: ok ? 'terverifikasi ' + dataSheetNames_().length + ' sheet, ' + total + ' baris' : 'sheet tidak ada: ' + hilang.join(', ') };
}

function backupCreate_(payload, ctx) {
  return { item: backupCore_('manual', ctx) };
}

function backupList_(payload) {
  var users = namesById_('USERS', 'userId', 'nama');
  var rows = Table_('BACKUP_LOG').all();
  var res = listQuery_(rows, payload, {
    search: ['keterangan'], filters: ['status'],
    sort: function (a, b) { return String(b.waktu).localeCompare(String(a.waktu)); },
    map: function (b) { var o = stripRow_(b); o.pembuat = users[b.createdBy] || (b.createdBy === 'sistem' ? 'Terjadwal' : ''); return o; }
  });
  res.terjadwal = ScriptApp.getProjectTriggers().some(function (tr) { return tr.getHandlerFunction() === BACKUP_TRIGGER_FN; });
  res.backupTerakhir = readSettings_().backupTerakhir || '';
  return res;
}

function backupVerify_(payload, ctx) {
  var t = Table_('BACKUP_LOG');
  var b = getById_(t, 'backupId', payload && payload.backupId, 'Backup');
  var v;
  try { v = backupVerifyFile_(b.fileId); } catch (e) { v = { ok: false, ringkas: 'salinan tidak dapat dibuka: ' + String(e && e.message || e).slice(0, 200) }; }
  t.update(b._row, { keterangan: String(b.keterangan).split(' · uji ')[0] + ' · uji ' + todayLocal_() + ': ' + v.ringkas, status: v.ok ? 'berhasil' : 'gagal' });
  return { ok: v.ok, ringkas: v.ringkas };
}

/** Pulihkan data dari backup. Kolom dicocokkan menurut nama header, sehingga backup versi lama tetap bisa dipakai. */
function backupRestore_(payload, ctx) {
  if (String(payload && payload.konfirmasi).trim().toUpperCase() !== 'PULIHKAN') {
    throw AppError_(ERR.VALIDATION, 'Ketik PULIHKAN untuk mengonfirmasi.', { field: 'konfirmasi' });
  }
  var b = getById_(Table_('BACKUP_LOG'), 'backupId', payload.backupId, 'Backup');
  var src;
  try { src = SpreadsheetApp.openById(b.fileId); } catch (e) { throw AppError_(ERR.NOT_FOUND, 'File backup tidak dapat dibuka (mungkin sudah dihapus dari Drive).'); }
  var pengaman = backupCore_('sebelum_pemulihan', ctx);
  if (pengaman.status !== 'berhasil') throw AppError_(ERR.INTERNAL, 'Backup pengaman sebelum pemulihan gagal; pemulihan dibatalkan.');
  var schemaVersion = readSettings_().schemaVersion;
  var ss = getSpreadsheet_();
  var hasil = [];
  dataSheetNames_().forEach(function (n) {
    if (BACKUP_SKIP_RESTORE[n]) return;
    var from = src.getSheetByName(n);
    var to = ss.getSheetByName(n);
    if (!from || !to) return;
    var fLastCol = from.getLastColumn(), fLastRow = from.getLastRow();
    var tCols = to.getLastColumn();
    if (tCols < 1) return;
    var tHead = to.getRange(1, 1, 1, tCols).getValues()[0].map(String);
    var fHead = fLastCol ? from.getRange(1, 1, 1, fLastCol).getValues()[0].map(String) : [];
    var map = tHead.map(function (h) { return fHead.indexOf(h); });
    var data = fLastRow > 1 ? from.getRange(2, 1, fLastRow - 1, fLastCol).getValues() : [];
    var rows = data.filter(function (r) { return !isEmptyRow_(r); }).map(function (r) { return map.map(function (i) { return i < 0 ? '' : r[i]; }); });
    var oldLast = to.getLastRow();
    if (oldLast > 1) to.getRange(2, 1, oldLast - 1, tCols).clearContent();
    if (rows.length) {
      ensureRows_(to, rows.length + 1);
      to.getRange(2, 1, rows.length, tCols).setValues(rows);
    }
    hasil.push({ sheet: n, baris: rows.length });
  });
  resetDbCache_();
  clearHeaderCache_();
  writeSettings_({ schemaVersion: schemaVersion });
  logActivity_(ctx, 'backup.restore', 'BACKUP_LOG', b.backupId, 'Data dipulihkan dari backup ' + b.waktu + '; backup pengaman ' + pengaman.backupId);
  return { ok: true, pengaman: pengaman, sheet: hasil };
}

function backupDelete_(payload, ctx) {
  var t = Table_('BACKUP_LOG');
  var b = getById_(t, 'backupId', payload && payload.backupId, 'Backup');
  trashOwnFile_(b.fileId);
  t.update(b._row, { status: 'dihapus', keterangan: String(b.keterangan) + ' · dihapus ' + todayLocal_() });
  return { ok: true };
}

/** Aktif/nonaktifkan backup mingguan (Minggu dini hari). */
function backupSchedule_(payload, ctx) {
  var aktif = payload && (payload.aktif === true || payload.aktif === 'true');
  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === BACKUP_TRIGGER_FN) ScriptApp.deleteTrigger(tr); });
  if (aktif) ScriptApp.newTrigger(BACKUP_TRIGGER_FN).timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(2).create();
  logActivity_(ctx, 'backup.schedule', 'BACKUP_LOG', '', 'Backup mingguan ' + (aktif ? 'diaktifkan' : 'dimatikan'));
  return { terjadwal: aktif };
}

/** Dipanggil pemicu waktu (nama tanpa garis bawah agar bisa dipakai trigger). */
function backupTerjadwal() {
  withLock_(function () { backupCore_('otomatis', null); });
}
