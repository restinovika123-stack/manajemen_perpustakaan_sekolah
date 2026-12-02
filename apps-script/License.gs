/**
 * Lisensi (sisi sekolah).
 *
 * - Saat setup, pemilik spreadsheet memasukkan kode lisensi. Kode dikirim ke
 *   Pusat Lisensi bersama "instanceId" (acak, disimpan di Script Properties).
 *   Pusat mengikat kode ke instanceId pertama, sehingga satu kode tidak bisa
 *   dipakai di banyak salinan spreadsheet.
 * - Status lisensi disimpan di Script Properties dan dicek ulang ke pusat
 *   setiap LICENSE_CHECK_HOURS. Jika pusat tidak terjangkau, aplikasi tetap
 *   berjalan selama LICENSE_GRACE_DAYS sejak pengecekan terakhir yang berhasil.
 * - Yang dikirim ke pusat hanya: kode lisensi, instanceId, nama sekolah, NPSN,
 *   versi backend, dan jumlah akun. Data perpustakaan tidak pernah dikirim.
 *
 * Catatan jujur: kode Apps Script dapat dilihat dan diubah oleh pemilik
 * spreadsheet. Pemeriksaan lisensi adalah pengendali administratif, bukan DRM.
 */

var LICENSE_PROP_KEY = 'LICENSE_KEY';
var LICENSE_PROP_INSTANCE = 'LICENSE_INSTANCE_ID';
var LICENSE_PROP_STATE = 'LICENSE_STATE';
var LICENSE_KEY_PATTERN = /^PSTK(-[A-Z0-9]{4}){4}$/;

function licensingEnabled_() {
  return !!APP.LICENSE_SERVER_URL;
}

function getInstanceId_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(LICENSE_PROP_INSTANCE);
  if (!id) {
    id = Utilities.getUuid();
    props.setProperty(LICENSE_PROP_INSTANCE, id);
  }
  return id;
}

function readLicenseState_() {
  var raw = PropertiesService.getScriptProperties().getProperty(LICENSE_PROP_STATE);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function saveLicenseState_(state) {
  PropertiesService.getScriptProperties().setProperty(LICENSE_PROP_STATE, JSON.stringify(state));
}

function normalizeLicenseKey_(kode) {
  return String(kode || '').trim().toUpperCase().replace(/\s+/g, '');
}

/** Kirim pengecekan ke Pusat Lisensi. Melempar Error bila pusat tidak terjangkau. */
function callLicenseServer_(kode) {
  var info = { namaSekolah: '', npsn: '' };
  var userCount = 0;
  if (isSetupComplete_()) {
    try {
      var s = readSettings_();
      info.namaSekolah = s.namaSekolah;
      info.npsn = s.npsn;
      userCount = Table_('USERS').all().length;
    } catch (e) { /* struktur belum lengkap — kirim tanpa info */ }
  }
  var body = {
    action: 'license.check',
    payload: {
      kodeLisensi: kode,
      instanceId: getInstanceId_(),
      namaSekolah: info.namaSekolah,
      npsn: info.npsn,
      version: APP.VERSION,
      jumlahAkun: userCount
    }
  };
  var res = UrlFetchApp.fetch(APP.LICENSE_SERVER_URL, {
    method: 'post',
    contentType: 'text/plain;charset=utf-8',
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
    followRedirects: true
  });
  if (res.getResponseCode() !== 200) throw new Error('Pusat lisensi merespons HTTP ' + res.getResponseCode());
  var json;
  try { json = JSON.parse(res.getContentText()); } catch (e) { throw new Error('Respons pusat lisensi tidak valid'); }
  if (!json.ok) throw new Error(json.error && json.error.message ? json.error.message : 'Pusat lisensi menolak permintaan');
  return json.data; // { status, berlakuSampai, pesan }
}

/** Aktivasi dari menu spreadsheet. Melempar Error dengan pesan yang bisa ditampilkan. */
function activateLicense_(kodeInput) {
  var kode = normalizeLicenseKey_(kodeInput);
  if (!LICENSE_KEY_PATTERN.test(kode)) {
    throw AppError_(ERR.VALIDATION, 'Format kode lisensi tidak sesuai. Contoh: PSTK-AB12-CD34-EF56-GH78');
  }
  var data;
  try {
    data = callLicenseServer_(kode);
  } catch (e) {
    throw AppError_(ERR.LICENSE_INACTIVE, 'Tidak dapat menghubungi pusat lisensi: ' + e.message + '. Periksa koneksi lalu coba lagi.');
  }
  if (data.status !== 'aktif') {
    throw AppError_(ERR.LICENSE_INACTIVE, data.pesan || 'Kode lisensi tidak dapat dipakai.');
  }
  var now = Date.now();
  PropertiesService.getScriptProperties().setProperty(LICENSE_PROP_KEY, kode);
  saveLicenseState_({
    status: data.status, berlakuSampai: data.berlakuSampai || '', pesan: data.pesan || '',
    lastOkAt: now, nextCheckAt: now + APP.LICENSE_CHECK_HOURS * 3600000, checkError: ''
  });
  return data;
}

function hasActiveLicense_() {
  var key = PropertiesService.getScriptProperties().getProperty(LICENSE_PROP_KEY);
  var state = readLicenseState_();
  return !!(key && state && state.status === 'aktif');
}

/** Perbarui status dari pusat bila sudah waktunya. Tidak melempar error jaringan. */
function refreshLicense_(force) {
  var key = PropertiesService.getScriptProperties().getProperty(LICENSE_PROP_KEY);
  if (!key) return null;
  var state = readLicenseState_() || {};
  var now = Date.now();
  if (!force && state.nextCheckAt && now < state.nextCheckAt) return state;
  try {
    var data = callLicenseServer_(key);
    state.status = data.status;
    state.berlakuSampai = data.berlakuSampai || '';
    state.pesan = data.pesan || '';
    state.checkError = '';
    if (data.status === 'aktif') state.lastOkAt = now;
    state.nextCheckAt = now + APP.LICENSE_CHECK_HOURS * 3600000;
  } catch (e) {
    state.checkError = e.message;
    state.nextCheckAt = now + APP.LICENSE_RETRY_MINUTES * 60000;
  }
  saveLicenseState_(state);
  return state;
}

/** Dipanggil sebelum setiap aksi API (kecuali system.info). */
function licenseGuard_() {
  if (!licensingEnabled_()) return;
  var key = PropertiesService.getScriptProperties().getProperty(LICENSE_PROP_KEY);
  if (!key) {
    throw AppError_(ERR.LICENSE_REQUIRED, 'Lisensi belum diaktifkan. Pemilik spreadsheet perlu menjalankan menu "Aktivasi / Ganti Kode Lisensi".');
  }
  var state = refreshLicense_(false) || {};
  if (state.status !== 'aktif') {
    throw AppError_(ERR.LICENSE_INACTIVE, (state.pesan || 'Lisensi tidak aktif.') + ' Hubungi penyedia aplikasi.');
  }
  if (state.berlakuSampai && todayLocal_() > state.berlakuSampai) {
    throw AppError_(ERR.LICENSE_INACTIVE, 'Masa berlaku lisensi berakhir pada ' + state.berlakuSampai + '. Hubungi penyedia aplikasi untuk memperpanjang.');
  }
  if (state.checkError && Date.now() - (state.lastOkAt || 0) > APP.LICENSE_GRACE_DAYS * 86400000) {
    throw AppError_(ERR.LICENSE_INACTIVE, 'Lisensi tidak dapat diverifikasi lebih dari ' + APP.LICENSE_GRACE_DAYS + ' hari. Periksa koneksi atau hubungi penyedia aplikasi.');
  }
}

/** Info lisensi untuk system.info / menu (tanpa kode lisensi). */
function licensePublicInfo_() {
  if (!licensingEnabled_()) return { enabled: false, status: '', berlakuSampai: '' };
  var state = readLicenseState_() || {};
  var hasKey = !!PropertiesService.getScriptProperties().getProperty(LICENSE_PROP_KEY);
  return { enabled: true, status: hasKey ? (state.status || '') : 'belum_aktif', berlakuSampai: state.berlakuSampai || '' };
}
