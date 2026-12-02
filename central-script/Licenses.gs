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

function licenseView_(lic) {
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
    createdAt: lic.createdAt
  };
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
  var items = Table_('LISENSI').all().map(licenseView_);
  items.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
  var weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  var summary = { total: items.length, aktif: 0, nonaktif: 0, kedaluwarsa: 0, belumDipakai: 0, aktif7Hari: 0 };
  items.forEach(function (l) {
    summary[l.statusEfektif]++;
    if (!l.terikat) summary.belumDipakai++;
    if (l.lastCheckAt && l.lastCheckAt >= weekAgo) summary.aktif7Hari++;
  });
  return { items: items, summary: summary };
}

function licensesCreate_(payload, ctx) {
  var namaPemegang = requireString_(payload, 'namaPemegang', { label: 'Nama pemegang', max: 120 });
  var kontak = optionalString_(payload, 'kontak', { label: 'Kontak', max: 120 });
  var namaSekolah = optionalString_(payload, 'namaSekolah', { label: 'Nama sekolah', max: 150 });
  var berlakuSampai = optionalDate_(payload, 'berlakuSampai', 'Berlaku sampai');
  var catatan = optionalString_(payload, 'catatan', { label: 'Catatan', max: 500 });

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
  logActivity_(ctx, 'licenses.create', 'LISENSI', lic.lisensiId, 'Membuat lisensi untuk ' + namaPemegang);
  return { license: licenseView_(lic) };
}

function licensesUpdate_(payload, ctx) {
  var id = requireString_(payload, 'lisensiId', { label: 'ID lisensi', max: 40 });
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
  if (!Object.keys(patch).length) return { license: licenseView_(lic) };

  patch.updatedAt = nowIso_();
  patch.updatedBy = ctx.user.userId;
  table.update(lic._row, patch);
  logActivity_(ctx, 'licenses.update', 'LISENSI', lic.lisensiId, 'Mengubah lisensi ' + lic.kodeLisensi, patch);
  Object.keys(patch).forEach(function (k) { lic[k] = patch[k]; });
  return { license: licenseView_(lic) };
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
  return { license: licenseView_(lic) };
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
