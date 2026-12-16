/** Pengaturan sekolah (sheet SETTINGS, format key-value). */

var SETTING_RULES = {
  namaSekolah: { max: 150 },
  npsn: { max: 8, pattern: /^[0-9]{8}$/, patternMessage: 'NPSN harus 8 digit angka.' },
  jenjang: { oneOf: ['SD', 'SMP', 'SMA', 'SMK'] },
  alamat: { max: 300 },
  kabupatenKota: { max: 100 },
  provinsi: { max: 100 },
  kepalaSekolah: { max: 100 },
  nipKepalaSekolah: { max: 30 },
  namaPerpustakaan: { max: 150 },
  kepalaPerpustakaan: { max: 100 },
  nipKepalaPerpustakaan: { max: 30 },
  lamaPinjamHari: { integer: [1, 90] },
  maksPinjamPerAnggota: { integer: [1, 20] },
  dendaAktif: { oneOf: ['true', 'false'] },
  dendaPerHari: { integer: [0, 100000] },
  jedaKunjunganMenit: { integer: [0, 1440] },
  // Revisi 1.1 — sirkulasi
  maksPinjamGuru: { integer: [1, 30] },
  batasDendaPerBuku: { integer: [0, 1000000] },
  maksPerpanjangan: { integer: [0, 5] },
  lamaPerpanjanganHari: { integer: [1, 60] },
  perpanjangSaatTerlambat: { oneOf: ['true', 'false'] },
  jenisKegiatan: { max: 500 },
  cetakKertas: { oneOf: ['A4', 'F4'] },
  cetakBarisKop: { max: 200 },
  cetakKotaTtd: { max: 60 },
  cetakTtdKiri: { oneOf: ['kepala_sekolah', 'tidak'] },
  cetakTtdKanan: { oneOf: ['kepala_perpustakaan', 'petugas', 'tidak'] },
  cetakNomorDokumen: { oneOf: ['true', 'false'] },
  cetakFormatNomor: { max: 60, pattern: /\{no\}/, patternMessage: 'Format nomor harus memuat {no}.' },
  cetakCatatanKaki: { max: 300 },
  peringkatTampil: { oneOf: ['penuh', 'inisial', 'sembunyi'] },
  hariTutup: { max: 13, pattern: /^([0-6](,[0-6])*)?$/, patternMessage: 'Hari tutup berupa angka 0–6 dipisah koma (0 = Minggu).' }
};

function readSettings_() {
  var out = {};
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) { out[k] = DEFAULT_SETTINGS[k]; });
  Table_('SETTINGS').all().forEach(function (r) {
    if (r.key) out[r.key] = r.value;
  });
  return out;
}

function settingsGet_(payload, ctx) {
  return { settings: readSettings_() };
}

function settingsUpdate_(payload, ctx) {
  var values = payload && payload.values;
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw AppError_(ERR.VALIDATION, 'Data pengaturan tidak valid.');
  }
  var clean = {};
  Object.keys(values).forEach(function (key) {
    var rule = SETTING_RULES[key];
    if (!rule) throw AppError_(ERR.VALIDATION, 'Pengaturan "' + key + '" tidak dapat diubah.', { field: key });
    var v = values[key];
    if (typeof v === 'boolean') v = String(v);
    if (rule.integer) {
      var n = Number(v);
      if (!isFinite(n) || Math.floor(n) !== n || n < rule.integer[0] || n > rule.integer[1]) {
        throw AppError_(ERR.VALIDATION, 'Nilai "' + key + '" harus bilangan bulat ' + rule.integer[0] + '–' + rule.integer[1] + '.', { field: key });
      }
      clean[key] = String(n);
    } else {
      clean[key] = optionalString_(values, key, {
        max: rule.max || 50, pattern: rule.pattern, patternMessage: rule.patternMessage, oneOf: rule.oneOf
      });
      if (key === 'dendaAktif' && v === '') clean[key] = 'false';
    }
  });

  writeSettings_(clean, ctx.user.userId);
  logActivity_(ctx, 'settings.update', 'SETTINGS', '', 'Mengubah pengaturan: ' + Object.keys(clean).join(', '), clean);
  return { settings: readSettings_() };
}

/** Tulis beberapa key sekaligus (update jika ada, tambah jika belum). */
function writeSettings_(values, actor) {
  var table = Table_('SETTINGS');
  var existing = {};
  table.all().forEach(function (r) { existing[r.key] = r._row; });
  var now = nowIso_();
  var inserts = [];
  Object.keys(values).forEach(function (key) {
    if (existing[key]) {
      table.update(existing[key], { value: values[key], updatedAt: now, updatedBy: actor });
    } else {
      inserts.push({ key: key, value: values[key], updatedAt: now, updatedBy: actor });
    }
  });
  table.insertMany(inserts);
}
