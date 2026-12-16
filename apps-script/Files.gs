/**
 * Berkas privat sekolah di Google Drive (foto kegiatan, sertifikat, dokumen kelembagaan, arsip laporan, backup).
 * Semua berkas disimpan di satu folder milik akun yang men-deploy Web App; tidak dibagikan ke siapa pun.
 * Frontend mengunggah sebagai base64 dan mengunduh lewat API (bukan tautan Drive), sehingga hak akses
 * tetap mengikuti login aplikasi.
 */

var FILE_MAX_BYTES = 5 * 1024 * 1024;
var FILE_MIME_OK = {
  'image/jpeg': 1, 'image/png': 1, 'image/webp': 1, 'application/pdf': 1,
  'application/msword': 1, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 1,
  'application/vnd.ms-excel': 1, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 1,
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 1,
  'text/csv': 1
};

/** Folder berkas (dibuat sekali). sub: nama sub-folder, mis. "Dokumentasi". */
function filesFolder_(sub) {
  var props = PropertiesService.getScriptProperties();
  var map = JSON.parse(props.getProperty('FILES_FOLDERS') || '{}');
  var root = null;
  if (map._root) { try { root = DriveApp.getFolderById(map._root); } catch (e) { root = null; map = {}; } }
  if (!root) {
    var s = readSettings_();
    root = DriveApp.createFolder('Pustaka Sekolah — Berkas' + (s.namaSekolah ? ' (' + s.namaSekolah + ')' : ''));
    map = { _root: root.getId() };
    props.setProperty('FILES_FOLDERS', JSON.stringify(map));
  }
  if (!sub) return root;
  if (map[sub]) { try { return DriveApp.getFolderById(map[sub]); } catch (e) { /* dibuat ulang */ } }
  var f = root.createFolder(sub);
  map[sub] = f.getId();
  props.setProperty('FILES_FOLDERS', JSON.stringify(map));
  return f;
}

function ownFolderIds_() {
  var map = JSON.parse(PropertiesService.getScriptProperties().getProperty('FILES_FOLDERS') || '{}');
  var out = {};
  Object.keys(map).forEach(function (k) { out[map[k]] = true; });
  return out;
}

/** file: { namaFile, mimeType, data (base64) } → { fileId, namaFile, mimeType, ukuran } */
function saveUpload_(file, sub, label) {
  if (!file || typeof file !== 'object' || !file.data) throw AppError_(ERR.VALIDATION, 'Berkas ' + (label || '') + ' belum dipilih.', { field: 'berkas' });
  var nama = String(file.namaFile || 'berkas').replace(/[\\\/:*?"<>|]+/g, '_').slice(0, 120);
  var mime = String(file.mimeType || '').toLowerCase();
  if (!FILE_MIME_OK[mime]) throw AppError_(ERR.VALIDATION, 'Jenis berkas tidak didukung. Gunakan JPG/PNG/WEBP, PDF, Word, Excel, atau PowerPoint.', { field: 'berkas' });
  var bytes;
  try { bytes = Utilities.base64Decode(String(file.data)); } catch (e) { throw AppError_(ERR.VALIDATION, 'Berkas rusak atau tidak terbaca.', { field: 'berkas' }); }
  if (bytes.length > FILE_MAX_BYTES) throw AppError_(ERR.VALIDATION, 'Ukuran berkas maksimal 5 MB.', { field: 'berkas' });
  var f = filesFolder_(sub).createFile(Utilities.newBlob(bytes, mime, nama));
  return { fileId: f.getId(), namaFile: nama, mimeType: mime, ukuran: bytes.length };
}

/** Pastikan fileId berada di folder berkas sekolah ini (mencegah membaca berkas Drive lain). */
function ownFile_(fileId) {
  if (!fileId) throw AppError_(ERR.NOT_FOUND, 'Berkas tidak ditemukan.');
  var f;
  try { f = DriveApp.getFileById(String(fileId)); } catch (e) { throw AppError_(ERR.NOT_FOUND, 'Berkas tidak ditemukan atau sudah dihapus dari Drive.'); }
  var own = ownFolderIds_();
  var it = f.getParents();
  while (it.hasNext()) { if (own[it.next().getId()]) return f; }
  throw AppError_(ERR.FORBIDDEN, 'Berkas ini bukan milik aplikasi perpustakaan.');
}

function filesDownload_(payload) {
  var f = ownFile_(payload && payload.fileId);
  var blob = f.getBlob();
  if (blob.getBytes().length > FILE_MAX_BYTES * 2) throw AppError_(ERR.VALIDATION, 'Berkas terlalu besar untuk dibuka lewat aplikasi; buka langsung dari Google Drive.');
  return { namaFile: f.getName(), mimeType: f.getMimeType(), data: Utilities.base64Encode(blob.getBytes()) };
}

/** Pindahkan berkas lama ke sampah Drive (bisa dipulihkan 30 hari). */
function trashOwnFile_(fileId) {
  if (!fileId) return;
  try { ownFile_(fileId).setTrashed(true); } catch (e) { /* abaikan berkas yang sudah tidak ada */ }
}
