// File hasil build (tools/build-gs.mjs) — JANGAN diedit. Sumber: apps-script/*.gs
// Backend sekolah untuk halaman /demo, dijalankan di browser di atas gas-env.js.
/* eslint-disable */
export function loadGas(G) {
  const { SpreadsheetApp, Utilities, CacheService, LockService, PropertiesService, ContentService, UrlFetchApp, DriveApp, ScriptApp, HtmlService, Session, console } = G;
/**
 * Pustaka Sekolah — backend sekolah v0.4.1
 * File gabungan hasil build (tools/build-gs.mjs). Jangan diedit langsung;
 * ubah sumbernya di repositori lalu build ulang.
 *
 * Cara pasang: buat salinan template dari penyedia aplikasi (kode ini sudah terpasang),
 * lalu menu "Pustaka Sekolah" → "▶ Pasang Otomatis".
 */

// ============================================================
// apps-script/Config.gs
// ============================================================

/**
 * @OnlyCurrentDoc
 * (Anotasi di atas membatasi izin script hanya ke spreadsheet ini, bukan seluruh Google Drive.)
 */

/**
 * Konfigurasi aplikasi (backend).
 *
 * Satu spreadsheet = satu sekolah. Script ini terikat (bound) ke spreadsheet
 * template yang disalin oleh setiap sekolah, lalu di-deploy sebagai Web App
 * oleh akun Google sekolah tersebut.
 */
var APP = {
  NAME: 'Pustaka Sekolah',
  VERSION: '0.4.1',
  // Naikkan jika kontrak API berubah tidak kompatibel. Frontend memeriksa nilai ini.
  API_VERSION: 1,
  SCHEMA_VERSION: 6,

  TIMEZONE: 'Asia/Jakarta',

  SESSION_HOURS: 8,
  SESSION_CACHE_SECONDS: 600,

  // PBKDF2-HMAC-SHA256. Disimpan per akun sehingga bisa dinaikkan tanpa merusak akun lama.
  PASSWORD_ITERATIONS: 1000,
  PASSWORD_MIN_LENGTH: 8,
  MAX_FAILED_LOGIN: 5,
  LOCK_MINUTES: 15,

  // URL Web App Pusat Lisensi milik penyedia aplikasi (berakhiran /exec).
  // Kosong = lisensi tidak diperiksa (untuk pengembangan / pemakaian sendiri).
  LICENSE_SERVER_URL: 'https://script.google.com/macros/s/AKfycbz2xUYPa8bt4vpSEuxPOiON-L6GsdpRKN4af7x3wfoyZxVSBq2KD4RCX8qDXVugOvMn2A/exec',
  LICENSE_CHECK_HOURS: 12,        // cek ulang ke pusat setiap 12 jam
  LICENSE_RETRY_MINUTES: 30,      // jika pusat tidak terjangkau, coba lagi 30 menit kemudian
  LICENSE_GRACE_DAYS: 7,          // tetap boleh dipakai selama ini bila pusat tidak terjangkau

  // Alamat aplikasi web (frontend), mis. https://pustaka-sekolah.pages.dev — diisi saat build
  // dari build.config.json. Dipakai dialog "Pasang Otomatis" untuk tombol "Buka aplikasi".
  APP_URL: 'https://pustaka-sekolah-delta.vercel.app',

  MAX_REQUEST_BYTES: 1024 * 1024,
  LOCK_WAIT_MS: 20000,
  IDEMPOTENCY_TTL_SECONDS: 600
};

var ROLES = {
  ADMIN: 'admin',     // petugas utama: juga mengelola akun petugas lain
  PETUGAS: 'petugas'
};

var STATUS_AKUN = {
  AKTIF: 'aktif',
  NONAKTIF: 'nonaktif'
};

// ============================================================
// apps-script/Admin.gs
// ============================================================

/**
 * Tahap 3 — administrasi perpustakaan (PRD 5.15–5.20, 5.33, 5.34, 5.35, 5.38).
 *
 * Sebagian besar modul berupa data catatan dengan pola sama (daftar, tambah, ubah, hapus, lampiran
 * berkas opsional). Pola itu ditulis sekali di sini; tiap modul cukup mendeskripsikan tabel, field,
 * dan kolom turunan untuk tampilan. Rute dibuat otomatis: <nama>.list | create | update | delete.
 */

var JENIS_DOKUMEN_LEMBAGA = ['SK pendirian perpustakaan', 'SK kepala/tenaga perpustakaan', 'Struktur organisasi', 'Visi dan misi',
  'Tata tertib', 'Kebijakan pengembangan koleksi', 'Rencana anggaran perpustakaan', 'Lainnya'];
var KATEGORI_JURNAL = ['pengolahan', 'layanan', 'pembinaan', 'administrasi', 'lainnya'];

/** Rentang hari sebelum masa berlaku habis yang dianggap "segera habis". */
var MASA_BERLAKU_PERINGATAN_HARI = 60;

function daysBetween_(a, b) { return Math.round((parseDate_(b) - parseDate_(a)) / 864e5); }

function namesById_(table, idField, nameField) {
  var out = {};
  Table_(table).all().forEach(function (r) { out[r[idField]] = r[nameField]; });
  return out;
}

function countByField_(table, field, where) {
  var out = {};
  Table_(table).all().forEach(function (r) { if (!where || where(r)) out[r[field]] = (out[r[field]] || 0) + 1; });
  return out;
}

function checkRange_(a, b, label) {
  if (a && b && b < a) throw AppError_(ERR.VALIDATION, (label || 'Tanggal selesai') + ' tidak boleh sebelum tanggal mulai.', { field: 'periodeSelesai' });
}

function adminResources_() {
  var today = todayLocal_();
  return {
    // ------------------------------------------------------------- 5.15 Program kerja
    programs: {
      table: 'PROGRAM_KERJA', id: 'programId', prefix: 'PRG', label: 'Program kerja',
      spec: {
        nama: { label: 'Nama program', req: true, max: 150 },
        tujuan: { label: 'Tujuan', max: 500 },
        sasaran: { label: 'Sasaran', max: 300 },
        jenisPeriode: { label: 'Jangka', oneOf: ['jangka_pendek', 'jangka_panjang'] },
        periodeMulai: { label: 'Mulai', type: 'date', req: true },
        periodeSelesai: { label: 'Selesai', type: 'date', req: true },
        penanggungJawab: { label: 'Penanggung jawab', max: 100 },
        indikator: { label: 'Indikator keberhasilan', max: 500 },
        target: { label: 'Target', max: 300 },
        rencanaWaktu: { label: 'Rencana waktu', max: 200 },
        anggaran: { label: 'Anggaran', type: 'number', min: 0 },
        status: { label: 'Status', oneOf: ['rencana', 'berjalan', 'selesai', 'batal'] }
      },
      defaults: { status: 'rencana', jenisPeriode: 'jangka_pendek' },
      validate: function (d) { checkRange_(d.periodeMulai, d.periodeSelesai); },
      search: ['nama', 'penanggungJawab', 'tujuan'], filters: ['status', 'jenisPeriode'],
      sort: function (a, b) { return String(b.periodeMulai).localeCompare(String(a.periodeMulai)); },
      where: function (r, p) { return !p.tahun || String(r.periodeMulai).slice(0, 4) <= p.tahun && String(r.periodeSelesai).slice(0, 4) >= p.tahun; },
      prepare: function () {
        return { keg: countByField_('KEGIATAN', 'programId'), done: countByField_('KEGIATAN', 'programId', function (k) { return k.status === 'terlaksana'; }) };
      },
      map: function (o, pre) { o.jumlahKegiatan = pre.keg[o.programId] || 0; o.kegiatanTerlaksana = pre.done[o.programId] || 0; return o; }
    },

    // ------------------------------------------------------------- 5.16 Kegiatan literasi
    activities: {
      table: 'KEGIATAN', id: 'kegiatanId', prefix: 'KGT', label: 'Kegiatan',
      spec: {
        programId: { label: 'Program', max: 40 },
        nama: { label: 'Nama kegiatan', req: true, max: 150 },
        jenis: { label: 'Jenis kegiatan', req: true, max: 60 },
        tanggal: { label: 'Tanggal', type: 'date', req: true },
        lokasi: { label: 'Lokasi', max: 100 },
        sasaran: { label: 'Sasaran/peserta', max: 200 },
        jumlahPeserta: { label: 'Jumlah peserta', type: 'number', int: true, min: 0 },
        deskripsi: { label: 'Deskripsi', max: 1000 },
        hasil: { label: 'Hasil kegiatan', max: 1000 },
        kendala: { label: 'Kendala', max: 500 },
        tindakLanjut: { label: 'Tindak lanjut', max: 500 },
        status: { label: 'Status', oneOf: ['rencana', 'terlaksana', 'batal'] }
      },
      defaults: { status: 'rencana' },
      validate: function (d) { if (d.programId) getById_(Table_('PROGRAM_KERJA'), 'programId', d.programId, 'Program kerja'); },
      search: ['nama', 'lokasi', 'jenis', 'sasaran'], filters: ['status', 'jenis', 'programId'],
      sort: function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)); },
      where: function (r, p) { return (!p.dari || r.tanggal >= p.dari) && (!p.sampai || r.tanggal <= p.sampai); },
      prepare: function () {
        return { prog: namesById_('PROGRAM_KERJA', 'programId', 'nama'), doc: countByField_('DOKUMENTASI', 'refId', function (d) { return d.refTipe === 'kegiatan'; }) };
      },
      map: function (o, pre) { o.programNama = pre.prog[o.programId] || ''; o.jumlahDokumentasi = pre.doc[o.kegiatanId] || 0; return o; },
      onDelete: function (row) {
        var t = Table_('DOKUMENTASI');
        t.all().filter(function (d) { return d.refTipe === 'kegiatan' && d.refId === row.kegiatanId; })
          .forEach(function (d) { trashOwnFile_(d.driveFileId); t.clear(d._row); });
      }
    },

    // ------------------------------------------------------------- 5.17 Evaluasi
    evaluations: {
      table: 'EVALUASI', id: 'evaluasiId', prefix: 'EVL', label: 'Evaluasi',
      spec: {
        periode: { label: 'Periode evaluasi', req: true, max: 60 },
        programId: { label: 'Program', max: 40 },
        indikator: { label: 'Indikator yang dievaluasi', req: true, max: 300 },
        target: { label: 'Target', max: 200 },
        realisasi: { label: 'Realisasi', max: 200 },
        capaian: { label: 'Capaian', max: 100 },
        kendala: { label: 'Kendala', max: 500 },
        rekomendasi: { label: 'Rekomendasi', max: 500 },
        tindakLanjut: { label: 'Tindak lanjut', max: 500 },
        penanggungJawab: { label: 'Penanggung jawab', max: 100 },
        tenggat: { label: 'Tenggat tindak lanjut', type: 'date' },
        status: { label: 'Status tindak lanjut', oneOf: ['belum', 'proses', 'selesai'] }
      },
      defaults: { status: 'belum' },
      validate: function (d) { if (d.programId) getById_(Table_('PROGRAM_KERJA'), 'programId', d.programId, 'Program kerja'); },
      search: ['periode', 'indikator', 'penanggungJawab', 'tindakLanjut'], filters: ['status', 'programId', 'periode'],
      sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); },
      prepare: function () { return { prog: namesById_('PROGRAM_KERJA', 'programId', 'nama') }; },
      map: function (o, pre) {
        o.programNama = pre.prog[o.programId] || '';
        o.terlambat = !!(o.tenggat && o.tenggat < today && o.status !== 'selesai');
        return o;
      }
    },

    // ------------------------------------------------------------- 5.18 Sarana-prasarana
    facilities: {
      table: 'SARPRAS', id: 'sarprasId', prefix: 'SPR', label: 'Sarana-prasarana', fileField: 'fotoFileId', folder: 'Sarana-Prasarana',
      spec: {
        nama: { label: 'Nama fasilitas', req: true, max: 150 },
        kategori: { label: 'Kategori', req: true, max: 60 },
        jumlah: { label: 'Jumlah', type: 'number', int: true, min: 0, req: true },
        kondisi: { label: 'Kondisi', oneOf: ['baik', 'rusak_ringan', 'rusak_berat'] },
        lokasi: { label: 'Lokasi', max: 100 },
        tahunPerolehan: { label: 'Tahun perolehan', type: 'number', int: true, min: 1950, maxNum: 2100 },
        catatan: { label: 'Catatan', max: 300 },
        status: { label: 'Status', oneOf: ['aktif', 'tidak_aktif'] }
      },
      defaults: { status: 'aktif', kondisi: 'baik' },
      search: ['nama', 'kategori', 'lokasi'], filters: ['kategori', 'kondisi', 'status'],
      sort: function (a, b) { return byText_('kategori')(a, b) || byText_('nama')(a, b); }
    },

    // ------------------------------------------------------------- 5.19 Tenaga perpustakaan
    staff: {
      table: 'TENAGA', id: 'tenagaId', prefix: 'TNG', label: 'Petugas',
      spec: {
        nama: { label: 'Nama', req: true, max: 100 },
        jabatan: { label: 'Jabatan/tugas', req: true, max: 100 },
        statusPenugasan: { label: 'Status penugasan', max: 60 },
        kualifikasi: { label: 'Kualifikasi pendidikan', max: 150 },
        userId: { label: 'Akun aplikasi', max: 40 },
        status: { label: 'Status', oneOf: ['aktif', 'nonaktif'] }
      },
      defaults: { status: 'aktif' },
      search: ['nama', 'jabatan', 'kualifikasi'], filters: ['status'],
      sort: byText_('nama'),
      prepare: function () { return { pel: countByField_('PELATIHAN', 'tenagaId') }; },
      map: function (o, pre) { o.jumlahPelatihan = pre.pel[o.tenagaId] || 0; return o; },
      onDelete: function (row) {
        if (Table_('PELATIHAN').all().some(function (p) { return p.tenagaId === row.tenagaId; })) {
          throw AppError_(ERR.CONFLICT, 'Petugas ini punya riwayat pelatihan. Ubah statusnya menjadi nonaktif saja.');
        }
      }
    },

    trainings: {
      table: 'PELATIHAN', id: 'pelatihanId', prefix: 'PLT', label: 'Pelatihan', fileField: 'sertifikatFileId', folder: 'Sertifikat Pelatihan',
      spec: {
        tenagaId: { label: 'Petugas', req: true, max: 40 },
        namaPelatihan: { label: 'Nama pelatihan', req: true, max: 200 },
        tanggal: { label: 'Tanggal', type: 'date', req: true },
        penyelenggara: { label: 'Penyelenggara', max: 150 },
        catatan: { label: 'Catatan (jumlah JP, tingkat, dll.)', max: 300 }
      },
      validate: function (d) { if (d.tenagaId) getById_(Table_('TENAGA'), 'tenagaId', d.tenagaId, 'Petugas'); },
      search: ['namaPelatihan', 'penyelenggara'], filters: ['tenagaId'],
      sort: function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)); },
      prepare: function () { return { nama: namesById_('TENAGA', 'tenagaId', 'nama') }; },
      map: function (o, pre) { o.namaTenaga = pre.nama[o.tenagaId] || '(dihapus)'; return o; }
    },

    // ------------------------------------------------------------- 5.20 Kerja sama
    partnerships: {
      table: 'KERJA_SAMA', id: 'kerjaSamaId', prefix: 'KS', label: 'Kerja sama', fileField: 'dokumenFileId', folder: 'Kerja Sama',
      spec: {
        mitra: { label: 'Nama mitra', req: true, max: 150 },
        bentuk: { label: 'Bentuk kerja sama', req: true, max: 100 },
        tujuan: { label: 'Tujuan', max: 300 },
        periodeMulai: { label: 'Mulai', type: 'date' },
        periodeSelesai: { label: 'Selesai', type: 'date' },
        hasil: { label: 'Hasil kerja sama', max: 500 },
        status: { label: 'Status', oneOf: ['rencana', 'aktif', 'selesai'] }
      },
      defaults: { status: 'aktif' },
      validate: function (d) { checkRange_(d.periodeMulai, d.periodeSelesai); },
      search: ['mitra', 'bentuk', 'tujuan'], filters: ['status'],
      sort: function (a, b) { return String(b.periodeMulai).localeCompare(String(a.periodeMulai)); },
      map: function (o) {
        o.sisaHari = o.status === 'aktif' && o.periodeSelesai ? daysBetween_(today, o.periodeSelesai) : '';
        return o;
      }
    },

    // ------------------------------------------------------------- 5.33 Dokumen kelembagaan
    institutionDocs: {
      table: 'DOKUMEN_LEMBAGA', id: 'dokumenId', prefix: 'DOK', label: 'Dokumen', fileField: 'fileId', folder: 'Dokumen Kelembagaan',
      spec: {
        jenis: { label: 'Jenis dokumen', req: true, max: 60 },
        judul: { label: 'Judul', req: true, max: 200 },
        nomor: { label: 'Nomor', max: 100 },
        tanggal: { label: 'Tanggal', type: 'date' },
        berlakuSampai: { label: 'Berlaku sampai', type: 'date' },
        keterangan: { label: 'Keterangan', max: 300 },
        status: { label: 'Status', oneOf: ['aktif', 'tidak_berlaku'] }
      },
      defaults: { status: 'aktif' },
      validate: function (d) { if (d.tanggal && d.berlakuSampai) checkRange_(d.tanggal, d.berlakuSampai, 'Masa berlaku'); },
      search: ['judul', 'nomor', 'jenis'], filters: ['jenis', 'status'],
      sort: function (a, b) { return byText_('jenis')(a, b) || String(b.tanggal).localeCompare(String(a.tanggal)); },
      map: function (o) {
        o.masaBerlaku = '';
        if (o.status === 'aktif' && o.berlakuSampai) {
          var sisa = daysBetween_(today, o.berlakuSampai);
          o.sisaHari = sisa;
          o.masaBerlaku = sisa < 0 ? 'kedaluwarsa' : sisa <= MASA_BERLAKU_PERINGATAN_HARI ? 'segera_habis' : 'berlaku';
        }
        return o;
      }
    },

    // ------------------------------------------------------------- 5.38 Jurnal harian
    journal: {
      table: 'JURNAL_HARIAN', id: 'jurnalId', prefix: 'JRN', label: 'Entri jurnal', ownerField: 'userId',
      spec: {
        tanggal: { label: 'Tanggal', type: 'date', req: true },
        kategori: { label: 'Kategori tugas', req: true, oneOf: KATEGORI_JURNAL },
        uraian: { label: 'Uraian kegiatan', req: true, max: 500 },
        volume: { label: 'Volume', type: 'number', min: 0 },
        satuan: { label: 'Satuan', max: 30 },
        otomatis: { label: 'Otomatis', type: 'bool' }
      },
      beforeCreate: function (d, ctx) { d.userId = ctx.user.userId; d.namaSnapshot = ctx.user.nama; },
      search: ['uraian', 'namaSnapshot'], filters: ['kategori', 'userId'],
      where: function (r, p) { return !p.bulan || String(r.tanggal).slice(0, 7) === p.bulan; },
      sort: function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)) || String(b.createdAt).localeCompare(String(a.createdAt)); }
    },

    // ------------------------------------------------------------- 5.34 Akreditasi
    accIndicators: {
      table: 'INDIKATOR_AKREDITASI', id: 'indikatorId', prefix: 'IND', label: 'Indikator', deleteRole: ROLES.ADMIN,
      spec: {
        instrumen: { label: 'Instrumen', max: 60 },
        komponen: { label: 'Komponen', req: true, max: 100 },
        kode: { label: 'Kode', req: true, max: 20 },
        uraian: { label: 'Uraian indikator', req: true, max: 500 },
        buktiDisarankan: { label: 'Bukti yang disarankan', max: 500 },
        urutan: { label: 'Urutan', type: 'number', int: true, min: 0 },
        status: { label: 'Status', oneOf: ['aktif', 'nonaktif'] }
      },
      defaults: { status: 'aktif' },
      search: ['kode', 'uraian', 'komponen'], filters: ['komponen', 'status'],
      sort: function (a, b) { return (+a.urutan || 0) - (+b.urutan || 0) || byText_('kode')(a, b); },
      onDelete: function (row) {
        if (Table_('BUKTI_AKREDITASI').all().some(function (b) { return b.indikatorId === row.indikatorId; })) {
          throw AppError_(ERR.CONFLICT, 'Indikator ini sudah punya bukti. Nonaktifkan saja bila tidak dipakai.');
        }
      }
    },

    accEvidence: {
      table: 'BUKTI_AKREDITASI', id: 'buktiId', prefix: 'BKT', label: 'Bukti', fileField: 'fileId', folder: 'Bukti Akreditasi',
      spec: {
        indikatorId: { label: 'Indikator', req: true, max: 40 },
        jenisBukti: { label: 'Jenis bukti', req: true, oneOf: ['laporan', 'file', 'foto', 'catatan'] },
        referensi: { label: 'Referensi', max: 300 },
        keterangan: { label: 'Keterangan', max: 500 },
        status: { label: 'Status', oneOf: ['draf', 'siap'] }
      },
      defaults: { status: 'siap' },
      validate: function (d) {
        if (d.indikatorId) getById_(Table_('INDIKATOR_AKREDITASI'), 'indikatorId', d.indikatorId, 'Indikator');
      },
      search: ['referensi', 'keterangan'], filters: ['indikatorId', 'jenisBukti'],
      sort: function (a, b) { return String(a.createdAt).localeCompare(String(b.createdAt)); }
    },

    // ------------------------------------------------------------- 5.35 Cek standar (konfigurasi indikator)
    standards: {
      table: 'STANDAR', id: 'standarId', prefix: 'STD', label: 'Indikator standar', deleteRole: ROLES.ADMIN,
      spec: {
        kode: { label: 'Kode', req: true, max: 30 },
        uraian: { label: 'Uraian', req: true, max: 300 },
        rumus: { label: 'Cara hitung', req: true, oneOf: Object.keys(STANDAR_RUMUS) },
        ambang: { label: 'Nilai ambang (minimal)', type: 'number', min: 0 },
        satuan: { label: 'Satuan', max: 30 },
        sumberAturan: { label: 'Sumber aturan', max: 300 },
        nilaiManual: { label: 'Nilai (isi manual)', max: 30 },
        aktif: { label: 'Aktif', type: 'bool' }
      },
      defaults: { aktif: true },
      search: ['kode', 'uraian', 'sumberAturan'], filters: [],
      sort: byText_('kode')
    }
  };
}

// ============================================================ Handler generik

function adminDef_(name) {
  var d = adminResources_()[name];
  if (!d) throw AppError_(ERR.INTERNAL, 'Modul tidak dikenal: ' + name);
  return d;
}

function adminList_(name, payload, ctx) {
  var d = adminDef_(name);
  payload = payload || {};
  var rows = Table_(d.table).all();
  if (d.where) rows = rows.filter(function (r) { return d.where(r, payload, ctx); });
  var pre = d.prepare ? d.prepare() : null;
  return listQuery_(rows, payload, {
    search: d.search, filters: d.filters, sort: d.sort,
    map: function (r) { var o = stripRow_(r); if (d.fileField) o.adaBerkas = !!r[d.fileField]; return d.map ? d.map(o, pre) : o; }
  });
}

function adminAttach_(d, data, payload, oldFileId) {
  if (!d.fileField) return;
  if (payload.berkas) {
    data[d.fileField] = saveUpload_(payload.berkas, d.folder).fileId;
    trashOwnFile_(oldFileId);
  } else if (payload.hapusBerkas === true || payload.hapusBerkas === 'true') {
    data[d.fileField] = '';
    trashOwnFile_(oldFileId);
  }
}

function adminCreate_(name, payload, ctx) {
  var d = adminDef_(name);
  var data = cleanFields_(payload, d.spec);
  Object.keys(d.defaults || {}).forEach(function (k) { if (data[k] === '' || data[k] === undefined) data[k] = d.defaults[k]; });
  if (d.validate) d.validate(data, null);
  if (d.beforeCreate) d.beforeCreate(data, ctx);
  adminAttach_(d, data, payload || {}, '');
  data[d.id] = newId_(d.prefix);
  var row = Table_(d.table).insert(Object.assign(data, auditNew_(ctx)));
  logActivity_(ctx, name + '.create', d.table, row[d.id], d.label + ' ditambahkan');
  return { item: stripRow_(row) };
}

function adminOwnRow_(d, row, ctx) {
  if (d.ownerField && ctx.user.role !== ROLES.ADMIN && row[d.ownerField] !== ctx.user.userId) {
    throw AppError_(ERR.FORBIDDEN, 'Hanya pemilik entri atau admin yang boleh mengubahnya.');
  }
}

function adminUpdate_(name, payload, ctx) {
  var d = adminDef_(name);
  var t = Table_(d.table);
  var row = getById_(t, d.id, payload && payload[d.id], d.label);
  adminOwnRow_(d, row, ctx);
  var patch = cleanFields_(payload, d.spec, true);
  if (d.validate) d.validate(Object.assign({}, stripRow_(row), patch), row);
  adminAttach_(d, patch, payload, d.fileField ? row[d.fileField] : '');
  return { item: applyUpdate_(t, row, patch, ctx) };
}

function adminDelete_(name, payload, ctx) {
  var d = adminDef_(name);
  var t = Table_(d.table);
  var row = getById_(t, d.id, payload && payload[d.id], d.label);
  if (d.ownerField) adminOwnRow_(d, row, ctx);
  else if (ctx.user.role !== ROLES.ADMIN) throw AppError_(ERR.FORBIDDEN, 'Menghapus data hanya dapat dilakukan admin.');
  if (d.onDelete) d.onDelete(row);
  if (d.fileField) trashOwnFile_(row[d.fileField]);
  t.clear(row._row);
  logActivity_(ctx, name + '.delete', d.table, row[d.id], d.label + ' dihapus');
  return { ok: true };
}

/** Berkas lampiran satu baris (sertifikat, dokumen, foto sarpras, bukti). */
function adminFile_(name, payload) {
  var d = adminDef_(name);
  var row = getById_(Table_(d.table), d.id, payload && payload[d.id], d.label);
  if (!d.fileField || !row[d.fileField]) throw AppError_(ERR.NOT_FOUND, 'Data ini tidak memiliki berkas.');
  return filesDownload_({ fileId: row[d.fileField] });
}

/** Rute untuk semua modul administrasi — digabungkan ke getRoutes_(). */
function adminRoutes_() {
  var out = {};
  Object.keys(adminResources_()).forEach(function (name) {
    out[name + '.list'] = { handler: function (p, c) { return adminList_(name, p, c); } };
    out[name + '.create'] = { handler: function (p, c) { return adminCreate_(name, p, c); }, lock: true, idempotent: true };
    out[name + '.update'] = { handler: function (p, c) { return adminUpdate_(name, p, c); }, lock: true, idempotent: true };
    out[name + '.delete'] = { handler: function (p, c) { return adminDelete_(name, p, c); }, lock: true, idempotent: true };
    out[name + '.file'] = { handler: function (p) { return adminFile_(name, p); } };
  });
  return out;
}

// ============================================================ Dokumentasi kegiatan (5.16)

function docsList_(payload) {
  payload = payload || {};
  var keg = indexBy_(Table_('KEGIATAN').all(), 'kegiatanId');
  var rows = Table_('DOKUMENTASI').all().filter(function (d) {
    if (payload.refId && d.refId !== payload.refId) return false;
    var k = keg[d.refId];
    if (payload.dari && (!k || k.tanggal < payload.dari)) return false;
    if (payload.sampai && (!k || k.tanggal > payload.sampai)) return false;
    return true;
  });
  return listQuery_(rows, payload, {
    search: ['namaFile', 'keterangan'], filters: ['refTipe'],
    sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); },
    map: function (d) {
      var o = stripRow_(d);
      var k = keg[d.refId];
      o.kegiatanNama = k ? k.nama : '(kegiatan dihapus)';
      o.kegiatanTanggal = k ? k.tanggal : '';
      o.foto = /^image\//.test(d.mimeType);
      return o;
    }
  });
}

function docsUpload_(payload, ctx) {
  var k = getById_(Table_('KEGIATAN'), 'kegiatanId', payload && payload.refId, 'Kegiatan');
  var up = saveUpload_(payload.berkas, 'Dokumentasi Kegiatan');
  var row = Table_('DOKUMENTASI').insert({
    dokumentasiId: newId_('DOC'), refTipe: 'kegiatan', refId: k.kegiatanId, namaFile: up.namaFile, driveFileId: up.fileId,
    mimeType: up.mimeType, ukuran: up.ukuran, keterangan: optionalString_(payload, 'keterangan', { label: 'Keterangan', max: 300 }),
    createdAt: nowIso_(), createdBy: ctx.user.userId
  });
  return { item: stripRow_(row) };
}

function docsFile_(payload) {
  var d = getById_(Table_('DOKUMENTASI'), 'dokumentasiId', payload && payload.dokumentasiId, 'Dokumentasi');
  return filesDownload_({ fileId: d.driveFileId });
}

function docsDelete_(payload, ctx) {
  var t = Table_('DOKUMENTASI');
  var d = getById_(t, 'dokumentasiId', payload && payload.dokumentasiId, 'Dokumentasi');
  if (ctx.user.role !== ROLES.ADMIN && d.createdBy !== ctx.user.userId) throw AppError_(ERR.FORBIDDEN, 'Hanya pengunggah atau admin yang boleh menghapus.');
  trashOwnFile_(d.driveFileId);
  t.clear(d._row);
  return { ok: true };
}

// ============================================================ Jurnal harian: isian otomatis & rekap (5.38)

function localDateOf_(iso) { return iso ? Utilities.formatDate(new Date(iso), APP.TIMEZONE, 'yyyy-MM-dd') : ''; }

/** Usulan entri jurnal dari aktivitas aplikasi petugas pada tanggal tertentu (belum disimpan). */
function journalSuggest_(payload, ctx) {
  var tgl = optionalString_(payload, 'tanggal', { max: 10 }) || todayLocal_();
  if (!DATE_RE.test(tgl)) throw AppError_(ERR.VALIDATION, 'Tanggal tidak valid.', { field: 'tanggal' });
  var me = ctx.user.userId;
  var mine = function (r) { return r.createdBy === me; };
  var created = function (table) { return Table_(table).all().filter(function (r) { return mine(r) && localDateOf_(r.createdAt) === tgl; }); };
  var pinjam = Table_('PEMINJAMAN').all().filter(function (h) { return mine(h) && h.tanggalPinjam === tgl && h.status !== 'batal'; });
  var kembali = Table_('PENGEMBALIAN').all().filter(function (h) { return mine(h) && h.tanggalKembali === tgl; });
  var kunjungan = Table_('KUNJUNGAN').recent('tanggal', tgl).filter(function (k) { return mine(k) && k.tanggal === tgl; });
  var kegiatan = Table_('KEGIATAN').all().filter(function (k) { return k.tanggal === tgl && k.status === 'terlaksana'; });
  var list = [
    ['pengolahan', 'Mengolah/mengatalogkan judul buku baru', created('BUKU').length, 'judul'],
    ['pengolahan', 'Menginput eksemplar dan nomor induk', created('EKSEMPLAR').length, 'eksemplar'],
    ['pengolahan', 'Perawatan/perbaikan koleksi', created('PERAWATAN').length, 'tindakan'],
    ['layanan', 'Melayani peminjaman buku', pinjam.reduce(function (s, h) { return s + (+h.jumlahBuku || 0); }, 0), 'buku'],
    ['layanan', 'Melayani pengembalian buku', kembali.reduce(function (s, h) { return s + (+h.jumlahBuku || 0); }, 0), 'buku'],
    ['layanan', 'Mencatat kunjungan perpustakaan', kunjungan.length, 'kunjungan'],
    ['pembinaan', 'Melaksanakan kegiatan literasi: ' + kegiatan.map(function (k) { return k.nama; }).join(', '), kegiatan.length, 'kegiatan'],
    ['administrasi', 'Mencatat usulan/pengadaan buku', created('USULAN_BUKU').length + created('PENGADAAN').length, 'dokumen']
  ];
  var sudah = {};
  Table_('JURNAL_HARIAN').all().forEach(function (j) { if (j.userId === me && j.tanggal === tgl) sudah[j.uraian] = true; });
  return {
    tanggal: tgl,
    items: list.filter(function (x) { return x[2] > 0; }).map(function (x) {
      return { kategori: x[0], uraian: x[1], volume: x[2], satuan: x[3], sudahDicatat: !!sudah[x[1]] };
    })
  };
}

/** Rekap bulanan jurnal untuk laporan kinerja. */
function journalRecap_(payload) {
  var bulan = optionalString_(payload, 'bulan', { max: 7 }) || todayLocal_().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw AppError_(ERR.VALIDATION, 'Bulan harus berformat YYYY-MM.', { field: 'bulan' });
  var rows = Table_('JURNAL_HARIAN').all().filter(function (j) {
    return String(j.tanggal).slice(0, 7) === bulan && (!payload.userId || j.userId === payload.userId);
  });
  var byUser = {};
  rows.forEach(function (j) {
    var u = byUser[j.userId] || (byUser[j.userId] = { userId: j.userId, nama: j.namaSnapshot, hari: {}, entri: 0, perKategori: {} });
    u.entri++;
    u.hari[j.tanggal] = true;
    var k = u.perKategori[j.kategori] || (u.perKategori[j.kategori] = { kategori: j.kategori, entri: 0, volume: {} });
    k.entri++;
    if (+j.volume) k.volume[j.satuan || ''] = (k.volume[j.satuan || ''] || 0) + (+j.volume);
  });
  return {
    bulan: bulan,
    petugas: Object.keys(byUser).map(function (id) {
      var u = byUser[id];
      return { userId: u.userId, nama: u.nama, entri: u.entri, hariTercatat: Object.keys(u.hari).length,
        perKategori: KATEGORI_JURNAL.filter(function (k) { return u.perKategori[k]; }).map(function (k) { return u.perKategori[k]; }) };
    }),
    entri: rows.sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); }).map(stripRow_)
  };
}

// ============================================================ Peringkat pembaca & kelas (5.39)

/**
 * basis: pinjam (buku dipinjam) | kunjungan; kelompok: anggota | kelas; jenis: siswa | guru | '' (semua)
 * tampil: penuh | inisial — inisial menyamarkan nama (kebijakan privasi sekolah).
 */
function rankingsGet_(payload) {
  payload = payload || {};
  var r = reportRange_(payload);
  var basis = payload.basis === 'kunjungan' ? 'kunjungan' : 'pinjam';
  var kelompok = payload.kelompok === 'kelas' ? 'kelas' : 'anggota';
  var jenis = payload.jenis || 'siswa';
  var limit = Math.min(Math.max(parseInt(payload.limit, 10) || 10, 3), 100);
  var members = indexBy_(Table_('ANGGOTA').all(), 'anggotaId');
  var events = [];
  if (basis === 'pinjam') {
    var heads = indexBy_(Table_('PEMINJAMAN').all().filter(function (h) { return h.status !== 'batal' && h.jenisPinjam !== 'paket' && r.has(h.tanggalPinjam); }), 'pinjamId');
    Table_('DETAIL_PINJAM').all().forEach(function (d) {
      var h = heads[d.pinjamId];
      if (h) events.push({ anggotaId: h.anggotaId, nama: h.anggotaNamaSnapshot, kelas: h.kelasSnapshot, jenis: h.jenisAnggotaSnapshot });
    });
  } else {
    Table_('KUNJUNGAN').all().forEach(function (k) {
      if (k.anggotaId && r.has(k.tanggal)) events.push({ anggotaId: k.anggotaId, nama: k.namaSnapshot, kelas: k.kelasSnapshot, jenis: k.jenisAnggotaSnapshot });
    });
  }
  events = events.filter(function (e) {
    var m = members[e.anggotaId];
    var j = (m && m.jenisAnggota) || e.jenis;
    return !jenis || j === jenis;
  });
  var agg = {};
  events.forEach(function (e) {
    var m = members[e.anggotaId] || {};
    var key = kelompok === 'kelas' ? (m.kelasSnapshot || e.kelas || '') : e.anggotaId;
    if (!key) return;
    var a = agg[key] || (agg[key] = { key: key, nama: kelompok === 'kelas' ? key : (m.nama || e.nama), kelas: m.kelasSnapshot || e.kelas || '', nomorInduk: m.nomorInduk || '', jumlah: 0, anggota: {} });
    a.jumlah++;
    a.anggota[e.anggotaId] = true;
  });
  var rows = Object.keys(agg).map(function (k) { return agg[k]; });
  if (kelompok === 'kelas') {
    var size = {};
    Table_('ANGGOTA').all().forEach(function (m) { if (m.status === 'aktif' && m.jenisAnggota === 'siswa' && m.kelasSnapshot) size[m.kelasSnapshot] = (size[m.kelasSnapshot] || 0) + 1; });
    rows.forEach(function (a) { a.jumlahSiswa = size[a.key] || 0; a.rataPerSiswa = a.jumlahSiswa ? Math.round(a.jumlah / a.jumlahSiswa * 10) / 10 : 0; a.anggotaAktif = Object.keys(a.anggota).length; });
  }
  rows.sort(function (a, b) { return b.jumlah - a.jumlah || String(a.nama).localeCompare(String(b.nama)); });
  var rank = 0, prev = null;
  rows = rows.slice(0, limit).map(function (a, i) {
    if (a.jumlah !== prev) { rank = i + 1; prev = a.jumlah; }
    var o = { peringkat: rank, nama: a.nama, kelas: a.kelas, jumlah: a.jumlah };
    if (kelompok === 'kelas') { o.jumlahSiswa = a.jumlahSiswa; o.rataPerSiswa = a.rataPerSiswa; o.anggotaAktif = a.anggotaAktif; }
    if (kelompok === 'anggota' && payload.tampil === 'inisial') {
      o.nama = String(a.nama).split(/\s+/).filter(Boolean).map(function (w) { return w.charAt(0).toUpperCase() + '.'; }).join(' ');
    }
    return o;
  });
  return { dari: r.dari, sampai: r.sampai, basis: basis, kelompok: kelompok, jenis: jenis, items: rows };
}

// ============================================================
// apps-script/Auth.gs
// ============================================================

/**
 * Autentikasi dan sesi.
 *
 * Password: PBKDF2-HMAC-SHA256 (salt acak per akun + pepper di Script Properties).
 * Sesi: token acak dikirim ke frontend; yang disimpan di sheet hanya SHA-256 token.
 */

var PEPPER_PROPERTY = 'PASSWORD_PEPPER';

function getPepper_() {
  var props = PropertiesService.getScriptProperties();
  var pepper = props.getProperty(PEPPER_PROPERTY);
  if (!pepper) {
    pepper = randomToken_();
    props.setProperty(PEPPER_PROPERTY, pepper);
  }
  return pepper;
}

function utf8Bytes_(text) {
  return Utilities.newBlob(String(text)).getBytes();
}

/** PBKDF2-HMAC-SHA256, satu blok (32 byte). Salt efektif = salt + pepper. */
function pbkdf2Sha256Hex_(password, salt, iterations) {
  var key = utf8Bytes_(password);
  var msg = utf8Bytes_(salt).concat([0, 0, 0, 1]);
  var u = Utilities.computeHmacSha256Signature(msg, key);
  var t = u.slice();
  for (var i = 1; i < iterations; i++) {
    u = Utilities.computeHmacSha256Signature(u, key);
    for (var j = 0; j < t.length; j++) t[j] ^= u[j];
  }
  return bytesToHex_(t);
}

function hashPassword_(password, salt, iterations) {
  return pbkdf2Sha256Hex_(password, salt + getPepper_(), iterations);
}

function makePasswordRecord_(password) {
  var salt = randomToken_().slice(0, 32);
  var iterations = APP.PASSWORD_ITERATIONS;
  return { passwordHash: hashPassword_(password, salt, iterations), salt: salt, iterations: iterations };
}

function validateNewPassword_(password) {
  if (typeof password !== 'string' || password.length < APP.PASSWORD_MIN_LENGTH) {
    throw AppError_(ERR.VALIDATION, 'Password minimal ' + APP.PASSWORD_MIN_LENGTH + ' karakter.', { field: 'newPassword' });
  }
  if (password.length > 128) {
    throw AppError_(ERR.VALIDATION, 'Password terlalu panjang (maksimal 128 karakter).', { field: 'newPassword' });
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw AppError_(ERR.VALIDATION, 'Password harus mengandung huruf dan angka.', { field: 'newPassword' });
  }
}

function normalizeUsername_(username) {
  return String(username || '').trim().toLowerCase();
}

function publicUser_(u) {
  return {
    userId: u.userId,
    username: u.username,
    nama: u.nama,
    role: u.role,
    status: u.status,
    mustChangePassword: !!u.mustChangePassword,
    lastLoginAt: u.lastLoginAt || ''
  };
}

// ---------- Handler ----------

function authLogin_(payload, ctx) {
  var username = normalizeUsername_(requireString_(payload, 'username', { label: 'Username', max: 64 }));
  var password = payload && typeof payload.password === 'string' ? payload.password : '';
  if (!password) throw AppError_(ERR.VALIDATION, 'Password wajib diisi.', { field: 'password' });
  if (password.length > 128) throw AppError_(ERR.VALIDATION, 'Username atau password salah.');

  var users = Table_('USERS');
  var user = users.findOne('username', username);
  var genericError = AppError_(ERR.UNAUTHENTICATED, 'Username atau password salah.');

  if (!user) {
    // Samakan waktu respons dengan akun yang ada agar username tidak mudah ditebak.
    hashPassword_(password, 'dummy-salt', APP.PASSWORD_ITERATIONS);
    throw genericError;
  }
  if (user.status !== STATUS_AKUN.AKTIF) {
    throw AppError_(ERR.FORBIDDEN, 'Akun tidak aktif. Hubungi admin perpustakaan sekolah.');
  }
  if (user.lockedUntil && user.lockedUntil > nowIso_()) {
    throw AppError_(ERR.LOCKED, 'Akun dikunci sementara karena terlalu banyak percobaan gagal. Coba lagi setelah ' + APP.LOCK_MINUTES + ' menit.');
  }

  var hash = hashPassword_(password, user.salt, user.iterations || APP.PASSWORD_ITERATIONS);
  if (!constantTimeEquals_(hash, user.passwordHash)) {
    var failed = (user.failedAttempts || 0) + 1;
    var patch = { failedAttempts: failed };
    if (failed >= APP.MAX_FAILED_LOGIN) {
      patch.failedAttempts = 0;
      patch.lockedUntil = addMinutesIso_(APP.LOCK_MINUTES);
      logActivity_({ user: user }, 'auth.locked', 'USERS', user.userId, 'Akun dikunci sementara setelah ' + failed + ' kali gagal login');
    }
    users.update(user._row, patch);
    throw genericError;
  }

  var now = nowIso_();
  users.update(user._row, { failedAttempts: 0, lockedUntil: '', lastLoginAt: now });

  var session = createSession_(user, payload.userAgent);
  logActivity_({ user: user }, 'auth.login', 'USERS', user.userId, 'Login berhasil');

  user.lastLoginAt = now;
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    user: publicUser_(user),
    mustChangePassword: !!user.mustChangePassword
  };
}

function createSession_(user, userAgent) {
  var token = randomToken_();
  var tokenHash = sha256Hex_(token);
  var now = nowIso_();
  var expiresAt = addMinutesIso_(APP.SESSION_HOURS * 60);
  var row = {
    sessionId: newId_('SES'),
    tokenHash: tokenHash,
    userId: user.userId,
    createdAt: now,
    expiresAt: expiresAt,
    lastSeenAt: now,
    revokedAt: '',
    userAgent: String(userAgent || '').slice(0, 200)
  };
  Table_('SESSIONS').insert(row);
  cacheSession_(tokenHash, row);
  return { token: token, expiresAt: expiresAt, sessionId: row.sessionId };
}

function cacheSession_(tokenHash, row) {
  CacheService.getScriptCache().put('sess:' + tokenHash, JSON.stringify({
    sessionId: row.sessionId, userId: row.userId, expiresAt: row.expiresAt, revokedAt: row.revokedAt || ''
  }), APP.SESSION_CACHE_SECONDS);
}

/**
 * Validasi token dan kembalikan konteks { user, session }.
 * Dipanggil router untuk setiap route non-publik.
 */
function requireSession_(token, route) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
    throw AppError_(ERR.UNAUTHENTICATED, 'Sesi tidak valid. Silakan login kembali.');
  }
  var tokenHash = sha256Hex_(token);
  var cache = CacheService.getScriptCache();
  var cached = cache.get('sess:' + tokenHash);
  var session = cached ? JSON.parse(cached) : null;

  if (!session) {
    var row = Table_('SESSIONS').findOne('tokenHash', tokenHash);
    if (!row) throw AppError_(ERR.UNAUTHENTICATED, 'Sesi tidak ditemukan. Silakan login kembali.');
    session = { sessionId: row.sessionId, userId: row.userId, expiresAt: row.expiresAt, revokedAt: row.revokedAt || '' };
    cacheSession_(tokenHash, session);
  }
  if (session.revokedAt) throw AppError_(ERR.UNAUTHENTICATED, 'Sesi sudah berakhir. Silakan login kembali.');
  if (session.expiresAt <= nowIso_()) throw AppError_(ERR.UNAUTHENTICATED, 'Sesi kedaluwarsa. Silakan login kembali.');

  var user = Table_('USERS').findOne('userId', session.userId);
  if (!user || user.status !== STATUS_AKUN.AKTIF) {
    throw AppError_(ERR.UNAUTHENTICATED, 'Akun tidak aktif. Silakan hubungi admin perpustakaan.');
  }
  if (user.mustChangePassword && !(route && route.allowWhenPasswordChangeRequired)) {
    throw AppError_(ERR.PASSWORD_CHANGE_REQUIRED, 'Anda harus mengganti password sementara terlebih dahulu.');
  }
  session.tokenHash = tokenHash;
  return { user: user, session: session };
}

function revokeSessionByHash_(tokenHash) {
  var sessions = Table_('SESSIONS');
  var rowNumber = sessions.findRowNumber('tokenHash', tokenHash);
  if (rowNumber) sessions.update(rowNumber, { revokedAt: nowIso_() });
  CacheService.getScriptCache().remove('sess:' + tokenHash);
}

/** Cabut semua sesi aktif milik user, kecuali tokenHash yang dikecualikan. */
function revokeUserSessions_(userId, exceptTokenHash) {
  var sessions = Table_('SESSIONS');
  var cache = CacheService.getScriptCache();
  var now = nowIso_();
  sessions.all().forEach(function (s) {
    if (s.userId !== userId || s.revokedAt || s.tokenHash === exceptTokenHash) return;
    sessions.update(s._row, { revokedAt: now });
    cache.remove('sess:' + s.tokenHash);
  });
}

function authLogout_(payload, ctx) {
  revokeSessionByHash_(ctx.session.tokenHash);
  logActivity_(ctx, 'auth.logout', 'USERS', ctx.user.userId, 'Logout');
  return { loggedOut: true };
}

function authMe_(payload, ctx) {
  return { user: publicUser_(ctx.user), expiresAt: ctx.session.expiresAt };
}

function authChangePassword_(payload, ctx) {
  var oldPassword = payload && typeof payload.oldPassword === 'string' ? payload.oldPassword : '';
  var newPassword = payload ? payload.newPassword : '';
  var user = ctx.user;

  var oldHash = hashPassword_(oldPassword, user.salt, user.iterations || APP.PASSWORD_ITERATIONS);
  if (!constantTimeEquals_(oldHash, user.passwordHash)) {
    throw AppError_(ERR.VALIDATION, 'Password lama salah.', { field: 'oldPassword' });
  }
  validateNewPassword_(newPassword);
  if (newPassword === oldPassword) {
    throw AppError_(ERR.VALIDATION, 'Password baru harus berbeda dari password lama.', { field: 'newPassword' });
  }

  var rec = makePasswordRecord_(newPassword);
  Table_('USERS').update(user._row, {
    passwordHash: rec.passwordHash, salt: rec.salt, iterations: rec.iterations,
    mustChangePassword: false, updatedAt: nowIso_(), updatedBy: user.userId
  });
  revokeUserSessions_(user.userId, ctx.session.tokenHash);
  logActivity_(ctx, 'auth.changePassword', 'USERS', user.userId, 'Password diganti; sesi lain dicabut');
  user.mustChangePassword = false;
  return { user: publicUser_(user) };
}

function authLogoutAll_(payload, ctx) {
  revokeUserSessions_(ctx.user.userId, ctx.session.tokenHash);
  logActivity_(ctx, 'auth.logoutAll', 'USERS', ctx.user.userId, 'Semua sesi lain dicabut');
  return { done: true };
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

/** Hapus baris sesi yang sudah kedaluwarsa/dicabut lebih dari 7 hari. Dijalankan trigger harian. */
function cleanupSessions() {
  withLock_(function () {
    var sessions = Table_('SESSIONS');
    var cutoff = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    var rows = sessions.all().filter(function (s) {
      return (s.revokedAt && s.revokedAt < cutoff) || (s.expiresAt && s.expiresAt < cutoff);
    });
    // Hapus dari bawah agar nomor baris di atasnya tidak bergeser.
    rows.sort(function (a, b) { return b._row - a._row; }).forEach(function (s) {
      sessions.deleteRow(s._row);
    });
  });
}

// ============================================================
// apps-script/Backup.gs
// ============================================================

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

// ============================================================
// apps-script/Books.gs
// ============================================================

/** Data buku (judul) dan eksemplar (salinan fisik) — PRD 5.3, 5.4. */

var STATUS_EKS = ['tersedia', 'dipinjam', 'di_kelas', 'perbaikan', 'rusak', 'hilang', 'dihapus'];
var STATUS_EKS_MANUAL = ['tersedia', 'perbaikan', 'rusak', 'hilang']; // yang boleh diubah langsung oleh petugas
var KONDISI_EKS = ['baik', 'rusak_ringan', 'rusak_berat'];

var BUKU_SPEC = {
  judul: { label: 'Judul', req: true, max: 300 },
  pengarang: { label: 'Pengarang', req: true, max: 200 },
  editorPenerjemah: { label: 'Editor/penerjemah', max: 200 },
  penerbit: { label: 'Penerbit', req: true, max: 150 },
  kotaTerbit: { label: 'Kota terbit', max: 80 },
  tahunTerbit: { label: 'Tahun terbit', type: 'number', int: true, min: 1800, maxNum: 2100, req: true },
  edisi: { label: 'Edisi/cetakan', max: 50 },
  isbn: { label: 'ISBN', max: 20, pattern: /^[0-9Xx-]{10,17}$/, patternMessage: 'ISBN hanya berisi angka, X, dan tanda hubung (10–13 digit).' },
  nomorKlasifikasi: { label: 'Nomor klasifikasi (DDC)', max: 30 },
  nomorPanggil: { label: 'Nomor panggil', max: 50 },
  kategoriId: { label: 'Kategori', req: true, max: 40 },
  jenisKoleksiId: { label: 'Jenis koleksi', req: true, max: 40 },
  bahasa: { label: 'Bahasa', max: 40 },
  jenjangPembaca: { label: 'Jenjang pembaca', max: 60 },
  deskripsi: { label: 'Deskripsi', max: 1000 }
};

var EKS_BATCH_SPEC = {
  jumlah: { label: 'Jumlah eksemplar', type: 'number', int: true, min: 1, maxNum: 500, req: true },
  tanggalPerolehan: { label: 'Tanggal perolehan', type: 'date', req: true },
  sumberPerolehan: { label: 'Sumber perolehan', max: 100 },
  hargaPerolehan: { label: 'Harga per eksemplar', type: 'number', min: 0, maxNum: 100000000 },
  lokasiRak: { label: 'Lokasi rak', max: 30 },
  kondisi: { label: 'Kondisi', oneOf: KONDISI_EKS }
};

var EKS_UPDATE_SPEC = {
  kodeBarcode: { label: 'Barcode', max: 40 },
  lokasiRak: { label: 'Lokasi rak', max: 30 },
  sumberPerolehan: { label: 'Sumber perolehan', max: 100 },
  hargaPerolehan: { label: 'Harga perolehan', type: 'number', min: 0, maxNum: 100000000 },
  tanggalPerolehan: { label: 'Tanggal perolehan', type: 'date' },
  kondisi: { label: 'Kondisi', oneOf: KONDISI_EKS },
  status: { label: 'Status', oneOf: STATUS_EKS_MANUAL },
  catatan: { label: 'Catatan', max: 300 }
};

/** Nomor panggil: klasifikasi + 3 huruf pengarang + 1 huruf judul (mis. "899.221 HIR l"). */
function buildCallNumber_(klasifikasi, pengarang, judul) {
  var p = String(pengarang || '').trim();
  var entry = p.indexOf(',') > 0 ? p.split(',')[0] : p.split(/\s+/).pop();
  var a = entry.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
  var words = String(judul || '').trim().split(/\s+/);
  if (words.length > 1 && /^(the|a|an)$/i.test(words[0])) words.shift();
  var j = (words[0] || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 1).toLowerCase();
  return [String(klasifikasi || '').trim(), a, j].filter(Boolean).join(' ');
}

function eksemplarCounts_() {
  var c = {};
  Table_('EKSEMPLAR').all().forEach(function (e) {
    if (e.status === 'dihapus') return;
    var x = c[e.bukuId] || (c[e.bukuId] = { total: 0, tersedia: 0, dipinjam: 0, bermasalah: 0 });
    x.total++;
    if (e.status === 'tersedia') x.tersedia++;
    else if (e.status === 'dipinjam' || e.status === 'di_kelas') x.dipinjam++;
    else x.bermasalah++;
  });
  return c;
}

function validateBookRefs_(data) {
  if (data.kategoriId) getById_(Table_('KATEGORI'), 'kategoriId', data.kategoriId, 'Kategori');
  if (data.jenisKoleksiId) getById_(Table_('JENIS_KOLEKSI'), 'jenisKoleksiId', data.jenisKoleksiId, 'Jenis koleksi');
}

/** Cari kemungkinan duplikat: ISBN sama, atau judul + pengarang sama (PRD 5.3). */
function findDuplicateBooks_(rows, data, exceptId) {
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
  var isbn = norm(data.isbn);
  return rows.filter(function (r) {
    if (r.bukuId === exceptId || r.status === 'arsip') return false;
    if (isbn && norm(r.isbn) === isbn) return true;
    return norm(r.judul) === norm(data.judul) && norm(r.pengarang) === norm(data.pengarang);
  }).map(function (r) { return { bukuId: r.bukuId, judul: r.judul, pengarang: r.pengarang, isbn: r.isbn }; });
}

function booksList_(payload) {
  var counts = eksemplarCounts_();
  var kat = indexBy_(Table_('KATEGORI').all(), 'kategoriId');
  var jenis = indexBy_(Table_('JENIS_KOLEKSI').all(), 'jenisKoleksiId');
  var p = Object.assign({}, payload);
  p.filters = Object.assign({ status: 'aktif' }, payload && payload.filters);
  if (p.filters.status === 'semua') delete p.filters.status;
  return listQuery_(Table_('BUKU').all(), p, {
    search: ['judul', 'pengarang', 'isbn', 'nomorKlasifikasi', 'penerbit'],
    filters: ['kategoriId', 'jenisKoleksiId', 'status', 'tahunTerbit'],
    sort: byText_('judul'),
    map: function (r) {
      var o = stripRow_(r);
      var c = counts[r.bukuId] || { total: 0, tersedia: 0, dipinjam: 0, bermasalah: 0 };
      o.eksTotal = c.total; o.eksTersedia = c.tersedia; o.eksDipinjam = c.dipinjam;
      o.kategoriNama = kat[r.kategoriId] ? kat[r.kategoriId].nama : '';
      o.jenisNama = jenis[r.jenisKoleksiId] ? jenis[r.jenisKoleksiId].nama : '';
      return o;
    }
  });
}

function booksGet_(payload) {
  var buku = getById_(Table_('BUKU'), 'bukuId', payload.bukuId, 'Buku');
  var eks = Table_('EKSEMPLAR').all().filter(function (e) { return e.bukuId === buku.bukuId; })
    .sort(byText_('nomorInduk')).map(stripRow_);
  var ids = {};
  eks.forEach(function (e) { ids[e.eksemplarId] = e.nomorInduk; });
  var riwayat = Table_('KONDISI_BUKU').all().filter(function (k) { return ids[k.eksemplarId] !== undefined; })
    .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }).slice(0, 30)
    .map(function (k) { var o = stripRow_(k); o.nomorInduk = ids[k.eksemplarId]; return o; });
  var kat = Table_('KATEGORI').findOne('kategoriId', buku.kategoriId);
  var jenis = Table_('JENIS_KOLEKSI').findOne('jenisKoleksiId', buku.jenisKoleksiId);
  var b = stripRow_(buku);
  b.kategoriNama = kat ? kat.nama : '';
  b.jenisNama = jenis ? jenis.nama : '';
  return { buku: b, eksemplar: eks, riwayat: riwayat };
}

function booksCreate_(payload, ctx) {
  var data = cleanFields_(payload, BUKU_SPEC);
  validateBookRefs_(data);
  var t = Table_('BUKU');
  var dup = findDuplicateBooks_(t.all(), data, null);
  if (dup.length && !payload.confirmDuplicate) {
    throw AppError_(ERR.CONFLICT, 'Kemungkinan buku duplikat: "' + dup[0].judul + '" sudah tercatat. Tambahkan eksemplar ke judul itu, atau lanjutkan jika memang edisi berbeda.', { duplicates: dup });
  }
  var batch = payload.eksemplar && Number(payload.eksemplar.jumlah) > 0 ? cleanFields_(payload.eksemplar, EKS_BATCH_SPEC) : null;
  data.bukuId = newId_('BK');
  data.status = 'aktif';
  if (!data.nomorPanggil) data.nomorPanggil = buildCallNumber_(data.nomorKlasifikasi, data.pengarang, data.judul);
  var row = t.insert(Object.assign(data, auditNew_(ctx)));
  var created = batch ? createCopies_(row, batch, ctx) : [];
  logActivity_(ctx, 'books.create', 'BUKU', row.bukuId, 'Buku "' + data.judul + '"' + (created.length ? ' + ' + created.length + ' eksemplar' : ''));
  return { buku: stripRow_(row), eksemplar: created };
}

function booksUpdate_(payload, ctx) {
  var t = Table_('BUKU');
  var row = getById_(t, 'bukuId', payload.bukuId, 'Buku');
  var patch = cleanFields_(payload, BUKU_SPEC, true);
  validateBookRefs_(patch);
  var merged = Object.assign({}, row, patch);
  if ((patch.isbn !== undefined || patch.judul !== undefined || patch.pengarang !== undefined) && !payload.confirmDuplicate) {
    var dup = findDuplicateBooks_(t.all(), merged, row.bukuId);
    if (dup.length) throw AppError_(ERR.CONFLICT, 'Kemungkinan buku duplikat: "' + dup[0].judul + '" sudah tercatat.', { duplicates: dup });
  }
  if (patch.nomorPanggil === '' || (patch.nomorPanggil === undefined && (patch.nomorKlasifikasi !== undefined || patch.pengarang !== undefined || patch.judul !== undefined))) {
    patch.nomorPanggil = buildCallNumber_(merged.nomorKlasifikasi, merged.pengarang, merged.judul);
  }
  var item = applyUpdate_(t, row, patch, ctx);
  logActivity_(ctx, 'books.update', 'BUKU', row.bukuId, 'Mengubah buku "' + item.judul + '"', patch);
  return { buku: item };
}

/** Arsipkan / pulihkan. Buku tidak dihapus permanen agar riwayat tetap utuh (PRD 5.3, 7.2). */
function booksSetStatus_(payload, ctx) {
  var t = Table_('BUKU');
  var row = getById_(t, 'bukuId', payload.bukuId, 'Buku');
  var status = requireString_(payload, 'status', { label: 'Status', oneOf: ['aktif', 'arsip'] });
  if (status === 'arsip') {
    var active = Table_('EKSEMPLAR').all().filter(function (e) {
      return e.bukuId === row.bukuId && (e.status === 'dipinjam' || e.status === 'di_kelas');
    }).length;
    if (active) throw AppError_(ERR.CONFLICT, 'Buku tidak dapat diarsipkan: ' + active + ' eksemplar masih dipinjam.');
  }
  var item = applyUpdate_(t, row, { status: status }, ctx);
  logActivity_(ctx, status === 'arsip' ? 'books.archive' : 'books.restore', 'BUKU', row.bukuId, (status === 'arsip' ? 'Mengarsipkan' : 'Memulihkan') + ' buku "' + row.judul + '"');
  return { buku: item };
}

// ---------- Eksemplar ----------

/** Nomor induk berurutan: NNNN/PUS/TAHUN (urutan berlanjut lintas tahun). Dipanggil di dalam lock. */
function nextInventoryNumbers_(count, tanggal) {
  var max = 0;
  Table_('EKSEMPLAR').all().forEach(function (e) {
    var n = parseInt(String(e.nomorInduk || ''), 10);
    if (isFinite(n) && n > max) max = n;
  });
  var year = String(tanggal || todayLocal_()).slice(0, 4);
  var out = [];
  for (var i = 1; i <= count; i++) {
    var seq = String(max + i);
    while (seq.length < 4) seq = '0' + seq;
    out.push(seq + '/PUS/' + year);
  }
  return out;
}

function createCopies_(buku, batch, ctx) {
  var numbers = nextInventoryNumbers_(batch.jumlah, batch.tanggalPerolehan);
  var audit = auditNew_(ctx);
  var rows = numbers.map(function (no) {
    return Object.assign({
      eksemplarId: newId_('EKS'), bukuId: buku.bukuId, nomorInduk: no, kodeBarcode: no.split('/')[0] + no.slice(-4),
      tanggalPerolehan: batch.tanggalPerolehan, sumberPerolehan: batch.sumberPerolehan || '',
      hargaPerolehan: batch.hargaPerolehan === '' ? '' : batch.hargaPerolehan, pengadaanId: batch.pengadaanId || '',
      lokasiRak: batch.lokasiRak || '', kondisi: batch.kondisi || 'baik', status: 'tersedia', catatan: ''
    }, audit);
  });
  return Table_('EKSEMPLAR').insertMany(rows).map(stripRow_);
}

function copiesCreate_(payload, ctx) {
  var buku = getById_(Table_('BUKU'), 'bukuId', payload.bukuId, 'Buku');
  if (buku.status === 'arsip') throw AppError_(ERR.CONFLICT, 'Buku diarsipkan. Pulihkan dulu sebelum menambah eksemplar.');
  var batch = cleanFields_(payload, EKS_BATCH_SPEC);
  var created = createCopies_(buku, batch, ctx);
  logActivity_(ctx, 'copies.create', 'EKSEMPLAR', buku.bukuId, created.length + ' eksemplar "' + buku.judul + '": ' +
    created[0].nomorInduk + (created.length > 1 ? ' – ' + created[created.length - 1].nomorInduk : ''));
  return { items: created };
}

function copiesList_(payload) {
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var rows = Table_('EKSEMPLAR').all().map(function (e) {
    var b = books[e.bukuId] || {};
    e.judul = b.judul || '';
    e.pengarang = b.pengarang || '';
    e.nomorPanggil = b.nomorPanggil || '';
    return e;
  });
  var p = Object.assign({}, payload);
  p.filters = Object.assign({}, payload && payload.filters);
  if (!p.filters.status) rows = rows.filter(function (e) { return e.status !== 'dihapus'; });
  return listQuery_(rows, p, {
    search: ['nomorInduk', 'kodeBarcode', 'judul', 'pengarang', 'lokasiRak'],
    filters: ['status', 'kondisi', 'bukuId', 'lokasiRak'],
    sort: byText_('nomorInduk')
  });
}

/** Cari satu eksemplar dari hasil pindai (barcode / nomor induk). Dipakai sirkulasi. */
function findCopyByCode_(code) {
  var c = String(code || '').trim();
  if (!c) return null;
  var t = Table_('EKSEMPLAR');
  return t.findOne('kodeBarcode', c) || t.findOne('nomorInduk', c) || t.findOne('eksemplarId', c);
}

function copiesUpdate_(payload, ctx) {
  var t = Table_('EKSEMPLAR');
  var row = getById_(t, 'eksemplarId', payload.eksemplarId, 'Eksemplar');
  var patch = cleanFields_(payload, EKS_UPDATE_SPEC, true);
  var statusChanged = patch.status !== undefined && patch.status !== row.status;
  var kondisiChanged = patch.kondisi !== undefined && patch.kondisi !== row.kondisi;
  if (statusChanged && (row.status === 'dipinjam' || row.status === 'di_kelas' || row.status === 'dihapus')) {
    throw AppError_(ERR.CONFLICT, 'Status eksemplar yang sedang dipinjam/dihapus diubah lewat transaksi, bukan di sini.', { field: 'status' });
  }
  if (patch.kodeBarcode) {
    var dup = t.findOne('kodeBarcode', patch.kodeBarcode);
    if (dup && dup.eksemplarId !== row.eksemplarId) throw AppError_(ERR.CONFLICT, 'Barcode sudah dipakai eksemplar ' + dup.nomorInduk + '.', { field: 'kodeBarcode' });
  }
  var alasan = optionalString_(payload, 'alasan', { label: 'Alasan', max: 300 });
  if ((statusChanged || kondisiChanged) && !alasan) {
    throw AppError_(ERR.VALIDATION, 'Alasan perubahan kondisi/status wajib diisi.', { field: 'alasan' });
  }
  if (statusChanged || kondisiChanged) {
    Table_('KONDISI_BUKU').insert({
      riwayatId: newId_('RK'), eksemplarId: row.eksemplarId,
      kondisiLama: row.kondisi, kondisiBaru: kondisiChanged ? patch.kondisi : row.kondisi,
      statusLama: row.status, statusBaru: statusChanged ? patch.status : row.status,
      tanggal: todayLocal_(), alasan: alasan, sumber: 'manual', referensiId: '', lampiranFileId: '',
      createdAt: nowIso_(), createdBy: ctx.user.userId
    });
  }
  var item = applyUpdate_(t, row, patch, ctx);
  logActivity_(ctx, 'copies.update', 'EKSEMPLAR', row.eksemplarId, 'Mengubah eksemplar ' + row.nomorInduk, Object.assign({ alasan: alasan }, patch));
  return { item: item };
}

// ============================================================
// apps-script/Circulation.gs
// ============================================================

/**
 * Sirkulasi: hari libur, peminjaman, perpanjangan, pengembalian, keterlambatan, denda
 * (PRD 5.8–5.10, 5.23, 5.24).
 *
 * Aturan inti:
 * - Stok tersedia selalu dihitung dari status eksemplar (PRD prinsip 4).
 * - Jatuh tempo yang jatuh pada hari tutup/libur digeser ke hari layanan berikutnya.
 * - Hari terlambat & denda hanya menghitung hari layanan.
 * - Transaksi tidak dihapus; pembatalan menyimpan alasan (PRD 7.2).
 */

// ---------------------------------------------------------------- Tanggal & hari layanan

function parseDate_(s) { return new Date(String(s).slice(0, 10) + 'T00:00:00Z'); }
function fmtDate_(d) { return d.toISOString().slice(0, 10); }
function addDays_(s, n) { var d = parseDate_(s); d.setUTCDate(d.getUTCDate() + n); return fmtDate_(d); }

/** Kalender layanan: hari tutup mingguan + tanggal libur. Dibaca sekali per permintaan. */
function serviceCalendar_() {
  var s = readSettings_();
  var closed = {};
  String(s.hariTutup || '').split(',').forEach(function (x) { if (x !== '') closed[+x] = true; });
  var libur = {};
  Table_('HARI_LIBUR').all().forEach(function (h) { if (h.tanggal) libur[h.tanggal] = h.keterangan || 'Libur'; });
  return {
    isOpen: function (date) { return !closed[parseDate_(date).getUTCDay()] && !libur[date]; },
    holiday: function (date) { return libur[date] || (closed[parseDate_(date).getUTCDay()] ? 'Tutup mingguan' : ''); }
  };
}

/** Geser tanggal ke hari layanan berikutnya bila jatuh pada hari tutup/libur. */
function nextOpenDay_(cal, date) {
  var d = date;
  for (var i = 0; i < 120 && !cal.isOpen(d); i++) d = addDays_(d, 1);
  return d;
}

/** Jatuh tempo = tanggal + n hari kalender, digeser ke hari layanan. */
function dueDate_(cal, start, days) { return nextOpenDay_(cal, addDays_(start, days)); }

/** Jumlah hari layanan setelah jatuh tempo sampai tanggal kembali (inklusif). */
function lateServiceDays_(cal, due, returnDate) {
  if (!due || returnDate <= due) return 0;
  var n = 0;
  var d = addDays_(due, 1);
  for (var i = 0; i < 3660 && d <= returnDate; i++) { if (cal.isOpen(d)) n++; d = addDays_(d, 1); }
  return n;
}

function fineFor_(settings, lateDays) {
  if (settings.dendaAktif !== 'true' || !lateDays) return 0;
  var f = lateDays * (Number(settings.dendaPerHari) || 0);
  var cap = Number(settings.batasDendaPerBuku) || 0;
  return cap > 0 ? Math.min(f, cap) : f;
}

/** Nomor transaksi berurutan per tahun: PJ-26-0001. Dipanggil di dalam lock. */
function nextNumber_(table, field, prefix, date) {
  var pre = prefix + '-' + String(date || todayLocal_()).slice(2, 4) + '-';
  var max = 0;
  Table_(table).all().forEach(function (r) {
    var v = String(r[field] || '');
    if (v.indexOf(pre) === 0) { var n = parseInt(v.slice(pre.length), 10); if (n > max) max = n; }
  });
  var seq = String(max + 1);
  while (seq.length < 4) seq = '0' + seq;
  return pre + seq;
}

// ---------------------------------------------------------------- Hari libur

var LIBUR_SPEC = {
  tanggal: { label: 'Tanggal', type: 'date', req: true },
  keterangan: { label: 'Keterangan', req: true, max: 120 },
  jenis: { label: 'Jenis', oneOf: ['nasional', 'sekolah', 'semester'] }
};

function holidaysList_(payload) {
  var year = String((payload && payload.tahun) || todayLocal_().slice(0, 4));
  var rows = Table_('HARI_LIBUR').all().filter(function (h) { return String(h.tanggal).slice(0, 4) === year || String(h.tanggal).slice(0, 4) === String(+year + 1); });
  rows.sort(byText_('tanggal'));
  return { items: rows.map(stripRow_), hariTutup: readSettings_().hariTutup };
}

function holidaysCreate_(payload, ctx) {
  var data = cleanFields_(payload, LIBUR_SPEC);
  var t = Table_('HARI_LIBUR');
  var dari = data.tanggal;
  var sampai = optionalString_(payload, 'sampai', { label: 'Sampai tanggal', max: 10 }) || dari;
  if (!DATE_RE.test(sampai) || sampai < dari) throw AppError_(ERR.VALIDATION, '"Sampai tanggal" harus sama atau setelah tanggal mulai.', { field: 'sampai' });
  var existing = {};
  t.all().forEach(function (h) { existing[h.tanggal] = true; });
  var rows = [];
  for (var d = dari, i = 0; d <= sampai && i < 120; d = addDays_(d, 1), i++) {
    if (existing[d]) continue;
    rows.push(Object.assign({ liburId: newId_('LBR'), tanggal: d, keterangan: data.keterangan, jenis: data.jenis || 'sekolah' }, auditNew_(ctx)));
  }
  t.insertMany(rows);
  logActivity_(ctx, 'holidays.create', 'HARI_LIBUR', '', 'Libur ' + data.keterangan + ' (' + rows.length + ' hari)');
  return { added: rows.length };
}

function holidaysDelete_(payload, ctx) {
  var t = Table_('HARI_LIBUR');
  var row = getById_(t, 'liburId', payload.liburId, 'Hari libur');
  t.deleteRow(row._row);
  logActivity_(ctx, 'holidays.delete', 'HARI_LIBUR', row.liburId, 'Menghapus libur ' + row.tanggal + ' ' + row.keterangan);
  return { deleted: true };
}

/**
 * Libur nasional bertanggal tetap. Libur yang mengikuti kalender Hijriah/Imlek/Saka dan cuti bersama
 * berubah tiap tahun sesuai SKB Menteri — petugas menambahkannya sendiri.
 */
function holidaysImportFixed_(payload, ctx) {
  var year = String(payload.tahun || todayLocal_().slice(0, 4));
  if (!/^\d{4}$/.test(year)) throw AppError_(ERR.VALIDATION, 'Tahun tidak valid.');
  var fixed = [['01-01', 'Tahun Baru Masehi'], ['05-01', 'Hari Buruh Internasional'], ['06-01', 'Hari Lahir Pancasila'],
    ['08-17', 'Hari Kemerdekaan RI'], ['12-25', 'Hari Raya Natal']];
  var t = Table_('HARI_LIBUR');
  var existing = {};
  t.all().forEach(function (h) { existing[h.tanggal] = true; });
  var rows = fixed.filter(function (f) { return !existing[year + '-' + f[0]]; }).map(function (f) {
    return Object.assign({ liburId: newId_('LBR'), tanggal: year + '-' + f[0], keterangan: f[1], jenis: 'nasional' }, auditNew_(ctx));
  });
  t.insertMany(rows);
  logActivity_(ctx, 'holidays.import', 'HARI_LIBUR', '', 'Impor ' + rows.length + ' libur nasional tetap ' + year);
  return { added: rows.length };
}

// ---------------------------------------------------------------- Pencarian untuk layar transaksi

function memberLimit_(settings, anggota) {
  return anggota.jenisAnggota === 'siswa' ? (+settings.maksPinjamPerAnggota || 3) : (+settings.maksPinjamGuru || +settings.maksPinjamPerAnggota || 3);
}

/** Pinjaman aktif seorang anggota (detail berstatus dipinjam), dengan hari terlambat. */
function activeLoansOf_(anggotaId, cal, today) {
  var loans = Table_('PEMINJAMAN').all().filter(function (p) { return p.anggotaId === anggotaId && p.status !== 'batal'; });
  var ids = {};
  loans.forEach(function (p) { ids[p.pinjamId] = p; });
  return Table_('DETAIL_PINJAM').all().filter(function (d) { return ids[d.pinjamId] && d.status === 'dipinjam'; }).map(function (d) {
    var o = stripRow_(d);
    o.nomorTransaksi = ids[d.pinjamId].nomorTransaksi;
    o.jenisPinjam = ids[d.pinjamId].jenisPinjam || 'reguler';
    o.hariTerlambat = lateServiceDays_(cal, d.jatuhTempo, today);
    return o;
  });
}

/** Status anggota untuk langkah 1 peminjaman. */
function loansCheckMember_(payload) {
  var a = getById_(Table_('ANGGOTA'), 'anggotaId', payload.anggotaId, 'Anggota');
  var s = readSettings_();
  var cal = serviceCalendar_();
  var today = todayLocal_();
  var aktif = activeLoansOf_(a.anggotaId, cal, today);
  var reguler = aktif.filter(function (x) { return x.jenisPinjam !== 'paket'; });
  var limit = memberLimit_(s, a);
  var blocked = a.status !== 'aktif' ? 'Anggota berstatus ' + a.status + ' dan tidak dapat meminjam.'
    : (reguler.length >= limit ? 'Sudah mencapai batas ' + limit + ' buku. Kembalikan buku lebih dulu.' : '');
  return {
    anggota: stripRow_(a), pinjamanAktif: aktif, batas: limit, sisaKuota: Math.max(0, limit - reguler.length),
    terlambat: aktif.filter(function (x) { return x.hariTerlambat > 0; }).length,
    blocked: blocked,
    tanggalPinjam: today, jatuhTempo: dueDate_(cal, today, +s.lamaPinjamHari || 7), lamaPinjamHari: +s.lamaPinjamHari || 7
  };
}

/** Cari eksemplar dari hasil pindai untuk layar sirkulasi. */
function copiesLookup_(payload) {
  var e = findCopyByCode_(payload.code);
  if (!e) throw AppError_(ERR.NOT_FOUND, 'Eksemplar "' + String(payload.code || '').slice(0, 40) + '" tidak ditemukan. Periksa nomor induk/barcode.');
  var b = Table_('BUKU').findOne('bukuId', e.bukuId) || {};
  var out = { eksemplar: stripRow_(e), judul: b.judul, pengarang: b.pengarang, nomorPanggil: b.nomorPanggil, bukuStatus: b.status };
  if (e.status === 'dipinjam') {
    var d = Table_('DETAIL_PINJAM').all().filter(function (x) { return x.eksemplarId === e.eksemplarId && x.status === 'dipinjam'; })[0];
    var p = d ? Table_('PEMINJAMAN').findOne('pinjamId', d.pinjamId) : null;
    if (p) out.dipinjamOleh = { nama: p.anggotaNamaSnapshot, kelas: p.kelasSnapshot, jatuhTempo: d.jatuhTempo, pinjamId: p.pinjamId };
  }
  return out;
}

// ---------------------------------------------------------------- Peminjaman

function loansCreate_(payload, ctx) {
  var s = readSettings_();
  var cal = serviceCalendar_();
  var today = todayLocal_();
  var a = getById_(Table_('ANGGOTA'), 'anggotaId', payload.anggotaId, 'Anggota');
  if (a.status !== 'aktif') throw AppError_(ERR.CONFLICT, 'Anggota berstatus ' + a.status + ' dan tidak dapat meminjam.');
  var codes = Array.isArray(payload.eksemplar) ? payload.eksemplar : [];
  if (!codes.length) throw AppError_(ERR.VALIDATION, 'Pilih minimal satu buku.', { field: 'eksemplar' });
  if (codes.length > 50) throw AppError_(ERR.VALIDATION, 'Terlalu banyak buku dalam satu transaksi.');

  var tanggalPinjam = optionalString_(payload, 'tanggalPinjam', { max: 10 }) || today;
  if (!DATE_RE.test(tanggalPinjam) || tanggalPinjam > today) throw AppError_(ERR.VALIDATION, 'Tanggal pinjam tidak valid atau di masa depan.', { field: 'tanggalPinjam' });
  var jatuhTempo = optionalString_(payload, 'jatuhTempo', { max: 10 }) || dueDate_(cal, tanggalPinjam, +s.lamaPinjamHari || 7);
  if (!DATE_RE.test(jatuhTempo) || jatuhTempo < tanggalPinjam) throw AppError_(ERR.VALIDATION, 'Jatuh tempo harus pada atau setelah tanggal pinjam.', { field: 'jatuhTempo' });
  if (!cal.isOpen(jatuhTempo)) jatuhTempo = nextOpenDay_(cal, jatuhTempo);

  var limit = memberLimit_(s, a);
  var aktif = activeLoansOf_(a.anggotaId, cal, today).filter(function (x) { return x.jenisPinjam !== 'paket'; }).length;
  if (payload.jenisPinjam !== 'paket' && aktif + codes.length > limit) {
    throw AppError_(ERR.CONFLICT, 'Melebihi batas pinjaman: ' + a.nama + ' sedang meminjam ' + aktif + ' dari maksimal ' + limit + ' buku.');
  }

  var eksT = Table_('EKSEMPLAR');
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var seen = {};
  var copies = codes.map(function (c) {
    var e = findCopyByCode_(c);
    if (!e) throw AppError_(ERR.NOT_FOUND, 'Eksemplar "' + String(c).slice(0, 40) + '" tidak ditemukan.');
    if (seen[e.eksemplarId]) throw AppError_(ERR.VALIDATION, 'Eksemplar ' + e.nomorInduk + ' dipilih dua kali.');
    seen[e.eksemplarId] = true;
    var b = books[e.bukuId] || {};
    if (e.status !== 'tersedia') throw AppError_(ERR.CONFLICT, e.nomorInduk + ' — ' + (b.judul || '') + ' tidak tersedia (status: ' + e.status + ').');
    if (b.status === 'arsip') throw AppError_(ERR.CONFLICT, 'Buku "' + b.judul + '" diarsipkan.');
    return { e: e, b: b };
  });

  var audit = auditNew_(ctx);
  var pinjamId = newId_('PJ');
  var header = Table_('PEMINJAMAN').insert(Object.assign({
    pinjamId: pinjamId, nomorTransaksi: nextNumber_('PEMINJAMAN', 'nomorTransaksi', 'PJ', tanggalPinjam),
    anggotaId: a.anggotaId, anggotaNamaSnapshot: a.nama, kelasSnapshot: a.kelasSnapshot || '', jenisAnggotaSnapshot: a.jenisAnggota,
    tahunId: activeTahunId_(), tanggalPinjam: tanggalPinjam, jatuhTempo: jatuhTempo, jumlahBuku: copies.length,
    status: 'aktif', catatan: optionalString_(payload, 'catatan', { label: 'Catatan', max: 300 }), alasanBatal: '',
    requestId: ctx.requestId || '', jenisPinjam: payload.jenisPinjam === 'paket' ? 'paket' : 'reguler', distribusiId: payload.distribusiId || ''
  }, audit));
  var details = Table_('DETAIL_PINJAM').insertMany(copies.map(function (x) {
    return Object.assign({
      detailId: newId_('DP'), pinjamId: pinjamId, eksemplarId: x.e.eksemplarId, bukuId: x.e.bukuId,
      judulSnapshot: x.b.judul || '', nomorIndukSnapshot: x.e.nomorInduk, status: 'dipinjam', tanggalKembali: '',
      kondisiKembali: '', hariTerlambat: '', denda: '', pengembalianId: '', jatuhTempo: jatuhTempo, jumlahPerpanjangan: 0, dendaStatus: ''
    }, audit);
  }));
  copies.forEach(function (x) { eksT.update(x.e._row, { status: 'dipinjam', updatedAt: audit.updatedAt, updatedBy: ctx.user.userId }); });
  logActivity_(ctx, 'loans.create', 'PEMINJAMAN', pinjamId, header.nomorTransaksi + ': ' + copies.length + ' buku untuk ' + a.nama);
  return { pinjaman: stripRow_(header), detail: details.map(stripRow_), anggota: { nama: a.nama, kelas: a.kelasSnapshot, nomorInduk: a.nomorInduk } };
}

function loanStatus_(header, details, today) {
  if (header.status === 'batal') return 'batal';
  var aktif = details.filter(function (d) { return d.status === 'dipinjam'; });
  if (!aktif.length) return 'selesai';
  return aktif.some(function (d) { return d.jatuhTempo < today; }) ? 'terlambat' : 'aktif';
}

function loansList_(payload) {
  var today = todayLocal_();
  var byLoan = {};
  Table_('DETAIL_PINJAM').all().forEach(function (d) { (byLoan[d.pinjamId] = byLoan[d.pinjamId] || []).push(d); });
  var p = payload || {};
  var f = p.filters || {};
  var rows = Table_('PEMINJAMAN').all().map(function (h) {
    var o = stripRow_(h);
    var det = byLoan[h.pinjamId] || [];
    o.statusEfektif = loanStatus_(h, det, today);
    o.kembali = det.filter(function (d) { return d.status !== 'dipinjam' && d.status !== 'batal'; }).length;
    o.judul = det.map(function (d) { return d.judulSnapshot; }).join('; ');
    return o;
  }).filter(function (o) {
    if (f.statusEfektif && o.statusEfektif !== f.statusEfektif) return false;
    if (f.dari && o.tanggalPinjam < f.dari) return false;
    if (f.sampai && o.tanggalPinjam > f.sampai) return false;
    return true;
  });
  return listQuery_(rows, { q: p.q, page: p.page, pageSize: p.pageSize, filters: { jenisPinjam: f.jenisPinjam } }, {
    search: ['nomorTransaksi', 'anggotaNamaSnapshot', 'kelasSnapshot', 'judul'], filters: ['jenisPinjam'],
    sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); },
    map: function (o) { return o; }
  });
}

function loansGet_(payload) {
  var h = getById_(Table_('PEMINJAMAN'), 'pinjamId', payload.pinjamId, 'Transaksi');
  var cal = serviceCalendar_();
  var s = readSettings_();
  var today = todayLocal_();
  var det = Table_('DETAIL_PINJAM').all().filter(function (d) { return d.pinjamId === h.pinjamId; }).map(function (d) {
    var o = stripRow_(d);
    if (d.status === 'dipinjam') {
      o.hariTerlambat = lateServiceDays_(cal, d.jatuhTempo, today);
      o.dendaBerjalan = fineFor_(s, o.hariTerlambat);
    }
    return o;
  });
  var o = stripRow_(h);
  o.statusEfektif = loanStatus_(h, det, today);
  var renew = Table_('PERPANJANGAN').all().filter(function (r) { return r.pinjamId === h.pinjamId; }).map(stripRow_);
  return { pinjaman: o, detail: det, perpanjangan: renew, maksPerpanjangan: +s.maksPerpanjangan || 0 };
}

/** Batalkan transaksi yang salah catat. Hanya bila belum ada buku yang dikembalikan. */
function loansCancel_(payload, ctx) {
  var t = Table_('PEMINJAMAN');
  var h = getById_(t, 'pinjamId', payload.pinjamId, 'Transaksi');
  if (h.status === 'batal') throw AppError_(ERR.CONFLICT, 'Transaksi sudah dibatalkan.');
  var alasan = requireString_(payload, 'alasan', { label: 'Alasan pembatalan', max: 300 });
  var dt = Table_('DETAIL_PINJAM');
  var det = dt.all().filter(function (d) { return d.pinjamId === h.pinjamId; });
  if (det.some(function (d) { return d.status !== 'dipinjam'; })) {
    throw AppError_(ERR.CONFLICT, 'Sebagian buku sudah dikembalikan; transaksi tidak dapat dibatalkan. Proses pengembalian sisa buku saja.');
  }
  var eksT = Table_('EKSEMPLAR');
  var now = nowIso_();
  det.forEach(function (d) {
    dt.update(d._row, { status: 'batal', updatedAt: now, updatedBy: ctx.user.userId });
    var e = eksT.findOne('eksemplarId', d.eksemplarId);
    if (e && e.status === 'dipinjam') eksT.update(e._row, { status: 'tersedia', updatedAt: now, updatedBy: ctx.user.userId });
  });
  applyUpdate_(t, h, { status: 'batal', alasanBatal: alasan }, ctx);
  logActivity_(ctx, 'loans.cancel', 'PEMINJAMAN', h.pinjamId, 'Membatalkan ' + h.nomorTransaksi + ': ' + alasan);
  return { cancelled: true };
}

/** Perpanjang jatuh tempo per buku (PRD 5.23). */
function loansRenew_(payload, ctx) {
  var s = readSettings_();
  var cal = serviceCalendar_();
  var today = todayLocal_();
  var max = +s.maksPerpanjangan || 0;
  if (!max) throw AppError_(ERR.CONFLICT, 'Perpanjangan tidak diaktifkan di Pengaturan › Aturan Peminjaman.');
  var ids = Array.isArray(payload.detailIds) ? payload.detailIds : [payload.detailId];
  var dt = Table_('DETAIL_PINJAM');
  var lama = +s.lamaPerpanjanganHari || 7;
  var out = [];
  var now = nowIso_();
  ids.forEach(function (id) {
    var d = getById_(dt, 'detailId', id, 'Detail pinjaman');
    if (d.status !== 'dipinjam') throw AppError_(ERR.CONFLICT, d.nomorIndukSnapshot + ' sudah tidak dipinjam.');
    if ((d.jumlahPerpanjangan || 0) >= max) throw AppError_(ERR.CONFLICT, d.judulSnapshot + ' sudah diperpanjang ' + max + ' kali (batas maksimal).');
    if (d.jatuhTempo < today && s.perpanjangSaatTerlambat !== 'true') {
      throw AppError_(ERR.CONFLICT, d.judulSnapshot + ' sudah terlambat; kembalikan dulu (perpanjangan saat terlambat tidak diizinkan).');
    }
    var base = d.jatuhTempo < today ? today : d.jatuhTempo;
    var baru = dueDate_(cal, base, lama);
    Table_('PERPANJANGAN').insert({
      perpanjanganId: newId_('PPJ'), detailId: d.detailId, pinjamId: d.pinjamId, jatuhTempoLama: d.jatuhTempo, jatuhTempoBaru: baru,
      alasan: optionalString_(payload, 'alasan', { max: 200 }), createdAt: now, createdBy: ctx.user.userId
    });
    dt.update(d._row, { jatuhTempo: baru, jumlahPerpanjangan: (d.jumlahPerpanjangan || 0) + 1, updatedAt: now, updatedBy: ctx.user.userId });
    out.push({ detailId: d.detailId, judul: d.judulSnapshot, jatuhTempoLama: d.jatuhTempo, jatuhTempoBaru: baru });
  });
  // Jatuh tempo header = jatuh tempo terakhir dari buku yang masih dipinjam.
  if (out.length) {
    var pinjamId = dt.findOne('detailId', out[0].detailId).pinjamId;
    var latest = dt.all().filter(function (d) { return d.pinjamId === pinjamId && d.status === 'dipinjam'; })
      .reduce(function (m, d) { return d.jatuhTempo > m ? d.jatuhTempo : m; }, '');
    var ht = Table_('PEMINJAMAN');
    var h = ht.findOne('pinjamId', pinjamId);
    ht.update(h._row, { jatuhTempo: latest, updatedAt: now, updatedBy: ctx.user.userId });
    logActivity_(ctx, 'loans.renew', 'PEMINJAMAN', pinjamId, 'Perpanjang ' + out.length + ' buku pada ' + h.nomorTransaksi, out);
  }
  return { items: out };
}

// ---------------------------------------------------------------- Pengembalian

/** Dari hasil pindai eksemplar atau nomor transaksi → transaksi beserta buku yang belum kembali. */
function returnsLookup_(payload) {
  var code = String(payload.code || '').trim();
  var pinjamId = payload.pinjamId || '';
  var focus = '';
  if (!pinjamId && /^PJ-\d{2}-\d+$/i.test(code)) {
    var h = Table_('PEMINJAMAN').findOne('nomorTransaksi', code.toUpperCase());
    if (!h) throw AppError_(ERR.NOT_FOUND, 'Transaksi ' + code + ' tidak ditemukan.');
    pinjamId = h.pinjamId;
  }
  if (!pinjamId) {
    var e = findCopyByCode_(code);
    if (!e) throw AppError_(ERR.NOT_FOUND, 'Eksemplar atau transaksi "' + code.slice(0, 40) + '" tidak ditemukan.');
    var d = Table_('DETAIL_PINJAM').all().filter(function (x) { return x.eksemplarId === e.eksemplarId && x.status === 'dipinjam'; })[0];
    if (!d) throw AppError_(ERR.CONFLICT, e.nomorInduk + ' tidak sedang dipinjam (status: ' + e.status + ').');
    pinjamId = d.pinjamId;
    focus = d.detailId;
  }
  var res = loansGet_({ pinjamId: pinjamId });
  res.focusDetailId = focus;
  res.dendaAktif = readSettings_().dendaAktif === 'true';
  return res;
}

var KONDISI_KEMBALI = ['baik', 'rusak_ringan', 'rusak_berat'];

function returnsProcess_(payload, ctx) {
  var s = readSettings_();
  var cal = serviceCalendar_();
  var today = todayLocal_();
  var ht = Table_('PEMINJAMAN');
  var h = getById_(ht, 'pinjamId', payload.pinjamId, 'Transaksi');
  if (h.status === 'batal') throw AppError_(ERR.CONFLICT, 'Transaksi sudah dibatalkan.');
  var items = Array.isArray(payload.items) ? payload.items : [];
  if (!items.length) throw AppError_(ERR.VALIDATION, 'Pilih minimal satu buku yang dikembalikan.');
  var tgl = optionalString_(payload, 'tanggalKembali', { max: 10 }) || today;
  if (!DATE_RE.test(tgl) || tgl > today || tgl < h.tanggalPinjam) throw AppError_(ERR.VALIDATION, 'Tanggal kembali tidak valid.', { field: 'tanggalKembali' });

  var dt = Table_('DETAIL_PINJAM');
  var eksT = Table_('EKSEMPLAR');
  var kondisiT = Table_('KONDISI_BUKU');
  var now = nowIso_();
  var pengembalianId = newId_('KB');
  var totalHari = 0;
  var totalDenda = 0;
  var done = items.map(function (it) {
    var d = getById_(dt, 'detailId', it.detailId, 'Detail pinjaman');
    if (d.pinjamId !== h.pinjamId) throw AppError_(ERR.VALIDATION, 'Buku bukan bagian dari transaksi ini.');
    if (d.status !== 'dipinjam') throw AppError_(ERR.CONFLICT, d.nomorIndukSnapshot + ' sudah dikembalikan.');
    var kondisi = KONDISI_KEMBALI.indexOf(it.kondisiKembali) >= 0 ? it.kondisiKembali : 'baik';
    var hari = lateServiceDays_(cal, d.jatuhTempo, tgl);
    var denda = fineFor_(s, hari);
    totalHari += hari;
    totalDenda += denda;
    dt.update(d._row, {
      status: 'kembali', tanggalKembali: tgl, kondisiKembali: kondisi, hariTerlambat: hari, denda: denda,
      dendaStatus: denda > 0 ? 'belum' : '', pengembalianId: pengembalianId, updatedAt: now, updatedBy: ctx.user.userId
    });
    var e = eksT.findOne('eksemplarId', d.eksemplarId);
    if (e) {
      var statusBaru = kondisi === 'rusak_berat' ? 'rusak' : 'tersedia';
      if (kondisi !== e.kondisi) {
        kondisiT.insert({
          riwayatId: newId_('RK'), eksemplarId: e.eksemplarId, kondisiLama: e.kondisi, kondisiBaru: kondisi,
          statusLama: e.status, statusBaru: statusBaru, tanggal: tgl, alasan: 'Kondisi saat dikembalikan' + (it.catatan ? ': ' + String(it.catatan).slice(0, 200) : ''),
          sumber: 'pengembalian', referensiId: pengembalianId, lampiranFileId: '', createdAt: now, createdBy: ctx.user.userId
        });
      }
      eksT.update(e._row, { status: statusBaru, kondisi: kondisi, updatedAt: now, updatedBy: ctx.user.userId });
    }
    return { detailId: d.detailId, judul: d.judulSnapshot, nomorInduk: d.nomorIndukSnapshot, kondisi: kondisi, hariTerlambat: hari, denda: denda };
  });
  var ret = Table_('PENGEMBALIAN').insert(Object.assign({
    pengembalianId: pengembalianId, pinjamId: h.pinjamId, tanggalKembali: tgl, jumlahBuku: done.length,
    totalHariTerlambat: totalHari, totalDenda: totalDenda, catatan: optionalString_(payload, 'catatan', { label: 'Catatan', max: 300 }),
    requestId: ctx.requestId || ''
  }, auditNew_(ctx)));
  var sisa = dt.all().filter(function (d) { return d.pinjamId === h.pinjamId && d.status === 'dipinjam'; }).length;
  if (!sisa) applyUpdate_(ht, h, { status: 'selesai' }, ctx);
  var nomor = 'KB-' + h.nomorTransaksi.slice(3);
  logActivity_(ctx, 'returns.process', 'PENGEMBALIAN', pengembalianId,
    done.length + ' buku kembali dari ' + h.nomorTransaksi + (totalDenda ? ', denda Rp ' + totalDenda : '') + (sisa ? ', sisa ' + sisa + ' buku' : ''));
  return {
    pengembalian: stripRow_(ret), nomor: nomor, items: done, sisa: sisa, totalDenda: totalDenda,
    pinjaman: { nomorTransaksi: h.nomorTransaksi, nama: h.anggotaNamaSnapshot, kelas: h.kelasSnapshot }
  };
}

// ---------------------------------------------------------------- Keterlambatan & denda

function overdueList_(payload) {
  var cal = serviceCalendar_();
  var s = readSettings_();
  var today = todayLocal_();
  var heads = indexBy_(Table_('PEMINJAMAN').all(), 'pinjamId');
  var rows = Table_('DETAIL_PINJAM').all().filter(function (d) {
    return d.status === 'dipinjam' && d.jatuhTempo && d.jatuhTempo < today && heads[d.pinjamId] && heads[d.pinjamId].status !== 'batal';
  }).map(function (d) {
    var h = heads[d.pinjamId];
    var hari = lateServiceDays_(cal, d.jatuhTempo, today);
    return {
      detailId: d.detailId, pinjamId: d.pinjamId, nomorTransaksi: h.nomorTransaksi, anggotaId: h.anggotaId,
      nama: h.anggotaNamaSnapshot, kelas: h.kelasSnapshot, jenisAnggota: h.jenisAnggotaSnapshot,
      judul: d.judulSnapshot, nomorInduk: d.nomorIndukSnapshot, jatuhTempo: d.jatuhTempo,
      hariTerlambat: hari, dendaBerjalan: fineFor_(s, hari), jenisPinjam: h.jenisPinjam || 'reguler'
    };
  });
  return listQuery_(rows, payload, {
    search: ['nama', 'kelas', 'judul', 'nomorInduk', 'nomorTransaksi'], filters: ['kelas', 'jenisAnggota'],
    sort: function (a, b) { return b.hariTerlambat - a.hariTerlambat; }, map: function (r) { return r; }
  });
}

function finesList_(payload) {
  var heads = indexBy_(Table_('PEMINJAMAN').all(), 'pinjamId');
  var rows = Table_('DETAIL_PINJAM').all().filter(function (d) { return d.dendaStatus === 'belum' && Number(d.denda) > 0; }).map(function (d) {
    var h = heads[d.pinjamId] || {};
    return { detailId: d.detailId, nomorTransaksi: h.nomorTransaksi, anggotaId: h.anggotaId, nama: h.anggotaNamaSnapshot, kelas: h.kelasSnapshot,
      judul: d.judulSnapshot, tanggalKembali: d.tanggalKembali, hariTerlambat: d.hariTerlambat, denda: d.denda };
  });
  return listQuery_(rows, payload, {
    search: ['nama', 'kelas', 'judul', 'nomorTransaksi'], filters: ['anggotaId'],
    sort: byText_('nama'), map: function (r) { return r; }
  });
}

/** Tandai denda lunas atau dibebaskan (kebijakan sekolah). */
function finesSettle_(payload, ctx) {
  var ids = Array.isArray(payload.detailIds) ? payload.detailIds : [];
  if (!ids.length) throw AppError_(ERR.VALIDATION, 'Pilih denda yang diselesaikan.');
  var cara = requireString_(payload, 'cara', { label: 'Penyelesaian', oneOf: ['lunas', 'dibebaskan'] });
  var dt = Table_('DETAIL_PINJAM');
  var now = nowIso_();
  var total = 0;
  ids.forEach(function (id) {
    var d = getById_(dt, 'detailId', id, 'Denda');
    if (d.dendaStatus !== 'belum') return;
    total += Number(d.denda) || 0;
    dt.update(d._row, { dendaStatus: cara, updatedAt: now, updatedBy: ctx.user.userId });
  });
  logActivity_(ctx, 'fines.settle', 'DETAIL_PINJAM', '', ids.length + ' denda ' + cara + ' (Rp ' + total + ')',
    { catatan: optionalString_(payload, 'catatan', { max: 200 }) });
  return { total: total };
}

/** Tambahan untuk dashboard: jatuh tempo hari ini/terlambat & transaksi terbaru. */
function circulationDashboard_() {
  var cal = serviceCalendar_();
  var today = todayLocal_();
  var heads = Table_('PEMINJAMAN').all().filter(function (p) { return p.status !== 'batal'; });
  var byId = indexBy_(heads, 'pinjamId');
  var group = {};
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    if (d.status !== 'dipinjam' || !byId[d.pinjamId] || !d.jatuhTempo || d.jatuhTempo > today) return;
    var h = byId[d.pinjamId];
    var g = group[h.anggotaId] || (group[h.anggotaId] = { nama: h.anggotaNamaSnapshot, kelas: h.kelasSnapshot, jumlah: 0, hari: 0 });
    g.jumlah++;
    g.hari = Math.max(g.hari, lateServiceDays_(cal, d.jatuhTempo, today));
  });
  var due = Object.keys(group).map(function (k) { return group[k]; }).sort(function (a, b) { return b.hari - a.hari; }).slice(0, 8);
  var recent = heads.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }).slice(0, 6).map(function (p) {
    return { nomor: p.nomorTransaksi, nama: p.anggotaNamaSnapshot + (p.kelasSnapshot ? ' (' + p.kelasSnapshot + ')' : ''), tanggal: p.tanggalPinjam, status: p.status };
  });
  return { jatuhTempo: due, transaksiTerbaru: recent };
}

// ============================================================
// apps-script/Clearance.gs
// ============================================================

/**
 * Surat keterangan bebas pustaka (PRD 5.23) dan import anggota dari Dapodik/Excel (PRD 5.24).
 */

// ---------------------------------------------------------------- Bebas pustaka

/** Periksa kewajiban satu anggota: pinjaman aktif (termasuk buku paket), denda belum lunas. */
function clearanceCheckOne_(a, ctx2) {
  var c = ctx2 || clearanceContext_();
  var aktif = c.loansBy[a.anggotaId] || [];
  var denda = c.finesBy[a.anggotaId] || [];
  var totalDenda = denda.reduce(function (s, d) { return s + (+d.denda || 0); }, 0);
  var ganti = c.lossBy[a.anggotaId] || [];
  var masalah = [];
  if (aktif.length) masalah.push(aktif.length + ' buku belum dikembalikan');
  if (totalDenda) masalah.push('denda Rp' + totalDenda.toLocaleString('id-ID') + ' belum lunas');
  if (ganti.length) masalah.push(ganti.length + ' buku hilang/rusak belum diganti');
  return {
    anggotaId: a.anggotaId, nama: a.nama, nomorInduk: a.nomorInduk, kelas: a.kelasSnapshot || '', status: a.status,
    bebas: !masalah.length, masalah: masalah,
    pinjaman: aktif.map(function (d) { return { judul: d.judulSnapshot, nomorInduk: d.nomorIndukSnapshot, jatuhTempo: d.jatuhTempo, paket: d.paket }; }),
    denda: totalDenda,
    gantiRugi: ganti.map(function (g) { return { judul: g.judulSnapshot, nomorInduk: g.nomorIndukSnapshot, jenis: g.jenis }; })
  };
}

function clearanceContext_() {
  var heads = indexBy_(Table_('PEMINJAMAN').all().filter(function (p) { return p.status !== 'batal'; }), 'pinjamId');
  var loansBy = {};
  var finesBy = {};
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    var h = heads[d.pinjamId];
    if (!h) return;
    if (d.status === 'dipinjam') {
      (loansBy[h.anggotaId] = loansBy[h.anggotaId] || []).push(Object.assign({ paket: h.jenisPinjam === 'paket' }, d));
    }
    if (d.dendaStatus === 'belum' && +d.denda > 0) (finesBy[h.anggotaId] = finesBy[h.anggotaId] || []).push(d);
  });
  var lossBy = {};
  Table_('KEHILANGAN').all().forEach(function (k) { if (k.status === 'belum') (lossBy[k.anggotaId] = lossBy[k.anggotaId] || []).push(k); });
  return { loansBy: loansBy, finesBy: finesBy, lossBy: lossBy };
}

function clearanceCheck_(payload) {
  var a = payload.anggotaId ? getById_(Table_('ANGGOTA'), 'anggotaId', payload.anggotaId, 'Anggota') : findMemberByCode_(payload.code);
  if (!a) throw AppError_(ERR.NOT_FOUND, 'Anggota tidak ditemukan.');
  return clearanceCheckOne_(a);
}

/** Pemeriksaan massal: seluruh siswa aktif satu kelas atau satu tingkat (mis. kelas 9 menjelang kelulusan). */
function clearanceCheckBulk_(payload) {
  var kelasList = Table_('KELAS').all().filter(function (k) {
    if (payload.kelasId) return k.kelasId === payload.kelasId;
    return k.tahunId === activeTahunId_() && String(k.tingkat) === String(payload.tingkat || '');
  });
  if (!kelasList.length) throw AppError_(ERR.VALIDATION, 'Pilih kelas atau tingkat.');
  var ids = indexBy_(kelasList, 'kelasId');
  var c = clearanceContext_();
  var issued = {};
  Table_('BEBAS_PUSTAKA').all().forEach(function (b) { if (b.status === 'terbit') issued[b.anggotaId] = b.nomorSurat; });
  var rows = Table_('ANGGOTA').all().filter(function (a) { return ids[a.kelasId] && a.status === 'aktif'; })
    .sort(function (x, y) { return String(x.kelasSnapshot).localeCompare(String(y.kelasSnapshot), 'id', { numeric: true }) || String(x.nama).localeCompare(String(y.nama), 'id'); })
    .map(function (a) { var r = clearanceCheckOne_(a, c); r.nomorSurat = issued[a.anggotaId] || ''; return r; });
  return { items: rows, bebas: rows.filter(function (r) { return r.bebas; }).length, belum: rows.filter(function (r) { return !r.bebas; }).length };
}

function clearanceNumber_() {
  var y = todayLocal_().slice(0, 4);
  var re = /^(\d+)\//;
  var max = 0;
  Table_('BEBAS_PUSTAKA').all().forEach(function (b) {
    if (String(b.nomorSurat).slice(-4) !== y) return;
    var m = re.exec(String(b.nomorSurat));
    if (m && +m[1] > max) max = +m[1];
  });
  var n = String(max + 1);
  while (n.length < 3) n = '0' + n;
  return n + '/PUS/BP/' + y;
}

/** Terbitkan surat untuk satu atau beberapa anggota yang sudah bebas kewajiban. */
function clearanceIssue_(payload, ctx) {
  var ids = Array.isArray(payload.anggotaIds) ? payload.anggotaIds : (payload.anggotaId ? [payload.anggotaId] : []);
  if (!ids.length) throw AppError_(ERR.VALIDATION, 'Pilih anggota.');
  if (ids.length > 500) throw AppError_(ERR.VALIDATION, 'Maksimal 500 surat per proses.');
  var keperluan = optionalString_(payload, 'keperluan', { label: 'Keperluan', max: 100 }) || 'Kelulusan';
  var t = Table_('BEBAS_PUSTAKA');
  var at = Table_('ANGGOTA');
  var c = clearanceContext_();
  var existing = {};
  t.all().forEach(function (b) { if (b.status === 'terbit') existing[b.anggotaId] = b; });
  var out = [];
  var ditolak = [];
  ids.forEach(function (id) {
    var a = getById_(at, 'anggotaId', id, 'Anggota');
    var hasil = clearanceCheckOne_(a, c);
    if (!hasil.bebas) { ditolak.push({ nama: a.nama, masalah: hasil.masalah }); return; }
    if (existing[id] && !payload.terbitUlang) { out.push(stripRow_(existing[id])); return; }
    var row = t.insert(Object.assign({
      bebasPustakaId: newId_('BP'), nomorSurat: clearanceNumber_(), anggotaId: a.anggotaId, namaSnapshot: a.nama,
      kelasSnapshot: a.kelasSnapshot || '', keperluan: keperluan, tanggal: todayLocal_(),
      hasilPemeriksaan: { pinjaman: 0, denda: 0, diperiksaPada: nowIso_() }, status: 'terbit', arsipFileId: ''
    }, auditNew_(ctx)));
    existing[id] = row;
    out.push(stripRow_(row));
  });
  if (ids.length === 1 && ditolak.length) throw AppError_(ERR.CONFLICT, ditolak[0].nama + ' belum bebas pustaka: ' + ditolak[0].masalah.join(', ') + '.');
  if (out.length) logActivity_(ctx, 'clearance.issue', 'BEBAS_PUSTAKA', out[0].bebasPustakaId, out.length + ' surat bebas pustaka (' + keperluan + ')');
  var s = readSettings_();
  return {
    items: out, ditolak: ditolak,
    kop: { namaSekolah: s.namaSekolah, namaPerpustakaan: s.namaPerpustakaan, alamat: s.alamat, kabupatenKota: s.kabupatenKota,
      kepalaPerpustakaan: s.kepalaPerpustakaan, nipKepalaPerpustakaan: s.nipKepalaPerpustakaan }
  };
}

function clearanceList_(payload) {
  return listQuery_(Table_('BEBAS_PUSTAKA').all(), payload, {
    search: ['nomorSurat', 'namaSnapshot', 'kelasSnapshot', 'keperluan'], filters: ['status'],
    sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }
  });
}

// ---------------------------------------------------------------- Import anggota

var IMPORT_FIELDS = ['nomorInduk', 'nisn', 'nama', 'jenisAnggota', 'kelas', 'angkatan', 'kontak'];

/**
 * Import anggota dari baris yang sudah dipetakan di frontend (CSV/tempel dari Excel/ekspor Dapodik).
 * Cocokkan dengan NISN lalu nomor induk: ada → perbarui nama/kelas; tidak ada → tambah.
 * mode 'preview' tidak menulis apa pun.
 * Kolom sensitif (NIK, alamat, nama ibu, dsb.) tidak pernah dikirim/disimpan — frontend hanya mengirim IMPORT_FIELDS.
 */
function membersImport_(payload, ctx) {
  var rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (!rows.length) throw AppError_(ERR.VALIDATION, 'Tidak ada baris untuk diimpor.');
  if (rows.length > 2000) throw AppError_(ERR.VALIDATION, 'Maksimal 2.000 baris per impor.');
  var commit = payload.mode === 'commit';
  var jenisDefault = JENIS_ANGGOTA.indexOf(payload.jenisAnggota) >= 0 ? payload.jenisAnggota : 'siswa';
  var tahunId = activeTahunId_();
  var kelasByName = {};
  Table_('KELAS').all().forEach(function (k) { if (k.tahunId === tahunId) kelasByName[normRombel_(k.namaRombel)] = k; });
  var kelasMap = payload.kelasMap || {}; // { "VII A": "kelasId" } dari pemetaan rombel di layar

  var t = Table_('ANGGOTA');
  var all = t.all();
  var byNisn = {}, byInduk = {};
  all.forEach(function (a) { if (a.nisn) byNisn[a.nisn] = a; byInduk[String(a.nomorInduk)] = a; });

  var hasil = { baru: 0, diperbarui: 0, sama: 0, galat: [], rombelTakDikenal: {} };
  var inserts = [];
  var seen = {};
  var audit = auditNew_(ctx);
  rows.forEach(function (raw, i) {
    var r = {};
    IMPORT_FIELDS.forEach(function (f) { r[f] = raw && raw[f] !== undefined && raw[f] !== null ? String(raw[f]).trim() : ''; });
    var line = i + 2; // baris 1 = judul kolom
    if (!r.nisn && !r.nomorInduk) { hasil.galat.push({ baris: line, pesan: 'NIS/NISN kosong' }); return; }
    if (!r.nama) { hasil.galat.push({ baris: line, pesan: 'Nama kosong' }); return; }
    if (r.nisn && !/^\d{10}$/.test(r.nisn)) { hasil.galat.push({ baris: line, pesan: 'NISN "' + r.nisn.slice(0, 20) + '" bukan 10 digit' }); return; }
    if (r.nama.length > 120) { hasil.galat.push({ baris: line, pesan: 'Nama terlalu panjang' }); return; }
    var key = r.nisn || r.nomorInduk;
    if (seen[key]) { hasil.galat.push({ baris: line, pesan: 'Duplikat dengan baris ' + seen[key] }); return; }
    seen[key] = line;
    var jenis = JENIS_ANGGOTA.indexOf(r.jenisAnggota.toLowerCase()) >= 0 ? r.jenisAnggota.toLowerCase() : jenisDefault;
    var kelas = null;
    if (r.kelas) {
      var kid = kelasMap[r.kelas];
      kelas = kid ? Table_('KELAS').findOne('kelasId', kid) : kelasByName[normRombel_(r.kelas)];
      if (!kelas) { hasil.rombelTakDikenal[r.kelas] = (hasil.rombelTakDikenal[r.kelas] || 0) + 1; }
    }
    if (jenis === 'siswa' && !kelas) { if (!r.kelas) hasil.galat.push({ baris: line, pesan: 'Kelas kosong' }); return; }

    var ada = (r.nisn && byNisn[r.nisn]) || (r.nomorInduk && byInduk[r.nomorInduk]);
    if (ada) {
      var patch = {};
      if (r.nama && r.nama !== ada.nama) patch.nama = r.nama;
      if (kelas && kelas.kelasId !== ada.kelasId) { patch.kelasId = kelas.kelasId; patch.kelasSnapshot = kelas.namaRombel; }
      if (r.nisn && !ada.nisn) patch.nisn = r.nisn;
      if (ada.status !== 'aktif' && payload.aktifkanKembali) patch.status = 'aktif';
      if (!Object.keys(patch).length) { hasil.sama++; return; }
      hasil.diperbarui++;
      if (commit) t.update(ada._row, Object.assign(patch, { updatedAt: audit.updatedAt, updatedBy: ctx.user.userId }));
      return;
    }
    var nomorInduk = r.nomorInduk || r.nisn;
    if (byInduk[nomorInduk]) { hasil.galat.push({ baris: line, pesan: 'Nomor induk ' + nomorInduk + ' sudah dipakai anggota lain' }); return; }
    hasil.baru++;
    inserts.push(Object.assign({
      anggotaId: newId_('AGT'), nomorInduk: nomorInduk, nama: r.nama, jenisAnggota: jenis,
      kelasId: kelas ? kelas.kelasId : '', kelasSnapshot: kelas ? kelas.namaRombel : (jenis === 'guru' ? 'Guru' : jenis === 'tendik' ? 'Tendik' : ''),
      angkatan: r.angkatan.slice(0, 9), kontak: r.kontak.slice(0, 60), tanggalBergabung: todayLocal_(), status: 'aktif',
      nisn: r.nisn, sumberData: payload.sumber === 'dapodik' ? 'dapodik' : 'import', tanggalKeluar: '', alasanKeluar: ''
    }, audit));
    byInduk[nomorInduk] = true;
  });
  hasil.rombelTakDikenal = Object.keys(hasil.rombelTakDikenal).map(function (k) { return { rombel: k, jumlah: hasil.rombelTakDikenal[k] }; });
  if (commit) {
    if (hasil.rombelTakDikenal.length) throw AppError_(ERR.VALIDATION, 'Masih ada rombel yang belum dipetakan ke kelas.', { rombel: hasil.rombelTakDikenal });
    if (inserts.length) t.insertMany(inserts);
    logActivity_(ctx, 'members.import', 'ANGGOTA', '', 'Import anggota: ' + hasil.baru + ' baru, ' + hasil.diperbarui + ' diperbarui');
  }
  hasil.mode = commit ? 'commit' : 'preview';
  return hasil;
}

/** "VII-A", "7 A", "kelas 7a" → "7A" agar rombel Dapodik cocok dengan nama kelas di aplikasi. */
function normRombel_(s) {
  var x = String(s || '').toUpperCase().replace(/^KELAS\s*/, '').replace(/[\s.\-_]/g, '');
  var roman = { XII: '12', XI: '11', X: '10', IX: '9', VIII: '8', VII: '7', VI: '6', V: '5', IV: '4', III: '3', II: '2', I: '1' };
  var m = /^(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)(?=[A-Z0-9]|$)/.exec(x);
  if (m && !/^\d/.test(x)) x = roman[m[1]] + x.slice(m[1].length);
  return x;
}

// ============================================================
// apps-script/Closing.gs
// ============================================================

/**
 * Tutup buku tahunan.
 * Transaksi tahun pelajaran yang sudah berakhir dipindahkan dari spreadsheet utama ke
 * spreadsheet arsip (folder Drive "Arsip Tutup Buku") agar data aktif tetap kecil dan cepat.
 *
 * Aturan aman:
 * - Hanya tahun pelajaran yang sudah berakhir dan tidak aktif; satu tahun hanya sekali.
 * - Peminjaman yang masih berjalan atau dendanya belum lunas TIDAK dipindahkan.
 * - Selalu didahului backup utuh; arsip diuji jumlah barisnya sebelum data utama dikurangi.
 * - Data induk (buku, eksemplar, anggota, kelas, dst.) tidak disentuh.
 */

var CLOSING_TABLES_ = ['KUNJUNGAN', 'BUKU_TAMU', 'BACA_DI_TEMPAT', 'PEMINJAMAN', 'DETAIL_PINJAM', 'PENGEMBALIAN',
  'PERPANJANGAN', 'DISTRIBUSI_PAKET', 'LOG_AKTIVITAS'];
var CLOSING_LABELS_ = {
  KUNJUNGAN: 'Kunjungan anggota', BUKU_TAMU: 'Buku tamu', BACA_DI_TEMPAT: 'Baca di tempat',
  PEMINJAMAN: 'Transaksi peminjaman', DETAIL_PINJAM: 'Rincian buku dipinjam', PENGEMBALIAN: 'Transaksi pengembalian',
  PERPANJANGAN: 'Perpanjangan', DISTRIBUSI_PAKET: 'Distribusi buku paket', LOG_AKTIVITAS: 'Log aktivitas'
};
// Sheet yang dikosongkan di salinan arsip (data akun tidak perlu ikut diarsipkan).
var CLOSING_BLANK_IN_ARCHIVE_ = ['USERS', 'SESSIONS'];

/** Tanggal terakhir yang sudah ditutup buku ('' bila belum pernah). */
function closedUntil_() {
  var max = '';
  try {
    Table_('TUTUP_BUKU').all().forEach(function (t) { if (t.sampaiTanggal > max) max = t.sampaiTanggal; });
  } catch (e) { /* sheet belum ada */ }
  return max;
}

/** Keterangan untuk laporan yang periodenya (mulai dari `dari`) sudah ditutup buku; null bila tidak. */
function closingNotice_(dari) {
  var sampai = closedUntil_();
  if (!sampai || !dari || String(dari) > sampai) return null;
  return { sampai: sampai, pesan: 'Data sampai ' + sampai.split('-').reverse().join('/') + ' sudah ditutup buku dan dipindahkan ke spreadsheet arsip. ' +
    'Angka untuk periode itu tidak lengkap di sini; gunakan laporan di Arsip Laporan atau buka spreadsheet arsipnya.' };
}

/** Hitung baris yang akan dipindahkan per tabel untuk satu tahun pelajaran. */
function closingPlan_(tp) {
  var cutoff = tp.tanggalSelesai;
  var upTo = function (v) { var s = String(v || '').slice(0, 10); return !!s && s <= cutoff; };
  var plan = {};
  var add = function (name, rows, pick) {
    var move = [];
    var keep = 0;
    rows.forEach(function (r) { if (pick(r)) move.push(r._row); else keep++; });
    plan[name] = { pindah: move, tetap: keep };
  };
  add('KUNJUNGAN', Table_('KUNJUNGAN').all(), function (r) { return upTo(r.tanggal); });
  add('BUKU_TAMU', Table_('BUKU_TAMU').all(), function (r) { return upTo(r.tanggal); });
  add('BACA_DI_TEMPAT', Table_('BACA_DI_TEMPAT').all(), function (r) { return upTo(r.tanggal); });

  // Peminjaman: hanya yang selesai/batal, semua bukunya kembali, dan dendanya lunas.
  var details = Table_('DETAIL_PINJAM').all();
  var byLoan = {};
  details.forEach(function (d) { (byLoan[d.pinjamId] = byLoan[d.pinjamId] || []).push(d); });
  var closed = function (d) { return d.status !== 'dipinjam' && !(d.dendaStatus === 'belum' && +d.denda > 0); };
  var loans = Table_('PEMINJAMAN').all();
  var movedLoan = {};
  var tertahan = { masihDipinjam: 0, dendaBelumLunas: 0 };
  loans.forEach(function (h) {
    if (!upTo(h.tanggalPinjam)) return;
    var ds = byLoan[h.pinjamId] || [];
    if (h.status === 'batal' || ds.every(closed)) { movedLoan[h.pinjamId] = true; return; }
    if (ds.some(function (d) { return d.status === 'dipinjam'; })) tertahan.masihDipinjam++;
    else tertahan.dendaBelumLunas++;
  });
  add('PEMINJAMAN', loans, function (h) { return !!movedLoan[h.pinjamId]; });
  add('DETAIL_PINJAM', details, function (d) { return !!movedLoan[d.pinjamId]; });
  add('PENGEMBALIAN', Table_('PENGEMBALIAN').all(), function (r) { return !!movedLoan[r.pinjamId]; });
  add('PERPANJANGAN', Table_('PERPANJANGAN').all(), function (r) { return !!movedLoan[r.pinjamId]; });

  // Distribusi buku paket: hanya yang selesai dan tidak lagi punya peminjaman yang tertinggal.
  var paketTersisa = {};
  loans.forEach(function (h) { if (h.distribusiId && !movedLoan[h.pinjamId]) paketTersisa[h.distribusiId] = true; });
  add('DISTRIBUSI_PAKET', Table_('DISTRIBUSI_PAKET').all(), function (r) {
    return r.status === 'selesai' && upTo(r.tanggalDistribusi) && !paketTersisa[r.distribusiId];
  });
  add('LOG_AKTIVITAS', Table_('LOG_AKTIVITAS').all(), function (r) { return upTo(localDateOf_(r.waktu)); });
  return { plan: plan, tertahan: tertahan };
}

function closingTahun_(tahunId) {
  var tp = getById_(Table_('TAHUN_PELAJARAN'), 'tahunId', tahunId, 'Tahun pelajaran');
  if (tp.isAktif === true || tp.isAktif === 'true') throw AppError_(ERR.CONFLICT, 'Tahun pelajaran ' + tp.nama + ' masih aktif. Aktifkan tahun pelajaran berikutnya terlebih dahulu.');
  if (!tp.tanggalSelesai || tp.tanggalSelesai >= todayLocal_()) throw AppError_(ERR.CONFLICT, 'Tahun pelajaran ' + tp.nama + ' belum berakhir (selesai ' + (tp.tanggalSelesai || '-') + ').');
  var sudah = Table_('TUTUP_BUKU').all().filter(function (t) { return t.tahunId === tp.tahunId; })[0];
  if (sudah) throw AppError_(ERR.CONFLICT, 'Tahun pelajaran ' + tp.nama + ' sudah ditutup buku pada ' + localDateOf_(sudah.createdAt) + '.');
  return tp;
}

/** Daftar tahun pelajaran yang bisa ditutup dan riwayat tutup buku. */
function closingList_() {
  var today = todayLocal_();
  var done = {};
  var riwayat = Table_('TUTUP_BUKU').all().map(function (t) { done[t.tahunId] = true; return stripRow_(t); })
    .sort(function (a, b) { return String(b.sampaiTanggal).localeCompare(String(a.sampaiTanggal)); });
  var tahun = Table_('TAHUN_PELAJARAN').all().map(function (t) {
    var aktif = t.isAktif === true || t.isAktif === 'true';
    var alasan = done[t.tahunId] ? 'Sudah ditutup buku' : aktif ? 'Tahun pelajaran aktif' :
      (!t.tanggalSelesai || t.tanggalSelesai >= today) ? 'Belum berakhir' : '';
    return { tahunId: t.tahunId, nama: t.nama, tanggalMulai: t.tanggalMulai, tanggalSelesai: t.tanggalSelesai, bisa: !alasan, alasan: alasan };
  }).sort(function (a, b) { return String(b.tanggalMulai).localeCompare(String(a.tanggalMulai)); });
  return { tahun: tahun, riwayat: riwayat };
}

/** Pratinjau: berapa baris yang akan dipindahkan, yang tertahan, dan pengingat laporan. */
function closingPreview_(payload) {
  var tp = closingTahun_(payload && payload.tahunId);
  var p = closingPlan_(tp);
  var tabel = CLOSING_TABLES_.map(function (n) { return { tabel: n, label: CLOSING_LABELS_[n], pindah: p.plan[n].pindah.length, tetap: p.plan[n].tetap }; });
  var arsip = Table_('ARSIP_LAPORAN').all().filter(function (a) {
    return a.periodeSelesai >= tp.tanggalMulai && a.periodeMulai <= tp.tanggalSelesai;
  });
  var punya = function (jenis) { return arsip.some(function (a) { return jenis.indexOf(a.jenisLaporan) >= 0; }); };
  return {
    tahun: { tahunId: tp.tahunId, nama: tp.nama, tanggalMulai: tp.tanggalMulai, tanggalSelesai: tp.tanggalSelesai },
    tabel: tabel,
    totalPindah: tabel.reduce(function (s, t) { return s + t.pindah; }, 0),
    tertahan: p.tertahan,
    pengingat: [
      { label: 'Laporan tahunan / tahun pelajaran sudah diarsipkan', ok: punya(['tahunan', 'tahun_pelajaran']) },
      { label: 'Laporan semester sudah diarsipkan', ok: punya(['semester']) },
      { label: 'Data IPLM sudah diarsipkan', ok: punya(['iplm']) }
    ]
  };
}

/** Baca sheet mentah: header + baris (nilai asli, tanpa konversi). */
function closingRawSheet_(sheet) {
  var lr = sheet.getLastRow(), lc = sheet.getLastColumn();
  if (lr < 1 || lc < 1) return { header: [], rows: [] };
  var all = sheet.getRange(1, 1, lr, lc).getValues();
  return { header: all[0], rows: all.slice(1), width: lc };
}

/** Tulis ulang isi sheet (baris 2 ke bawah) dengan baris yang diberikan. */
function closingRewrite_(sheet, width, rows) {
  var lr = sheet.getLastRow();
  if (lr > 1) sheet.getRange(2, 1, lr - 1, width).clearContent();
  if (rows.length) {
    ensureRows_(sheet, rows.length + 1);
    sheet.getRange(2, 1, rows.length, width).setValues(rows);
  }
}

/** Jalankan tutup buku. Wajib konfirmasi "TUTUP BUKU". */
function closingRun_(payload, ctx) {
  if (String(payload && payload.konfirmasi || '').trim().toUpperCase() !== 'TUTUP BUKU') {
    throw AppError_(ERR.VALIDATION, 'Ketik TUTUP BUKU untuk mengonfirmasi.', { field: 'konfirmasi' });
  }
  var tp = closingTahun_(payload.tahunId);
  var p = closingPlan_(tp);
  var total = CLOSING_TABLES_.reduce(function (s, n) { return s + p.plan[n].pindah.length; }, 0);
  if (!total) throw AppError_(ERR.CONFLICT, 'Tidak ada data tahun pelajaran ' + tp.nama + ' yang dapat dipindahkan.');

  // 1. Backup utuh sebelum apa pun diubah.
  var backup = backupCore_('sebelum_tutup_buku', ctx);
  if (backup.status !== 'berhasil') throw AppError_(ERR.INTERNAL, 'Backup sebelum tutup buku gagal; tutup buku dibatalkan. Data tidak berubah.');

  // 2. Salinan arsip: hanya baris yang dipindahkan untuk tabel transaksi; data akun dikosongkan.
  var ss = getSpreadsheet_();
  var s = readSettings_();
  var name = 'Arsip Tutup Buku ' + tp.nama + (s.namaSekolah ? ' — ' + s.namaSekolah : '');
  var copyFile = DriveApp.getFileById(ss.getId()).makeCopy(name, filesFolder_('Arsip Tutup Buku'));
  var arc = SpreadsheetApp.openById(copyFile.getId());
  var main = {};
  var ringkasan = {};
  CLOSING_TABLES_.forEach(function (n) {
    var sh = ss.getSheetByName(n);
    var raw = closingRawSheet_(sh);
    var moveSet = {};
    p.plan[n].pindah.forEach(function (r) { moveSet[r] = true; });
    var pindah = [], tetap = [];
    raw.rows.forEach(function (row, i) {
      if (isEmptyRow_(row)) return;
      (moveSet[i + 2] ? pindah : tetap).push(row);
    });
    main[n] = { sheet: sh, width: raw.width, tetap: tetap, pindah: pindah.length };
    ringkasan[n] = pindah.length;
    closingRewrite_(arc.getSheetByName(n), raw.width, pindah);
  });
  CLOSING_BLANK_IN_ARCHIVE_.forEach(function (n) {
    var sh = arc.getSheetByName(n);
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
  });

  // 3. Uji arsip: jumlah baris setiap tabel harus sama persis.
  var salah = CLOSING_TABLES_.filter(function (n) { return sheetRowCount_(arc.getSheetByName(n)) !== ringkasan[n]; });
  if (salah.length) {
    trashOwnFile_(copyFile.getId());
    throw AppError_(ERR.INTERNAL, 'Arsip tidak lengkap (' + salah.join(', ') + '); tutup buku dibatalkan. Data utama tidak berubah.');
  }

  // 4. Kurangi data utama.
  CLOSING_TABLES_.forEach(function (n) { closingRewrite_(main[n].sheet, main[n].width, main[n].tetap); });
  resetDbCache_();

  var row = Table_('TUTUP_BUKU').insert({
    tutupId: newId_('TB'), tahunId: tp.tahunId, namaTahun: tp.nama, sampaiTanggal: tp.tanggalSelesai,
    fileId: copyFile.getId(), backupId: backup.backupId, ringkasan: ringkasan, totalBaris: total,
    createdAt: nowIso_(), createdBy: ctx.user.userId
  });
  logActivity_(ctx, 'closing.run', 'TUTUP_BUKU', row.tutupId, 'Tutup buku ' + tp.nama + ': ' + total + ' baris dipindahkan ke arsip');
  return { item: stripRow_(row), url: copyFile.getUrl ? copyFile.getUrl() : '', tertahan: p.tertahan };
}

/**
 * Bungkus handler laporan: tambahkan `tutupBuku` bila periode laporan (atau periode
 * pembandingnya pada laporan berkala) mencakup data yang sudah ditutup buku.
 */
function withClosingNotice_(fn) {
  return function (payload, ctx) {
    var res = fn(payload, ctx);
    if (!res || typeof res !== 'object' || !res.dari) return res;
    var dari = String(res.dari).slice(0, 10);
    if (res.kegemaranMembaca && res.sampai) {
      var span = Math.round((new Date(String(res.sampai).slice(0, 10) + 'T00:00:00Z') - new Date(dari + 'T00:00:00Z')) / 86400000) + 1;
      dari = addDays_(dari, -span); // periode pembanding (sebelumnya)
    }
    var n = closingNotice_(dari);
    if (n) res.tutupBuku = n;
    return res;
  };
}

// ============================================================
// apps-script/Crud.gs
// ============================================================

/**
 * Helper CRUD bersama untuk modul data master dan transaksi.
 *
 * Spesifikasi field: { namaField: { label, req, max, type, oneOf, pattern, patternMessage, int, min, maxNum } }
 * type: 'string' (default) | 'number' | 'date' (YYYY-MM-DD) | 'bool'
 */

var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Validasi & bersihkan payload sesuai spesifikasi. partial=true → hanya field yang dikirim. */
function cleanFields_(payload, spec, partial) {
  payload = payload || {};
  var out = {};
  Object.keys(spec).forEach(function (f) {
    var r = spec[f];
    if (partial && payload[f] === undefined) return;
    var label = r.label || f;
    var v = payload[f];
    if (r.type === 'number') {
      if (v === '' || v === null || v === undefined) {
        if (r.req) throw AppError_(ERR.VALIDATION, 'Isian "' + label + '" wajib diisi.', { field: f });
        out[f] = '';
        return;
      }
      var n = Number(v);
      if (!isFinite(n) || (r.int && Math.floor(n) !== n) ||
          (r.min !== undefined && n < r.min) || (r.maxNum !== undefined && n > r.maxNum)) {
        throw AppError_(ERR.VALIDATION, 'Isian "' + label + '" harus berupa angka' +
          (r.min !== undefined && r.maxNum !== undefined ? ' ' + r.min + '–' + r.maxNum : '') + '.', { field: f });
      }
      out[f] = n;
      return;
    }
    if (r.type === 'bool') {
      out[f] = v === true || v === 'true' || v === 1 || v === '1';
      return;
    }
    if (r.type === 'date') {
      var d = optionalString_(payload, f, { label: label, max: 10 });
      if (!d && r.req) throw AppError_(ERR.VALIDATION, 'Isian "' + label + '" wajib diisi.', { field: f });
      if (d && !DATE_RE.test(d)) throw AppError_(ERR.VALIDATION, 'Isian "' + label + '" harus berformat tanggal YYYY-MM-DD.', { field: f });
      out[f] = d;
      return;
    }
    var opts = { label: label, max: r.max || 200, oneOf: r.oneOf, pattern: r.pattern, patternMessage: r.patternMessage };
    out[f] = r.req ? requireString_(payload, f, opts) : optionalString_(payload, f, opts);
  });
  return out;
}

function stripRow_(r) {
  var o = shallowCopy_(r);
  delete o._row;
  return o;
}

function auditNew_(ctx) {
  var now = nowIso_();
  return { createdAt: now, createdBy: ctx.user.userId, updatedAt: now, updatedBy: ctx.user.userId };
}

function getById_(table, idField, id, label) {
  var row = id ? table.findOne(idField, String(id)) : null;
  if (!row) throw AppError_(ERR.NOT_FOUND, (label || 'Data') + ' tidak ditemukan.');
  return row;
}

/** Pastikan nilai unik (abaikan huruf besar/kecil & spasi). rows opsional untuk menghemat pembacaan. */
function assertUnique_(rows, field, value, idField, exceptId, label) {
  if (!value) return;
  var needle = String(value).trim().toLowerCase();
  var dup = rows.filter(function (r) {
    return String(r[field] || '').trim().toLowerCase() === needle && r[idField] !== exceptId;
  })[0];
  if (dup) throw AppError_(ERR.CONFLICT, (label || field) + ' "' + value + '" sudah dipakai.', { field: field });
}

/** Perbarui baris; kembalikan objek gabungan (tanpa _row). */
function applyUpdate_(table, row, patch, ctx) {
  var keys = Object.keys(patch);
  if (!keys.length) return stripRow_(row);
  patch.updatedAt = nowIso_();
  patch.updatedBy = ctx.user.userId;
  table.update(row._row, patch);
  Object.keys(patch).forEach(function (k) { row[k] = patch[k]; });
  return stripRow_(row);
}

/**
 * Filter, cari, urutkan, dan paginasi daftar.
 * opts: { search: [field], filters: [field], sort: fn, map: fn }
 */
function listQuery_(rows, payload, opts) {
  payload = payload || {};
  var q = String(payload.q || '').trim().toLowerCase();
  var f = payload.filters && typeof payload.filters === 'object' ? payload.filters : {};
  var items = rows.filter(function (r) {
    for (var i = 0; i < (opts.filters || []).length; i++) {
      var k = opts.filters[i];
      if (f[k] !== undefined && f[k] !== null && f[k] !== '' && String(r[k]) !== String(f[k])) return false;
    }
    if (!q) return true;
    return (opts.search || []).some(function (s) { return String(r[s] || '').toLowerCase().indexOf(q) >= 0; });
  });
  if (opts.sort) items.sort(opts.sort);
  var pageSize = Math.min(Math.max(parseInt(payload.pageSize, 10) || 20, 1), 500);
  var page = Math.max(parseInt(payload.page, 10) || 1, 1);
  var slice = items.slice((page - 1) * pageSize, page * pageSize);
  return {
    items: slice.map(opts.map || stripRow_),
    total: items.length,
    page: page,
    pageSize: pageSize
  };
}

function byText_(field) {
  return function (a, b) { return String(a[field] || '').localeCompare(String(b[field] || ''), 'id', { numeric: true }); };
}

/** Indeks cepat: { id: row } */
function indexBy_(rows, field) {
  var out = {};
  rows.forEach(function (r) { out[r[field]] = r; });
  return out;
}

// ============================================================
// apps-script/Db.gs
// ============================================================

/**
 * Lapisan akses data Google Sheets.
 *
 * - Kolom dipetakan dari baris header (baris 1), sehingga urutan kolom bebas.
 * - Nilai dikonversi sesuai tipe di SCHEMA saat dibaca dan ditulis.
 * - Baca/tulis memakai operasi batch (getValues/setValues). Isi sheet dibaca
 *   paling banyak sekali per eksekusi, lalu dilayani dari memori.
 * - Penulisan yang mengubah stok/status harus dibungkus withLock_() (router
 *   melakukannya otomatis untuk route bertanda lock: true).
 */

var DB_CACHE_ = {}; // tabel (header + salinan isi) per eksekusi

/** Tabel yang hanya ditambah barisnya dan bisa sangat besar: isinya tidak dibaca utuh. */
// Tabel yang terus bertambah (log, kunjungan): saat dibuka hanya header yang dibaca.
// Isi dibaca bila perlu (all/find) atau sebagian dari bawah (recent) — menambah baris
// tidak lagi membaca seluruh sheet.
var APPEND_ONLY_TABLES_ = { LOG_AKTIVITAS: true, KUNJUNGAN: true };
var RECENT_CHUNK_ = 500;

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet_(name) {
  var sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) {
    throw AppError_(ERR.NOT_SETUP, 'Sheet "' + name + '" belum ada. Jalankan menu Setup pada spreadsheet.');
  }
  return sheet;
}

function Table_(name) {
  if (DB_CACHE_[name]) return DB_CACHE_[name];
  var specs = getTableSpec_(name);
  var typeByName = {};
  specs.forEach(function (s) { typeByName[s.name] = s.type; });

  var sheet = getSheet_(name);
  // Tabel yang hanya ditambah (log) cukup dibaca header-nya; tabel lain dibaca
  // utuh sekali (header + isi) dalam satu panggilan.
  var snap = null;      // array baris (tanpa header), indeks 0 = baris 2
  var lastRowKnown = -1;
  var headers;
  if (APPEND_ONLY_TABLES_[name]) {
    headers = readHeadersCached_(name, sheet);
  } else {
    var all = sheet.getDataRange().getValues();
    headers = all.length ? all[0].map(String) : [];
    snap = all.slice(1);
    lastRowKnown = headers.some(function (h) { return h; }) || snap.length ? all.length : 0;
  }
  var indexByName = {};
  headers.forEach(function (h, i) { if (h) indexByName[h] = i; });
  specs.forEach(function (s) {
    if (indexByName[s.name] === undefined) {
      throw AppError_(ERR.NOT_SETUP, 'Kolom "' + s.name + '" tidak ada di sheet ' + name + '. Jalankan menu Setup untuk memperbarui struktur.');
    }
  });

  // Salinan isi sheet untuk satu eksekusi: dibaca sekali (satu panggilan
  // getValues), lalu semua pencarian berikutnya dilayani dari memori. Setiap
  // penulisan lewat tabel ini memperbarui salinan agar tetap sama dengan sheet.
  var maxRowsKnown = -1;

  function lastRow_() {
    if (lastRowKnown < 0) lastRowKnown = sheet.getLastRow();
    return lastRowKnown;
  }
  function load_() {
    if (snap) return snap;
    var lr = lastRow_();
    snap = lr < 2 || !headers.length ? [] : sheet.getRange(2, 1, lr - 1, headers.length).getValues();
    return snap;
  }
  function invalidate_() { snap = null; lastRowKnown = -1; maxRowsKnown = -1; }

  var table = {
    name: name,
    sheet: sheet,
    headers: headers,
    width: headers.length,
    typeOf: function (field) { return typeByName[field] || 'string'; },
    col: function (field) {
      var i = indexByName[field];
      if (i === undefined) throw AppError_(ERR.INTERNAL, 'Kolom tidak dikenal: ' + name + '.' + field);
      return i + 1;
    },

    /** Semua baris sebagai objek. Setiap objek punya properti _row (nomor baris saat dibaca). */
    all: function () {
      var values = load_();
      var out = [];
      for (var r = 0; r < values.length; r++) {
        var row = values[r];
        if (isEmptyRow_(row)) continue;
        out.push(rowToObject_(table, row, r + 2));
      }
      return out;
    },

    /** Cari baris pertama dengan field === value. */
    findOne: function (field, value) {
      var row = table.findRowNumber(field, value);
      return row ? table.getRow(row) : null;
    },

    findRowNumber: function (field, value) {
      var values = load_();
      var c = table.col(field) - 1;
      var needle = String(value);
      for (var i = 0; i < values.length; i++) {
        if (String(values[i][c]) === needle) return i + 2;
      }
      return 0;
    },

    getRow: function (rowNumber) {
      var values = load_();
      var row = values[rowNumber - 2];
      if (!row) row = headers.map(function () { return ''; });
      return rowToObject_(table, row, rowNumber);
    },

    insert: function (obj) {
      return table.insertMany([obj])[0];
    },

    insertMany: function (objs) {
      if (!objs.length) return [];
      var start = lastRow_() + 1;
      var needed = start + objs.length - 1;
      if (maxRowsKnown < 0) maxRowsKnown = sheet.getMaxRows();
      if (needed > maxRowsKnown) {
        var add = Math.max(needed - maxRowsKnown, 100);
        sheet.insertRowsAfter(maxRowsKnown, add);
        maxRowsKnown += add;
      }
      var rows = objs.map(function (o) { return objectToRow_(table, o); });
      var range = sheet.getRange(start, 1, rows.length, headers.length);
      range.setNumberFormats(rows.map(function () { return numberFormatsFor_(table); }));
      range.setValues(rows);
      lastRowKnown = start + rows.length - 1;
      if (snap) {
        while (snap.length < start - 2) snap.push(headers.map(function () { return ''; }));
        rows.forEach(function (r) { snap.push(r.slice()); });
      }
      return objs.map(function (o, i) {
        var copy = shallowCopy_(o);
        copy._row = start + i;
        return copy;
      });
    },

    /**
     * Perbarui sebagian field pada baris tertentu. Kolom yang diubah ditulis
     * dalam satu panggilan setValues (rentang dari kolom terkiri sampai
     * terkanan yang berubah; kolom di antaranya ditulis ulang dengan nilai
     * yang sama dari salinan).
     */
    update: function (rowNumber, patch) {
      var fields = Object.keys(patch).filter(function (f) { return f !== '_row'; });
      if (!fields.length) return;
      var cells = {};
      var minC = Infinity, maxC = -1;
      fields.forEach(function (f) {
        var c = table.col(f) - 1;
        cells[c] = toCell_(table.typeOf(f), patch[f]);
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      });
      var values = load_();
      var current = values[rowNumber - 2];
      if (!current) {
        // Baris di luar salinan (seharusnya tidak terjadi): tulis per sel.
        Object.keys(cells).forEach(function (c) { sheet.getRange(rowNumber, Number(c) + 1).setValue(cells[c]); });
        invalidate_();
        return;
      }
      var line = [];
      for (var c = minC; c <= maxC; c++) {
        var v = Object.prototype.hasOwnProperty.call(cells, c) ? cells[c] : current[c];
        line.push(v);
        current[c] = v;
      }
      sheet.getRange(rowNumber, minC + 1, 1, line.length).setValues([line]);
    },

    /** Kosongkan satu baris (dianggap terhapus; nomor baris lain tidak bergeser). */
    clear: function (rowNumber) {
      sheet.getRange(rowNumber, 1, 1, headers.length).clearContent();
      if (snap && snap[rowNumber - 2]) snap[rowNumber - 2] = headers.map(function () { return ''; });
    },

    /** Hapus baris fisik (nomor baris di bawahnya bergeser; salinan dibaca ulang). */
    deleteRow: function (rowNumber) {
      sheet.deleteRow(rowNumber);
      maxRowsKnown = -1;
      if (snap && snap.length >= rowNumber - 1) {
        snap.splice(rowNumber - 2, 1);
        if (lastRowKnown >= rowNumber) lastRowKnown--;
      } else {
        invalidate_();
      }
    },

    /**
     * Baris dengan field >= minValue (string ISO tanggal/waktu), dibaca dari baris
     * terbawah per potongan sampai satu potongan tidak berisi baris yang cocok.
     * Untuk tabel yang diisi berurutan waktu (kunjungan): tidak perlu membaca seluruh sheet.
     */
    recent: function (field, minValue) {
      var min = String(minValue);
      var keep = function (o) { return String(o[field]) >= min; };
      if (snap) return table.all().filter(keep);
      var lr = lastRow_();
      var out = [];
      var end = lr;
      var size = RECENT_CHUNK_;
      while (end >= 2) {
        var start = Math.max(2, end - size + 1);
        var vals = sheet.getRange(start, 1, end - start + 1, headers.length).getValues();
        var found = false;
        for (var i = vals.length - 1; i >= 0; i--) {
          if (isEmptyRow_(vals[i])) continue;
          var o = rowToObject_(table, vals[i], start + i);
          if (keep(o)) { out.push(o); found = true; }
        }
        if (!found) break;
        end = start - 1;
        size = Math.min(size * 2, 8000);
      }
      return out.reverse();
    },

    /** Paksa baca ulang dari sheet pada akses berikutnya. */
    refresh: invalidate_
  };

  DB_CACHE_[name] = table;
  return table;
}

/**
 * Header tabel log disimpan di CacheService (1 jam) agar setiap
 * penulisan log tidak perlu membaca baris header lagi. Cache dikosongkan
 * setiap kali Setup/migrasi mengubah struktur sheet.
 */
function headerCacheKey_(name) {
  return 'hdr:' + name + ':' + APP.SCHEMA_VERSION;
}

function readHeadersCached_(name, sheet) {
  var cache = CacheService.getScriptCache();
  var key = headerCacheKey_(name);
  var hit = cache.get(key);
  if (hit) {
    try { return JSON.parse(hit); } catch (e) { /* baca ulang */ }
  }
  var lastCol = sheet.getLastColumn();
  var headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  cache.put(key, JSON.stringify(headers), 3600);
  return headers;
}

function clearHeaderCache_() {
  var cache = CacheService.getScriptCache();
  Object.keys(APPEND_ONLY_TABLES_).forEach(function (name) { cache.remove(headerCacheKey_(name)); });
}

function isEmptyRow_(row) {
  for (var i = 0; i < row.length; i++) {
    if (row[i] !== '' && row[i] !== null) return false;
  }
  return true;
}

function rowToObject_(table, row, rowNumber) {
  var obj = { _row: rowNumber };
  for (var i = 0; i < table.headers.length; i++) {
    var h = table.headers[i];
    if (!h) continue;
    obj[h] = fromCell_(table.typeOf(h), row[i]);
  }
  return obj;
}

function objectToRow_(table, obj) {
  return table.headers.map(function (h) {
    return toCell_(table.typeOf(h), obj[h]);
  });
}

function numberFormatsFor_(table) {
  return table.headers.map(function (h) {
    var t = table.typeOf(h);
    return (t === 'number' || t === 'bool') ? 'General' : '@';
  });
}

function toCell_(type, value) {
  if (value === undefined || value === null) return '';
  switch (type) {
    case 'number':
      if (value === '') return '';
      var n = Number(value);
      return isFinite(n) ? n : '';
    case 'bool':
      return value === true || value === 'true' || value === 'TRUE';
    case 'json':
      return typeof value === 'string' ? value : JSON.stringify(value);
    case 'date':
      if (value instanceof Date) return Utilities.formatDate(value, APP.TIMEZONE, 'yyyy-MM-dd');
      return String(value);
    case 'datetime':
      if (value instanceof Date) return value.toISOString();
      return String(value);
    default:
      return String(value);
  }
}

function fromCell_(type, value) {
  switch (type) {
    case 'number':
      if (value === '' || value === null) return null;
      var n = Number(value);
      return isFinite(n) ? n : null;
    case 'bool':
      return value === true || value === 'TRUE' || value === 'true';
    case 'json':
      if (value === '' || value === null) return null;
      try { return JSON.parse(value); } catch (e) { return null; }
    case 'date':
      // Jika sel terlanjur berformat tanggal (diedit manual), kembalikan ke YYYY-MM-DD.
      if (value instanceof Date) return Utilities.formatDate(value, APP.TIMEZONE, 'yyyy-MM-dd');
      return value === null ? '' : String(value);
    case 'datetime':
      if (value instanceof Date) return value.toISOString();
      return value === null ? '' : String(value);
    default:
      if (value instanceof Date) return value.toISOString();
      return value === null ? '' : String(value);
  }
}

function ensureRows_(sheet, neededLastRow) {
  var maxRows = sheet.getMaxRows();
  if (neededLastRow > maxRows) {
    sheet.insertRowsAfter(maxRows, Math.max(neededLastRow - maxRows, 100));
  }
}

function shallowCopy_(o) {
  var out = {};
  Object.keys(o).forEach(function (k) { out[k] = o[k]; });
  return out;
}

/** Jalankan fn dalam kunci script (mencegah transaksi bersamaan merusak data). */
var LOCK_DEPTH_ = 0;

function withLock_(fn) {
  if (LOCK_DEPTH_ > 0) return fn(); // sudah memegang kunci (panggilan bersarang)
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(APP.LOCK_WAIT_MS);
  } catch (e) {
    throw AppError_(ERR.BUSY, 'Server sedang sibuk memproses permintaan lain. Coba lagi beberapa detik lagi.');
  }
  // Data yang dibaca sebelum kunci didapat bisa sudah diubah permintaan lain.
  resetDbCache_();
  LOCK_DEPTH_++;
  try {
    return fn();
  } finally {
    LOCK_DEPTH_--;
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

/** Kosongkan cache header (dipakai setelah setup mengubah struktur sheet). */
function resetDbCache_() {
  DB_CACHE_ = {};
}

// ============================================================
// apps-script/Files.gs
// ============================================================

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

// ============================================================
// apps-script/Http.gs
// ============================================================

/**
 * Titik masuk Web App (dipakai bersama oleh backend sekolah dan Pusat Lisensi).
 * Daftar aksi ada di getRoutes_() masing-masing proyek (Routes.gs).
 *
 * Request  (POST, body JSON, Content-Type text/plain agar tidak memicu CORS preflight):
 *   { "action": "auth.login", "token": "...", "requestId": "...", "payload": { ... } }
 * Response:
 *   { "ok": true,  "data": { ... }, "meta": { "apiVersion": 1, "serverTime": "..." } }
 *   { "ok": false, "error": { "code": "VALIDATION", "message": "...", "details": {...} }, "meta": {...} }
 *
 * Opsi route:
 *   public  — tanpa sesi.
 *   roles   — daftar role yang diizinkan (default: semua role yang login).
 *   lock    — jalankan di dalam LockService (wajib untuk operasi yang mengubah data).
 *   idempotent — jika requestId dikirim, respons di-cache sehingga kiriman ganda
 *                (mis. tombol ditekan dua kali / jaringan putus) tidak diproses dua kali.
 *   allowWhenPasswordChangeRequired — tetap boleh diakses walau password sementara belum diganti.
 *
 * Hook opsional: beforeRoute_(action, route) — dipanggil sebelum aksi dijalankan
 * (backend sekolah memakainya untuk memeriksa lisensi).
 */

function doPost(e) {
  return jsonOutput_(handleRequest_(e && e.postData ? e.postData.contents : ''));
}

/** GET hanya untuk cek koneksi dari browser (tanpa data sensitif). */
function doGet(e) {
  return jsonOutput_(envelope_(true, { app: APP.NAME, version: APP.VERSION, apiVersion: APP.API_VERSION, message: 'Gunakan POST untuk mengakses API.' }));
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function envelope_(ok, dataOrError) {
  var res = { ok: ok, meta: { apiVersion: APP.API_VERSION, serverTime: nowIso_() } };
  if (ok) res.data = dataOrError; else res.error = dataOrError;
  return res;
}

function handleRequest_(raw) {
  try {
    resetDbCache_();
    if (typeof raw !== 'string' || !raw) throw AppError_(ERR.BAD_REQUEST, 'Permintaan kosong.');
    if (raw.length > APP.MAX_REQUEST_BYTES) throw AppError_(ERR.BAD_REQUEST, 'Ukuran permintaan terlalu besar.');

    var req;
    try { req = JSON.parse(raw); } catch (e) { throw AppError_(ERR.BAD_REQUEST, 'Format permintaan bukan JSON yang valid.'); }
    if (!req || typeof req !== 'object') throw AppError_(ERR.BAD_REQUEST, 'Format permintaan tidak valid.');

    var action = String(req.action || '');
    var routes = getRoutes_();
    var route = Object.prototype.hasOwnProperty.call(routes, action) ? routes[action] : null;
    if (!route) throw AppError_(ERR.NOT_FOUND, 'Aksi "' + action.slice(0, 60) + '" tidak dikenal.');

    var payload = req.payload && typeof req.payload === 'object' ? req.payload : {};
    var requestId = typeof req.requestId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(req.requestId) ? req.requestId : '';

    if (action !== 'system.info' && !isSetupComplete_()) {
      throw AppError_(ERR.NOT_SETUP, 'Database belum disiapkan. Jalankan menu Setup pada spreadsheet.');
    }
    if (action !== 'system.info' && typeof autoMigrate_ === 'function') autoMigrate_();
    if (typeof beforeRoute_ === 'function') beforeRoute_(action, route);

    var run = function () {
      var ctx = { requestId: requestId };
      if (!route.public) {
        var auth = requireSession_(req.token, route);
        ctx.user = auth.user;
        ctx.session = auth.session;
        if (route.roles && route.roles.indexOf(ctx.user.role) < 0) {
          throw AppError_(ERR.FORBIDDEN, 'Anda tidak memiliki akses untuk aksi ini.');
        }
      }

      var idemKey = route.idempotent && requestId && ctx.user ? 'idem:' + ctx.user.userId + ':' + requestId : '';
      if (idemKey) {
        var prev = CacheService.getScriptCache().get(idemKey);
        if (prev) return JSON.parse(prev);
      }
      var data = route.handler(payload, ctx);
      var res = envelope_(true, data);
      if (idemKey) {
        var str = JSON.stringify(res);
        if (str.length < 90000) CacheService.getScriptCache().put(idemKey, str, APP.IDEMPOTENCY_TTL_SECONDS);
      }
      return res;
    };

    if (!route.lock) return run();
    var out = withLock_(run); // withLock_ memanggil SpreadsheetApp.flush() sebelum kunci dilepas
    // Data berubah: ringkasan dashboard di cache tidak berlaku lagi.
    try { CacheService.getScriptCache().remove('dash:summary'); } catch (e) { /* abaikan */ }
    // Tanda bagi aplikasi: semua perubahan sudah benar-benar ditulis ke spreadsheet.
    if (out && out.ok && out.meta) out.meta.saved = true;
    return out;
  } catch (err) {
    if (err && err.isAppError) {
      return envelope_(false, { code: err.code, message: err.message, details: err.details });
    }
    console.error('INTERNAL: ' + (err && err.stack ? err.stack : err));
    return envelope_(false, { code: ERR.INTERNAL, message: 'Terjadi kesalahan pada server. Coba lagi; jika berulang, hubungi pengelola aplikasi.' });
  }
}

function isSetupComplete_() {
  return PropertiesService.getScriptProperties().getProperty('SETUP_COMPLETE') === 'true';
}

// ============================================================
// apps-script/Install.gs
// ============================================================

/**
 * Pemasangan terpandu ("Pasang Otomatis").
 *
 * Satu menu menjalankan: aktivasi lisensi → setup database → akun admin → trigger,
 * lalu membuka dialog panduan deploy. Setelah sekolah men-deploy Web App, dialog
 * mendeteksi URL-nya dan menampilkan tombol "Buka aplikasi" yang langsung
 * menghubungkan aplikasi ke database ini (tanpa menyalin URL secara manual).
 */

var WEBAPP_URL_PATTERN = /^https:\/\/script\.google\.com\/(macros|a\/macros\/[A-Za-z0-9.-]+)\/s\/[A-Za-z0-9_-]+\/exec$/;
var WEBAPP_URL_PROP_ = 'WEBAPP_URL';

/**
 * Pastikan URL benar-benar Web App sekolah ini dan bisa dibuka publik (tanpa login Google).
 * Penting: ScriptApp.getService().getUrl() pada script terikat spreadsheet sering mengembalikan
 * URL deployment "HEAD" (uji coba) yang hanya bisa dibuka editor, bukan deployment buatan pengguna.
 */
function verifyWebAppUrl_(url) {
  if (!WEBAPP_URL_PATTERN.test(url || '')) return false;
  try {
    var res = UrlFetchApp.fetch(url, { method: 'get', muteHttpExceptions: true, followRedirects: true });
    if (res.getResponseCode() !== 200) return false;
    var body = JSON.parse(res.getContentText());
    return !!(body && body.ok && body.data && body.data.app === APP.NAME);
  } catch (e) {
    return false;
  }
}

/** URL Web App yang sudah terbukti bisa diakses: tersimpan dulu, lalu hasil getService(). '' bila belum ada. */
function findWebAppUrl_() {
  var props = PropertiesService.getScriptProperties();
  var saved = props.getProperty(WEBAPP_URL_PROP_) || '';
  if (saved && verifyWebAppUrl_(saved)) return saved;
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  if (url && url !== saved && verifyWebAppUrl_(url)) {
    props.setProperty(WEBAPP_URL_PROP_, url);
    return url;
  }
  return '';
}

function menuInstall() {
  var ui = SpreadsheetApp.getUi();
  // Selalu minta lisensi bila belum aktif — termasuk spreadsheet lama yang baru
  // diperbarui ke Code.gs berlisensi (setup sudah selesai sebelumnya).
  if (licensingEnabled_() && !hasActiveLicense_()) {
    if (!promptAndActivateLicense_(ui)) return;
  }
  // Penyiapan database TIDAK dijalankan di sini: waktu menunggu kotak "Kode Lisensi" ikut
  // dihitung dalam batas 6 menit per eksekusi. Dialog langsung dibuka lalu memanggil
  // installRun() sebagai eksekusi baru, sehingga password admin selalu sempat tampil.
  showInstallDialog_(null, true);
}

/** Dipanggil dari dialog pemasangan: siapkan database, akun admin pertama, dan trigger. */
function installRun() {
  if (licensingEnabled_() && !hasActiveLicense_()) {
    throw new Error('Lisensi belum aktif. Jalankan menu Pustaka Sekolah → Pasang Otomatis lagi.');
  }
  if (isSetupComplete_()) {
    // Spreadsheet lama: pastikan struktur terbaru tanpa membuat admin baru.
    setupDatabase_();
    installTriggers_();
    return { admin: null };
  }
  var result = setupDatabase_();
  installTriggers_();
  return { admin: result.admin ? { username: result.admin.username, tempPassword: result.admin.tempPassword } : null };
}

function menuInstallStatus() {
  showInstallDialog_(null);
}

/** Tautan aplikasi yang langsung menghubungkan ke Web App ini. */
function buildAppLink_(webAppUrl) {
  if (!APP.APP_URL || !WEBAPP_URL_PATTERN.test(webAppUrl || '')) return '';
  return APP.APP_URL.replace(/\/+$/, '') + '/#/hubungkan?api=' + encodeURIComponent(webAppUrl) + '&auto=1';
}

/** Dipanggil dari dialog (google.script.run). Hanya pemilik/editor spreadsheet yang bisa membuka dialog. */
function installerStatus() {
  var url = findWebAppUrl_();
  var deployed = !!url;
  return {
    setupComplete: isSetupComplete_(),
    webAppUrl: deployed ? url : '',
    appLink: deployed ? buildAppLink_(url) : '',
    appUrl: APP.APP_URL || '',
    license: licensePublicInfo_()
  };
}

/** Dipanggil dari dialog: simpan URL yang ditempel pengguna setelah dipastikan bisa diakses publik. */
function installerSaveUrl(url) {
  url = String(url || '').trim();
  if (!WEBAPP_URL_PATTERN.test(url)) {
    throw new Error('URL tidak valid. Salin URL "Aplikasi web" dari jendela Deployment (berakhiran /exec).');
  }
  if (!verifyWebAppUrl_(url)) {
    throw new Error('URL belum bisa dibuka. Pastikan "Yang memiliki akses / Who has access" = "Siapa saja / Anyone", lalu salin URL dari deployment terbaru.');
  }
  PropertiesService.getScriptProperties().setProperty(WEBAPP_URL_PROP_, url);
  return { webAppUrl: url, appLink: buildAppLink_(url) };
}

function htmlEscape_(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function showInstallDialog_(admin, run) {
  var html = HtmlService.createHtmlOutput(installDialogHtml_(admin, ScriptApp.getScriptId(), run))
    .setWidth(560).setHeight(admin || run ? 640 : 560);
  SpreadsheetApp.getUi().showModalDialog(html, 'Pasang ' + APP.NAME);
}

function installDialogHtml_(admin, scriptId, run) {
  var editorUrl = 'https://script.google.com/home/projects/' + encodeURIComponent(scriptId) + '/edit';
  var adminBox = admin
    ? '<div class="box ok"><b>✓ Database & akun admin siap.</b> Catat sekarang — password hanya tampil sekali:' +
      '<table><tr><td>Username</td><td><code>' + htmlEscape_(admin.username) + '</code></td></tr>' +
      '<tr><td>Password sementara</td><td><code class="big">' + htmlEscape_(admin.tempPassword) + '</code></td></tr></table></div>'
    : '<div class="box ok"><b>✓ Database sudah terpasang.</b> Lupa password admin? Gunakan menu "Reset Password Admin".</div>';

  return '<!doctype html><html><head><base target="_blank"><style>' +
    'body{font:13px/1.5 system-ui,"Segoe UI",Roboto,sans-serif;color:#111c2e;margin:0;padding:4px 6px}' +
    'h3{font-size:14px;margin:14px 0 6px}.box{border:1px solid #d9dee7;border-radius:6px;padding:10px 12px;margin-bottom:10px}' +
    '.ok{background:#dcf3ef;border-color:#a9e0d5}.warn{background:#fdefd3;border-color:#f3d89a}' +
    'table{margin-top:6px}td{padding:2px 10px 2px 0}code{font:600 13px ui-monospace,Consolas,monospace}.big{font-size:16px;letter-spacing:.05em}' +
    'ol{margin:4px 0;padding-left:20px}li{margin-bottom:3px}' +
    '.btn{display:inline-block;background:#1e4fd8;color:#fff;border:0;border-radius:5px;padding:9px 14px;font-weight:600;font-size:13px;text-decoration:none;cursor:pointer}' +
    '.btn.s{background:#fff;color:#111c2e;border:1px solid #d9dee7}.btn.t{background:#0e9384}' +
    'input{width:100%;box-sizing:border-box;border:1px solid #d9dee7;border-radius:5px;padding:8px;font:inherit;margin:6px 0}' +
    '.muted{color:#5b6576}#done,#paste{display:none}' +
    '</style></head><body>' +
    (run ? '<div id="adm" class="box warn"><b>⏳ Menyiapkan database, akun admin, dan jadwal otomatis…</b><br>' +
      'Sekitar 30–60 detik. Jangan tutup jendela ini.</div><div id="next" style="display:none">' : adminBox) +
    '<h3>Langkah terakhir: aktifkan sebagai Web App (±1 menit)</h3>' +
    '<p style="margin:0 0 6px"><a class="btn s" href="' + htmlEscape_(editorUrl) + '">Buka editor Apps Script ↗</a></p>' +
    '<ol><li>Klik tombol biru <b>Deploy</b> (kanan atas) → <b>New deployment</b>.</li>' +
    '<li>Klik ikon roda ⚙ → pilih <b>Web app</b>.</li>' +
    '<li>Execute as: <b>Me</b> · Who has access: <b>Anyone</b>.</li>' +
    '<li>Klik <b>Deploy</b>, izinkan akses bila diminta, lalu kembali ke jendela ini.</li></ol>' +
    '<p><button class="btn" onclick="cek()">Saya sudah deploy — cek sekarang</button> <span id="msg" class="muted"></span></p>' +
    (run ? '</div>' : '') +
    '<div id="done" class="box ok"><b>✓ Web App aktif.</b><p style="margin:6px 0"><a id="open" class="btn t" href="#">Buka aplikasi &amp; login →</a></p>' +
    '<div class="muted">Simpan tautan ini atau bagikan ke petugas lain:</div><input id="link" readonly onclick="this.select()"></div>' +
    '<div id="paste" class="box warn"><b>Tempel URL Web App.</b> Di jendela Deployment, klik <b>Salin</b> di bawah URL <b>Aplikasi web</b> ' +
    '(berakhiran <code>/exec</code>), lalu tempel di sini. Bisa juga dari <b>Terapkan → Kelola deployment</b>.' +
    '<input id="url" placeholder="https://script.google.com/macros/s/…/exec"><button class="btn" id="tpl" onclick="tempel()">Periksa &amp; lanjut</button><div id="pmsg" class="muted"></div></div>' +
    '<script>' +
    'function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}' +
    'function siap(r){var b=document.getElementById("adm");b.className="box ok";b.innerHTML=r.admin?' +
    '"<b>✓ Database &amp; akun admin siap.</b> Catat sekarang — password hanya tampil sekali:<table><tr><td>Username</td><td><code>"+esc(r.admin.username)+"</code></td></tr>' +
    '<tr><td>Password sementara</td><td><code class=big>"+esc(r.admin.tempPassword)+"</code></td></tr></table>"' +
    ':"<b>✓ Database sudah terpasang.</b> Lupa password admin? Gunakan menu <b>Reset Password Admin</b>.";document.getElementById("next").style.display="block";}' +
    'function gagal(e){var b=document.getElementById("adm");b.innerHTML="<b>Pemasangan belum selesai:</b> "+esc(e.message)+' +
    '"<p><button class=btn onclick=jalan()>Coba lagi</button></p>";}' +
    'function jalan(){var b=document.getElementById("adm");b.className="box warn";b.innerHTML="<b>⏳ Menyiapkan database, akun admin, dan jadwal otomatis…</b><br>Sekitar 30–60 detik. Jangan tutup jendela ini.";' +
    'google.script.run.withSuccessHandler(siap).withFailureHandler(gagal).installRun();}' +
    (run ? 'jalan();' : '') +
    'var APP_URL=' + JSON.stringify(APP.APP_URL || '') + ';' +
    'var RE=' + WEBAPP_URL_PATTERN.toString() + ';' +
    'function link(u){return APP_URL?APP_URL.replace(/\\/+$/,"")+"/#/hubungkan?api="+encodeURIComponent(u)+"&auto=1":"";}' +
    'function tampil(u){var l=link(u);document.getElementById("paste").style.display="none";document.getElementById("done").style.display="block";' +
    'var o=document.getElementById("open");if(l){o.href=l;document.getElementById("link").value=l;}else{o.style.display="none";document.getElementById("link").value=u;}}' +
    'function cek(){document.getElementById("msg").textContent="Memeriksa…";google.script.run.withSuccessHandler(function(s){document.getElementById("msg").textContent="";' +
    'if(s.webAppUrl){tampil(s.webAppUrl);}else{document.getElementById("paste").style.display="block";}}).withFailureHandler(function(e){document.getElementById("msg").textContent=e.message;}).installerStatus();}' +
    'function tempel(){var u=document.getElementById("url").value.trim(),m=document.getElementById("pmsg"),b=document.getElementById("tpl");' +
    'if(!RE.test(u)){m.textContent="URL tidak valid. Gunakan URL Aplikasi web yang berakhiran /exec.";return;}' +
    'b.disabled=true;m.textContent="Memeriksa URL…";google.script.run.withSuccessHandler(function(s){b.disabled=false;m.textContent="";tampil(s.webAppUrl);})' +
    '.withFailureHandler(function(e){b.disabled=false;m.textContent=e.message;}).installerSaveUrl(u);}' +
    '</script></body></html>';
}

// ============================================================
// apps-script/Inventory.gs
// ============================================================

/**
 * Inventaris (Tahap 2B): stock opname (PRD 5.13), kondisi & perawatan (5.14, 5.31),
 * buku hilang/rusak oleh peminjam, dan usulan penghapusan (5.14).
 * Aplikasi tidak menetapkan sendiri bahwa aset sah dihapus: penghapusan final butuh nomor
 * dokumen persetujuan resmi sekolah/instansi.
 */

var HASIL_OPNAME = ['sesuai', 'tidak_ditemukan', 'rusak', 'perlu_verifikasi'];

/** Ubah status/kondisi satu eksemplar + catat riwayat KONDISI_BUKU. */
function setCopyState_(e, patch, alasan, sumber, referensiId, ctx) {
  var now = nowIso_();
  var baru = { status: patch.status || e.status, kondisi: patch.kondisi || e.kondisi };
  if (baru.status === e.status && baru.kondisi === e.kondisi) return;
  Table_('KONDISI_BUKU').insert({
    riwayatId: newId_('RK'), eksemplarId: e.eksemplarId, kondisiLama: e.kondisi, kondisiBaru: baru.kondisi,
    statusLama: e.status, statusBaru: baru.status, tanggal: todayLocal_(), alasan: String(alasan || '').slice(0, 300),
    sumber: sumber, referensiId: referensiId || '', lampiranFileId: '', createdAt: now, createdBy: ctx.user.userId
  });
  Table_('EKSEMPLAR').update(e._row, { status: baru.status, kondisi: baru.kondisi, updatedAt: now, updatedBy: ctx.user.userId });
  e.status = baru.status; e.kondisi = baru.kondisi;
}

function requireCopy_(code) {
  var e = findCopyByCode_(code);
  if (!e) throw AppError_(ERR.NOT_FOUND, 'Eksemplar "' + String(code || '').slice(0, 40) + '" tidak ditemukan.');
  return e;
}

// ---------------------------------------------------------------- Stock opname

function opnameCreate_(payload, ctx) {
  var nama = requireString_(payload, 'nama', { label: 'Nama sesi', max: 120 });
  var lokasi = optionalString_(payload, 'lokasiRak', { label: 'Lokasi rak', max: 30 });
  var t = Table_('STOCK_OPNAME');
  if (t.all().some(function (o) { return o.status === 'berjalan'; })) {
    throw AppError_(ERR.CONFLICT, 'Masih ada sesi stock opname yang berjalan. Selesaikan dulu sesi tersebut.');
  }
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var copies = Table_('EKSEMPLAR').all().filter(function (e) {
    return e.status !== 'dihapus' && (!lokasi || String(e.lokasiRak).toUpperCase().indexOf(lokasi.toUpperCase()) === 0);
  }).sort(byText_('nomorInduk'));
  if (!copies.length) throw AppError_(ERR.CONFLICT, 'Tidak ada eksemplar untuk diperiksa' + (lokasi ? ' di rak ' + lokasi : '') + '.');
  var audit = auditNew_(ctx);
  var head = t.insert(Object.assign({
    opnameId: newId_('SO'), nama: nama, tanggalMulai: todayLocal_(), tanggalSelesai: '', status: 'berjalan',
    pemeriksa: optionalString_(payload, 'pemeriksa', { label: 'Pemeriksa', max: 200 }) || ctx.user.nama || '',
    totalEksemplar: copies.length, totalSesuai: 0, totalSelisih: 0,
    catatan: (lokasi ? 'Rak ' + lokasi + '. ' : '') + (optionalString_(payload, 'catatan', { max: 300 }) || '')
  }, audit));
  Table_('DETAIL_STOCK_OPNAME').insertMany(copies.map(function (e) {
    return Object.assign({
      detailId: newId_('DSO'), opnameId: head.opnameId, eksemplarId: e.eksemplarId, nomorIndukSnapshot: e.nomorInduk,
      judulSnapshot: (books[e.bukuId] || {}).judul || '', statusSistem: e.status, hasil: '', kondisiFisik: '',
      diperiksaOleh: '', diperiksaAt: '', catatan: '', penyesuaianDilakukan: false, alasanPenyesuaian: ''
    }, audit);
  }));
  logActivity_(ctx, 'opname.create', 'STOCK_OPNAME', head.opnameId, 'Mulai stock opname "' + nama + '" (' + copies.length + ' eksemplar)');
  return { item: stripRow_(head) };
}

function opnameCounts_(rows) {
  var c = { total: rows.length, belum: 0, sesuai: 0, tidak_ditemukan: 0, rusak: 0, perlu_verifikasi: 0, disesuaikan: 0 };
  rows.forEach(function (d) { c[d.hasil || 'belum']++; if (d.penyesuaianDilakukan) c.disesuaikan++; });
  return c;
}

function opnameList_(payload) {
  var det = {};
  Table_('DETAIL_STOCK_OPNAME').all().forEach(function (d) { (det[d.opnameId] = det[d.opnameId] || []).push(d); });
  return listQuery_(Table_('STOCK_OPNAME').all(), payload, {
    search: ['nama', 'pemeriksa'], filters: ['status'],
    sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); },
    map: function (r) { var o = stripRow_(r); o.ringkasan = opnameCounts_(det[r.opnameId] || []); return o; }
  });
}

function opnameGet_(payload) {
  var head = getById_(Table_('STOCK_OPNAME'), 'opnameId', payload.opnameId, 'Stock opname');
  var rows = Table_('DETAIL_STOCK_OPNAME').all().filter(function (d) { return d.opnameId === head.opnameId; });
  var f = payload.hasil || '';
  var q = String(payload.q || '').toLowerCase();
  var items = rows.filter(function (d) {
    if (f === 'belum' && d.hasil) return false;
    if (f === 'selisih' && (!d.hasil || d.hasil === 'sesuai')) return false;
    if (f && f !== 'belum' && f !== 'selisih' && d.hasil !== f) return false;
    return !q || String(d.nomorIndukSnapshot).toLowerCase().indexOf(q) >= 0 || String(d.judulSnapshot).toLowerCase().indexOf(q) >= 0;
  }).sort(byText_('nomorIndukSnapshot'));
  return { item: stripRow_(head), ringkasan: opnameCounts_(rows), items: items.slice(0, 500).map(stripRow_), totalFilter: items.length };
}

function opnameDetail_(opnameId, eksemplarId) {
  return Table_('DETAIL_STOCK_OPNAME').all().filter(function (d) { return d.opnameId === opnameId && d.eksemplarId === eksemplarId; })[0];
}

function runningOpname_(opnameId) {
  var head = getById_(Table_('STOCK_OPNAME'), 'opnameId', opnameId, 'Stock opname');
  if (head.status !== 'berjalan') throw AppError_(ERR.CONFLICT, 'Sesi stock opname sudah selesai.');
  return head;
}

/** Pindai eksemplar di rak → "sesuai" (atau rusak bila kondisi fisik rusak berat). */
function opnameScan_(payload, ctx) {
  var head = runningOpname_(payload.opnameId);
  var e = requireCopy_(payload.code);
  var d = opnameDetail_(head.opnameId, e.eksemplarId);
  if (!d) {
    return { terdaftar: false, nomorInduk: e.nomorInduk, pesan: e.nomorInduk + ' tidak termasuk daftar sesi ini (status: ' + e.status + ', rak ' + (e.lokasiRak || '-') + ').' };
  }
  var kondisi = KONDISI_EKS.indexOf(payload.kondisiFisik) >= 0 ? payload.kondisiFisik : (e.kondisi || 'baik');
  var hasil = kondisi === 'rusak_berat' ? 'rusak' : (e.status === 'dipinjam' || e.status === 'di_kelas' ? 'perlu_verifikasi' : 'sesuai');
  var catatan = hasil === 'perlu_verifikasi' ? 'Tercatat ' + e.status + ' tetapi ada di rak' : '';
  Table_('DETAIL_STOCK_OPNAME').update(d._row, { hasil: hasil, kondisiFisik: kondisi, diperiksaOleh: ctx.user.nama || ctx.user.userId,
    diperiksaAt: nowIso_(), catatan: catatan, updatedAt: nowIso_(), updatedBy: ctx.user.userId });
  return { terdaftar: true, nomorInduk: d.nomorIndukSnapshot, judul: d.judulSnapshot, hasil: hasil, sudahDipindai: !!d.hasil, catatan: catatan };
}

/** Isi hasil manual untuk satu baris. */
function opnameMark_(payload, ctx) {
  var head = runningOpname_(payload.opnameId);
  var dt = Table_('DETAIL_STOCK_OPNAME');
  var d = getById_(dt, 'detailId', payload.detailId, 'Baris opname');
  if (d.opnameId !== head.opnameId) throw AppError_(ERR.NOT_FOUND, 'Baris tidak termasuk sesi ini.');
  var hasil = requireString_(payload, 'hasil', { label: 'Hasil', oneOf: HASIL_OPNAME });
  var kondisi = KONDISI_EKS.indexOf(payload.kondisiFisik) >= 0 ? payload.kondisiFisik : d.kondisiFisik;
  var item = applyUpdate_(dt, d, { hasil: hasil, kondisiFisik: kondisi, catatan: optionalString_(payload, 'catatan', { max: 300 }),
    diperiksaOleh: ctx.user.nama || ctx.user.userId, diperiksaAt: nowIso_() }, ctx);
  return { item: item };
}

/**
 * Selesaikan sesi: eksemplar yang belum dipindai dan tercatat tersedia → tidak_ditemukan;
 * yang sedang dipinjam/di kelas → sesuai (keberadaannya tercatat di transaksi).
 */
function opnameFinish_(payload, ctx) {
  var t = Table_('STOCK_OPNAME');
  var head = runningOpname_(payload.opnameId);
  var dt = Table_('DETAIL_STOCK_OPNAME');
  var rows = dt.all().filter(function (d) { return d.opnameId === head.opnameId; });
  var now = nowIso_();
  rows.forEach(function (d) {
    if (d.hasil) return;
    var dipinjam = d.statusSistem === 'dipinjam' || d.statusSistem === 'di_kelas';
    var patch = dipinjam ? { hasil: 'sesuai', catatan: 'Sedang ' + (d.statusSistem === 'di_kelas' ? 'di kelas' : 'dipinjam') }
      : (d.statusSistem === 'hilang' ? { hasil: 'sesuai', catatan: 'Sudah tercatat hilang' } : { hasil: 'tidak_ditemukan', catatan: 'Tidak dipindai sampai sesi selesai' });
    patch.diperiksaAt = now; patch.updatedAt = now; patch.updatedBy = ctx.user.userId;
    dt.update(d._row, patch);
    d.hasil = patch.hasil;
  });
  var c = opnameCounts_(rows);
  var item = applyUpdate_(t, head, { status: 'selesai', tanggalSelesai: todayLocal_(), totalSesuai: c.sesuai, totalSelisih: c.total - c.sesuai }, ctx);
  logActivity_(ctx, 'opname.finish', 'STOCK_OPNAME', head.opnameId, 'Selesai stock opname "' + head.nama + '": ' + c.sesuai + ' sesuai, ' + (c.total - c.sesuai) + ' selisih');
  return { item: item, ringkasan: c };
}

/**
 * Penyesuaian inventaris dari hasil opname (wajib konfirmasi + alasan, PRD 5.13):
 * tidak_ditemukan → status hilang; rusak → status rusak (kondisi rusak berat).
 */
function opnameAdjust_(payload, ctx) {
  var head = getById_(Table_('STOCK_OPNAME'), 'opnameId', payload.opnameId, 'Stock opname');
  if (head.status !== 'selesai') throw AppError_(ERR.CONFLICT, 'Selesaikan sesi stock opname sebelum penyesuaian.');
  var alasan = requireString_(payload, 'alasan', { label: 'Alasan penyesuaian', max: 300 });
  var ids = Array.isArray(payload.detailIds) ? payload.detailIds : [];
  if (!ids.length) throw AppError_(ERR.VALIDATION, 'Pilih baris yang akan disesuaikan.');
  var dt = Table_('DETAIL_STOCK_OPNAME');
  var byId = indexBy_(dt.all().filter(function (d) { return d.opnameId === head.opnameId; }), 'detailId');
  var copies = indexBy_(Table_('EKSEMPLAR').all(), 'eksemplarId');
  var done = 0;
  ids.forEach(function (id) {
    var d = byId[id];
    if (!d || d.penyesuaianDilakukan || (d.hasil !== 'tidak_ditemukan' && d.hasil !== 'rusak')) return;
    var e = copies[d.eksemplarId];
    if (!e || e.status === 'dipinjam' || e.status === 'di_kelas' || e.status === 'dihapus') return;
    setCopyState_(e, d.hasil === 'rusak' ? { status: 'rusak', kondisi: 'rusak_berat' } : { status: 'hilang' }, 'Stock opname "' + head.nama + '": ' + alasan, 'stock_opname', head.opnameId, ctx);
    dt.update(d._row, { penyesuaianDilakukan: true, alasanPenyesuaian: alasan, updatedAt: nowIso_(), updatedBy: ctx.user.userId });
    done++;
  });
  if (!done) throw AppError_(ERR.CONFLICT, 'Tidak ada baris yang dapat disesuaikan (hanya hasil "tidak ditemukan"/"rusak" yang belum disesuaikan).');
  logActivity_(ctx, 'opname.adjust', 'STOCK_OPNAME', head.opnameId, 'Penyesuaian ' + done + ' eksemplar dari stock opname "' + head.nama + '": ' + alasan);
  return { disesuaikan: done };
}

// ---------------------------------------------------------------- Kondisi & perawatan

var JENIS_PERAWATAN = ['perbaikan', 'penjilidan_ulang', 'penyampulan', 'pembersihan', 'fumigasi', 'pengendalian_kelembapan', 'alih_media', 'lainnya'];

function conditionsHistory_(payload) {
  var copies = indexBy_(Table_('EKSEMPLAR').all(), 'eksemplarId');
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var rows = Table_('KONDISI_BUKU').all().map(function (r) {
    var e = copies[r.eksemplarId] || {};
    var o = stripRow_(r);
    o.nomorInduk = e.nomorInduk || ''; o.judul = (books[e.bukuId] || {}).judul || '';
    return o;
  });
  return listQuery_(rows, payload, {
    search: ['nomorInduk', 'judul', 'alasan'], filters: ['sumber', 'statusBaru'],
    sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }
  });
}

function maintenanceCreate_(payload, ctx) {
  var jenis = requireString_(payload, 'jenisTindakan', { label: 'Jenis tindakan', oneOf: JENIS_PERAWATAN });
  var tanggal = optionalString_(payload, 'tanggal', { label: 'Tanggal', max: 10 }) || todayLocal_();
  if (!DATE_RE.test(tanggal)) throw AppError_(ERR.VALIDATION, 'Tanggal tidak valid.', { field: 'tanggal' });
  var e = null;
  if (payload.code) {
    e = requireCopy_(payload.code);
    if (e.status === 'dipinjam' || e.status === 'di_kelas' || e.status === 'dihapus') throw AppError_(ERR.CONFLICT, e.nomorInduk + ' sedang ' + e.status + '.');
  }
  var lokasi = optionalString_(payload, 'lokasi', { label: 'Rak / ruang', max: 60 });
  if (!e && !lokasi) throw AppError_(ERR.VALIDATION, 'Isi eksemplar atau rak/ruang yang dirawat.', { field: 'code' });
  var biaya = payload.biaya === '' || payload.biaya === undefined ? '' : Number(payload.biaya);
  if (biaya !== '' && (!isFinite(biaya) || biaya < 0)) throw AppError_(ERR.VALIDATION, 'Biaya tidak valid.', { field: 'biaya' });
  var jadwal = optionalString_(payload, 'jadwalBerikut', { label: 'Jadwal berikutnya', max: 10 });
  if (jadwal && !DATE_RE.test(jadwal)) throw AppError_(ERR.VALIDATION, 'Jadwal tidak valid.', { field: 'jadwalBerikut' });
  // Perbaikan/penjilidan eksemplar → status "perbaikan" sampai diselesaikan.
  var proses = !!e && (jenis === 'perbaikan' || jenis === 'penjilidan_ulang') && payload.selesai !== true;
  var row = Table_('PERAWATAN').insert(Object.assign({
    perawatanId: newId_('PRW'), tanggal: tanggal, jenisTindakan: jenis, sasaran: e ? 'eksemplar' : 'ruang',
    eksemplarId: e ? e.eksemplarId : '', lokasi: e ? (e.lokasiRak || '') : lokasi,
    uraian: optionalString_(payload, 'uraian', { label: 'Uraian', max: 500 }), biaya: biaya, fotoSebelumId: '', fotoSesudahId: '',
    jadwalBerikut: jadwal, status: proses ? 'proses' : 'selesai'
  }, auditNew_(ctx)));
  if (proses) setCopyState_(e, { status: 'perbaikan' }, 'Perawatan: ' + jenis.replace(/_/g, ' '), 'perawatan', row.perawatanId, ctx);
  logActivity_(ctx, 'maintenance.create', 'PERAWATAN', row.perawatanId, 'Perawatan ' + jenis + ' ' + (e ? e.nomorInduk : lokasi));
  return { item: stripRow_(row) };
}

function maintenanceComplete_(payload, ctx) {
  var t = Table_('PERAWATAN');
  var row = getById_(t, 'perawatanId', payload.perawatanId, 'Perawatan');
  if (row.status !== 'proses') throw AppError_(ERR.CONFLICT, 'Perawatan ini sudah selesai.');
  var kondisi = KONDISI_EKS.indexOf(payload.kondisi) >= 0 ? payload.kondisi : 'baik';
  var item = applyUpdate_(t, row, { status: 'selesai' }, ctx);
  var e = row.eksemplarId ? Table_('EKSEMPLAR').findOne('eksemplarId', row.eksemplarId) : null;
  if (e && e.status === 'perbaikan') {
    setCopyState_(e, { status: kondisi === 'rusak_berat' ? 'rusak' : 'tersedia', kondisi: kondisi }, 'Selesai ' + row.jenisTindakan.replace(/_/g, ' '), 'perawatan', row.perawatanId, ctx);
  }
  return { item: item };
}

function maintenanceList_(payload) {
  var copies = indexBy_(Table_('EKSEMPLAR').all(), 'eksemplarId');
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var today = todayLocal_();
  var rows = Table_('PERAWATAN').all().map(function (r) {
    var o = stripRow_(r);
    var e = copies[r.eksemplarId];
    o.nomorInduk = e ? e.nomorInduk : ''; o.judul = e ? (books[e.bukuId] || {}).judul || '' : '';
    return o;
  });
  var res = listQuery_(rows, payload, {
    search: ['nomorInduk', 'judul', 'lokasi', 'uraian'], filters: ['status', 'jenisTindakan'],
    sort: function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)) || String(b.createdAt).localeCompare(String(a.createdAt)); }
  });
  // Pengingat jadwal berkala (30 hari ke depan / terlewat), hanya jadwal terbaru per jenis+lokasi.
  var latest = {};
  rows.forEach(function (r) {
    if (!r.jadwalBerikut) return;
    var k = r.jenisTindakan + '|' + (r.eksemplarId || r.lokasi);
    if (!latest[k] || latest[k].tanggal < r.tanggal) latest[k] = r;
  });
  var batas = addDays_(today, 30);
  res.pengingat = Object.keys(latest).map(function (k) { return latest[k]; })
    .filter(function (r) { return r.jadwalBerikut <= batas; })
    .map(function (r) { return { jenisTindakan: r.jenisTindakan, lokasi: r.lokasi || r.nomorInduk, jadwal: r.jadwalBerikut, terlewat: r.jadwalBerikut < today }; })
    .sort(function (a, b) { return a.jadwal.localeCompare(b.jadwal); });
  return res;
}

// ---------------------------------------------------------------- Buku hilang / rusak oleh peminjam

var PENYELESAIAN = ['ganti_buku', 'ganti_uang', 'dibebaskan'];

/** Laporkan buku pinjaman hilang/rusak berat: pinjaman ditutup, eksemplar hilang/rusak, kewajiban tercatat. */
function lossesCreate_(payload, ctx) {
  var jenis = requireString_(payload, 'jenis', { label: 'Jenis', oneOf: ['hilang', 'rusak'] });
  var dt = Table_('DETAIL_PINJAM');
  var d = getById_(dt, 'detailId', payload.detailId, 'Buku pinjaman');
  if (d.status !== 'dipinjam') throw AppError_(ERR.CONFLICT, d.nomorIndukSnapshot + ' tidak sedang dipinjam.');
  var h = Table_('PEMINJAMAN').findOne('pinjamId', d.pinjamId);
  var e = Table_('EKSEMPLAR').findOne('eksemplarId', d.eksemplarId);
  var catatan = optionalString_(payload, 'catatan', { label: 'Catatan', max: 300 });
  var row = Table_('KEHILANGAN').insert(Object.assign({
    kehilanganId: newId_('HL'), tanggal: todayLocal_(), jenis: jenis, eksemplarId: d.eksemplarId, nomorIndukSnapshot: d.nomorIndukSnapshot,
    judulSnapshot: d.judulSnapshot, anggotaId: h.anggotaId, namaSnapshot: h.anggotaNamaSnapshot, pinjamId: d.pinjamId, detailPinjamId: d.detailId,
    penyelesaian: '', nominal: '', status: 'belum', tanggalSelesai: '', eksemplarPenggantiId: '', catatan: catatan
  }, auditNew_(ctx)));
  dt.update(d._row, { status: jenis, tanggalKembali: todayLocal_(), kondisiKembali: jenis === 'rusak' ? 'rusak_berat' : '', updatedAt: nowIso_(), updatedBy: ctx.user.userId });
  if (e) setCopyState_(e, jenis === 'hilang' ? { status: 'hilang' } : { status: 'rusak', kondisi: 'rusak_berat' },
    'Dilaporkan ' + jenis + ' oleh peminjam ' + h.anggotaNamaSnapshot + (catatan ? ': ' + catatan : ''), 'kehilangan', row.kehilanganId, ctx);
  var sisa = dt.all().filter(function (x) { return x.pinjamId === d.pinjamId && x.status === 'dipinjam'; }).length;
  if (!sisa) Table_('PEMINJAMAN').update(h._row, { status: 'selesai', updatedAt: nowIso_(), updatedBy: ctx.user.userId });
  logActivity_(ctx, 'losses.create', 'KEHILANGAN', row.kehilanganId, d.nomorIndukSnapshot + ' ' + jenis + ' — ' + h.anggotaNamaSnapshot);
  return { item: stripRow_(row) };
}

/** Selesaikan kewajiban: ganti buku (eksemplar pengganti dibuat), ganti uang, atau dibebaskan. */
function lossesSettle_(payload, ctx) {
  var t = Table_('KEHILANGAN');
  var row = getById_(t, 'kehilanganId', payload.kehilanganId, 'Data kehilangan');
  if (row.status !== 'belum') throw AppError_(ERR.CONFLICT, 'Kewajiban ini sudah diselesaikan.');
  var cara = requireString_(payload, 'penyelesaian', { label: 'Penyelesaian', oneOf: PENYELESAIAN });
  var patch = { penyelesaian: cara, status: 'selesai', tanggalSelesai: todayLocal_(), catatan: optionalString_(payload, 'catatan', { max: 300 }) || row.catatan };
  if (cara === 'ganti_uang') {
    var n = Number(payload.nominal);
    if (!isFinite(n) || n <= 0 || n > 100000000) throw AppError_(ERR.VALIDATION, 'Nominal penggantian wajib diisi.', { field: 'nominal' });
    patch.nominal = n;
  }
  if (cara === 'dibebaskan' && !optionalString_(payload, 'catatan', { max: 300 })) throw AppError_(ERR.VALIDATION, 'Tuliskan alasan pembebasan.', { field: 'catatan' });
  var pengganti = null;
  if (cara === 'ganti_buku') {
    var lama = Table_('EKSEMPLAR').findOne('eksemplarId', row.eksemplarId);
    var buku = lama && Table_('BUKU').findOne('bukuId', lama.bukuId);
    if (!buku) throw AppError_(ERR.NOT_FOUND, 'Data buku asal tidak ditemukan.');
    pengganti = createCopies_(buku, { jumlah: 1, tanggalPerolehan: todayLocal_(), sumberPerolehan: 'Penggantian oleh ' + row.namaSnapshot,
      hargaPerolehan: '', lokasiRak: lama.lokasiRak, kondisi: 'baik' }, ctx)[0];
    patch.eksemplarPenggantiId = pengganti.eksemplarId;
  }
  var item = applyUpdate_(t, row, patch, ctx);
  logActivity_(ctx, 'losses.settle', 'KEHILANGAN', row.kehilanganId, row.nomorIndukSnapshot + ': ' + cara.replace('_', ' ') + (pengganti ? ' → ' + pengganti.nomorInduk : ''));
  return { item: item, pengganti: pengganti };
}

function lossesList_(payload) {
  return listQuery_(Table_('KEHILANGAN').all(), payload, {
    search: ['nomorIndukSnapshot', 'judulSnapshot', 'namaSnapshot'], filters: ['status', 'jenis'],
    sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }
  });
}

// ---------------------------------------------------------------- Usulan penghapusan

/** Calon penghapusan: eksemplar rusak/hilang yang belum diusulkan. */
function deletionsCandidates_() {
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var pending = {};
  Table_('PENGHAPUSAN').all().forEach(function (p) { if (p.status === 'diusulkan' || p.status === 'disetujui') pending[p.eksemplarId] = true; });
  return { items: Table_('EKSEMPLAR').all().filter(function (e) { return (e.status === 'rusak' || e.status === 'hilang') && !pending[e.eksemplarId]; })
    .sort(byText_('nomorInduk')).map(function (e) {
      return { eksemplarId: e.eksemplarId, nomorInduk: e.nomorInduk, judul: (books[e.bukuId] || {}).judul || '', status: e.status, kondisi: e.kondisi, hargaPerolehan: e.hargaPerolehan, tanggalPerolehan: e.tanggalPerolehan };
    }) };
}

function deletionsPropose_(payload, ctx) {
  var ids = Array.isArray(payload.eksemplarIds) ? payload.eksemplarIds : [];
  if (!ids.length) throw AppError_(ERR.VALIDATION, 'Pilih eksemplar yang diusulkan untuk dihapus.');
  var alasan = requireString_(payload, 'alasan', { label: 'Alasan', max: 300 });
  var cand = indexBy_(deletionsCandidates_().items, 'eksemplarId');
  var audit = auditNew_(ctx);
  var rows = ids.map(function (id) {
    if (!cand[id]) throw AppError_(ERR.CONFLICT, 'Hanya eksemplar berstatus rusak/hilang yang belum diusulkan yang dapat diusulkan.');
    return Object.assign({ penghapusanId: newId_('PHS'), eksemplarId: id, tanggalUsulan: todayLocal_(), alasan: alasan, status: 'diusulkan',
      nomorDokumenPersetujuan: '', tanggalKeputusan: '', catatan: cand[id].nomorInduk + ' — ' + cand[id].judul }, audit);
  });
  Table_('PENGHAPUSAN').insertMany(rows);
  logActivity_(ctx, 'deletions.propose', 'PENGHAPUSAN', rows[0].penghapusanId, 'Usulan penghapusan ' + rows.length + ' eksemplar: ' + alasan);
  return { jumlah: rows.length };
}

function deletionsList_(payload) {
  var copies = indexBy_(Table_('EKSEMPLAR').all(), 'eksemplarId');
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var rows = Table_('PENGHAPUSAN').all().map(function (p) {
    var o = stripRow_(p);
    var e = copies[p.eksemplarId] || {};
    o.nomorInduk = e.nomorInduk || ''; o.judul = (books[e.bukuId] || {}).judul || '';
    o.statusEksemplar = e.status || ''; o.hargaPerolehan = e.hargaPerolehan; o.tanggalPerolehan = e.tanggalPerolehan;
    return o;
  });
  return listQuery_(rows, payload, {
    search: ['nomorInduk', 'judul', 'alasan', 'nomorDokumenPersetujuan'], filters: ['status'],
    sort: function (a, b) { return String(b.tanggalUsulan).localeCompare(String(a.tanggalUsulan)) || byText_('nomorInduk')(a, b); }
  });
}

/**
 * Catat keputusan resmi. Disetujui wajib nomor dokumen persetujuan (SK/berita acara) → eksemplar 'dihapus'.
 * Ditolak → usulan ditutup; eksemplar tetap rusak/hilang.
 */
function deletionsDecide_(payload, ctx) {
  var ids = Array.isArray(payload.penghapusanIds) ? payload.penghapusanIds : [];
  if (!ids.length) throw AppError_(ERR.VALIDATION, 'Pilih usulan.');
  var keputusan = requireString_(payload, 'keputusan', { label: 'Keputusan', oneOf: ['disetujui', 'ditolak'] });
  var nomor = keputusan === 'disetujui'
    ? requireString_(payload, 'nomorDokumenPersetujuan', { label: 'Nomor dokumen persetujuan', max: 120 })
    : optionalString_(payload, 'nomorDokumenPersetujuan', { max: 120 });
  var tgl = optionalString_(payload, 'tanggalKeputusan', { label: 'Tanggal keputusan', max: 10 }) || todayLocal_();
  if (!DATE_RE.test(tgl)) throw AppError_(ERR.VALIDATION, 'Tanggal keputusan tidak valid.', { field: 'tanggalKeputusan' });
  var t = Table_('PENGHAPUSAN');
  var byId = indexBy_(t.all(), 'penghapusanId');
  var copies = indexBy_(Table_('EKSEMPLAR').all(), 'eksemplarId');
  var n = 0;
  ids.forEach(function (id) {
    var p = byId[id];
    if (!p || p.status !== 'diusulkan') return;
    applyUpdate_(t, p, { status: keputusan, nomorDokumenPersetujuan: nomor, tanggalKeputusan: tgl }, ctx);
    var e = copies[p.eksemplarId];
    if (keputusan === 'disetujui' && e && e.status !== 'dihapus') setCopyState_(e, { status: 'dihapus' }, 'Penghapusan disetujui: ' + nomor, 'penghapusan', p.penghapusanId, ctx);
    n++;
  });
  if (!n) throw AppError_(ERR.CONFLICT, 'Tidak ada usulan berstatus "diusulkan" yang dipilih.');
  logActivity_(ctx, 'deletions.decide', 'PENGHAPUSAN', ids[0], n + ' usulan penghapusan ' + keputusan + (nomor ? ' (' + nomor + ')' : ''));
  return { jumlah: n };
}

// ============================================================
// apps-script/Labels.gs
// ============================================================

/** Data cetak label buku (punggung & barcode) dan kartu anggota (PRD 5.25). */

function labelsData_(payload) {
  var p = payload || {};
  var s = readSettings_();
  var kop = { namaSekolah: s.namaSekolah, namaPerpustakaan: s.namaPerpustakaan };
  if (p.jenis === 'kartu') {
    var members = Table_('ANGGOTA').all().filter(function (a) {
      if (a.status !== 'aktif') return false;
      if (Array.isArray(p.anggotaIds) && p.anggotaIds.length) return p.anggotaIds.indexOf(a.anggotaId) >= 0;
      if (p.kelasId) return a.kelasId === p.kelasId;
      if (p.jenisAnggota) return a.jenisAnggota === p.jenisAnggota;
      return false;
    }).sort(function (x, y) { return String(x.nama).localeCompare(String(y.nama), 'id'); });
    if (members.length > 400) throw AppError_(ERR.VALIDATION, 'Maksimal 400 kartu sekali cetak.');
    return { kop: kop, items: members.map(function (a) {
      return { anggotaId: a.anggotaId, nama: a.nama, nomorInduk: a.nomorInduk, nisn: a.nisn, kelas: a.kelasSnapshot, jenis: a.jenisAnggota };
    }) };
  }
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var copies = Table_('EKSEMPLAR').all().filter(function (e) {
    if (e.status === 'dihapus') return false;
    if (p.bukuId) return e.bukuId === p.bukuId;
    if (p.dari || p.sampai) {
      var n = String(e.nomorInduk);
      return (!p.dari || n.localeCompare(String(p.dari), 'id', { numeric: true }) >= 0) &&
        (!p.sampai || n.localeCompare(String(p.sampai), 'id', { numeric: true }) <= 0);
    }
    if (p.tanggal) return String(e.createdAt).slice(0, 10) >= p.tanggal;
    return false;
  }).sort(byText_('nomorInduk'));
  if (copies.length > 600) throw AppError_(ERR.VALIDATION, 'Maksimal 600 label sekali cetak. Persempit rentang nomor induk.');
  return { kop: kop, items: copies.map(function (e) {
    var b = books[e.bukuId] || {};
    var np = String(b.nomorPanggil || '').split(' ');
    return { nomorInduk: e.nomorInduk, kodeBarcode: e.kodeBarcode || e.nomorInduk, judul: b.judul || '',
      klasifikasi: np[0] || b.nomorKlasifikasi || '', pengarang3: np[1] || '', judul1: np[2] || '', lokasiRak: e.lokasiRak };
  }) };
}

// ============================================================
// apps-script/License.gs
// ============================================================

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

// ============================================================
// apps-script/Log.gs
// ============================================================

/** Jejak aktivitas (LOG_AKTIVITAS). Jangan pernah mencatat password atau token mentah. */

function logActivity_(ctx, aksi, entitas, entitasId, ringkasan, data) {
  try {
    var user = ctx && ctx.user ? ctx.user : null;
    Table_('LOG_AKTIVITAS').insert({
      logId: newId_('LOG'),
      waktu: nowIso_(),
      userId: user ? user.userId : (ctx && ctx.systemActor) || 'sistem',
      username: user ? user.username : (ctx && ctx.systemActor) || 'sistem',
      aksi: aksi,
      entitas: entitas || '',
      entitasId: entitasId || '',
      ringkasan: ringkasan || '',
      data: data ? sanitizeForLog_(data) : ''
    });
  } catch (e) {
    // Kegagalan log tidak boleh menggagalkan transaksi utama, tetapi harus terlihat di log eksekusi.
    console.error('Gagal menulis LOG_AKTIVITAS: ' + e.message);
  }
}

// ============================================================
// apps-script/Master.gs
// ============================================================

/** Data master: kategori, jenis koleksi, tahun pelajaran, kelas (PRD 5.5, 5.7, 5.29). */

var STATUS_MASTER = ['aktif', 'arsip'];

// ---------- Kategori ----------
var KATEGORI_SPEC = {
  kode: { label: 'Kode', req: true, max: 20 },
  nama: { label: 'Nama kategori', req: true, max: 100 },
  nomorKlasifikasi: { label: 'Rentang DDC', max: 30 },
  deskripsi: { label: 'Deskripsi', max: 300 },
  status: { label: 'Status', oneOf: STATUS_MASTER }
};

function kategoriList_(payload) {
  var bukuCount = {};
  Table_('BUKU').all().forEach(function (b) {
    if (b.status !== 'arsip') bukuCount[b.kategoriId] = (bukuCount[b.kategoriId] || 0) + 1;
  });
  return listQuery_(Table_('KATEGORI').all(), payload, {
    search: ['kode', 'nama', 'nomorKlasifikasi'], filters: ['status'], sort: byText_('kode'),
    map: function (r) { var o = stripRow_(r); o.jumlahJudul = bukuCount[r.kategoriId] || 0; return o; }
  });
}

function kategoriCreate_(payload, ctx) {
  var data = cleanFields_(payload, KATEGORI_SPEC);
  var t = Table_('KATEGORI');
  assertUnique_(t.all(), 'kode', data.kode, 'kategoriId', null, 'Kode kategori');
  data.kategoriId = newId_('KAT');
  data.status = data.status || 'aktif';
  var row = t.insert(Object.assign(data, auditNew_(ctx)));
  logActivity_(ctx, 'kategori.create', 'KATEGORI', row.kategoriId, 'Kategori ' + data.kode + ' ' + data.nama);
  return { item: stripRow_(row) };
}

function kategoriUpdate_(payload, ctx) {
  var t = Table_('KATEGORI');
  var row = getById_(t, 'kategoriId', payload.kategoriId, 'Kategori');
  var patch = cleanFields_(payload, KATEGORI_SPEC, true);
  if (patch.kode) assertUnique_(t.all(), 'kode', patch.kode, 'kategoriId', row.kategoriId, 'Kode kategori');
  var item = applyUpdate_(t, row, patch, ctx);
  logActivity_(ctx, 'kategori.update', 'KATEGORI', row.kategoriId, 'Mengubah kategori ' + item.kode, patch);
  return { item: item };
}

// ---------- Jenis koleksi ----------
var JENIS_SPEC = {
  kode: { label: 'Kode', req: true, max: 20 },
  nama: { label: 'Nama jenis', req: true, max: 100 },
  kelompok: { label: 'Kelompok', max: 50 },
  urutan: { label: 'Urutan', type: 'number', int: true, min: 0, maxNum: 999 },
  status: { label: 'Status', oneOf: STATUS_MASTER }
};

function jenisList_(payload) {
  var count = {};
  Table_('BUKU').all().forEach(function (b) {
    if (b.status !== 'arsip') count[b.jenisKoleksiId] = (count[b.jenisKoleksiId] || 0) + 1;
  });
  return listQuery_(Table_('JENIS_KOLEKSI').all(), payload, {
    search: ['kode', 'nama', 'kelompok'], filters: ['status'],
    sort: function (a, b) { return (a.urutan || 0) - (b.urutan || 0); },
    map: function (r) { var o = stripRow_(r); o.jumlahJudul = count[r.jenisKoleksiId] || 0; return o; }
  });
}

function jenisCreate_(payload, ctx) {
  var data = cleanFields_(payload, JENIS_SPEC);
  var t = Table_('JENIS_KOLEKSI');
  var rows = t.all();
  assertUnique_(rows, 'kode', data.kode, 'jenisKoleksiId', null, 'Kode jenis koleksi');
  data.jenisKoleksiId = newId_('JK');
  data.status = data.status || 'aktif';
  if (data.urutan === '') data.urutan = rows.length + 1;
  var row = t.insert(Object.assign(data, auditNew_(ctx)));
  logActivity_(ctx, 'jenisKoleksi.create', 'JENIS_KOLEKSI', row.jenisKoleksiId, 'Jenis koleksi ' + data.nama);
  return { item: stripRow_(row) };
}

function jenisUpdate_(payload, ctx) {
  var t = Table_('JENIS_KOLEKSI');
  var row = getById_(t, 'jenisKoleksiId', payload.jenisKoleksiId, 'Jenis koleksi');
  var patch = cleanFields_(payload, JENIS_SPEC, true);
  if (patch.kode) assertUnique_(t.all(), 'kode', patch.kode, 'jenisKoleksiId', row.jenisKoleksiId, 'Kode jenis koleksi');
  var item = applyUpdate_(t, row, patch, ctx);
  logActivity_(ctx, 'jenisKoleksi.update', 'JENIS_KOLEKSI', row.jenisKoleksiId, 'Mengubah jenis koleksi ' + item.nama, patch);
  return { item: item };
}

// ---------- Tahun pelajaran ----------
var TAHUN_SPEC = {
  nama: { label: 'Tahun pelajaran', req: true, max: 9, pattern: /^\d{4}\/\d{4}$/, patternMessage: 'Format tahun pelajaran: 2026/2027.' },
  tanggalMulai: { label: 'Tanggal mulai', type: 'date' },
  tanggalSelesai: { label: 'Tanggal selesai', type: 'date' },
  semesterAktif: { label: 'Semester aktif', oneOf: ['Ganjil', 'Genap'] }
};

function tahunList_(payload) {
  return listQuery_(Table_('TAHUN_PELAJARAN').all(), payload, {
    search: ['nama'], filters: [], pageSize: 100,
    sort: function (a, b) { return String(b.nama).localeCompare(String(a.nama)); }
  });
}

function tahunCreate_(payload, ctx) {
  var data = cleanFields_(payload, TAHUN_SPEC);
  var t = Table_('TAHUN_PELAJARAN');
  var rows = t.all();
  assertUnique_(rows, 'nama', data.nama, 'tahunId', null, 'Tahun pelajaran');
  var y = data.nama.split('/');
  if (+y[1] !== +y[0] + 1) throw AppError_(ERR.VALIDATION, 'Tahun kedua harus satu tahun setelah tahun pertama.', { field: 'nama' });
  if (data.tanggalMulai && data.tanggalSelesai && data.tanggalSelesai <= data.tanggalMulai) {
    throw AppError_(ERR.VALIDATION, 'Tanggal selesai harus setelah tanggal mulai.', { field: 'tanggalSelesai' });
  }
  data.tahunId = newId_('TP');
  data.semesterAktif = data.semesterAktif || 'Ganjil';
  data.isAktif = !rows.some(function (r) { return r.isAktif; }); // TP pertama otomatis aktif
  var row = t.insert(Object.assign(data, auditNew_(ctx)));
  if (data.isAktif) writeSettings_({ tahunPelajaranAktif: row.tahunId }, ctx.user.userId);
  logActivity_(ctx, 'tahun.create', 'TAHUN_PELAJARAN', row.tahunId, 'Tahun pelajaran ' + data.nama);
  return { item: stripRow_(row) };
}

function tahunUpdate_(payload, ctx) {
  var t = Table_('TAHUN_PELAJARAN');
  var row = getById_(t, 'tahunId', payload.tahunId, 'Tahun pelajaran');
  var patch = cleanFields_(payload, TAHUN_SPEC, true);
  delete patch.nama; // nama TP tidak diubah agar riwayat konsisten
  var item = applyUpdate_(t, row, patch, ctx);
  logActivity_(ctx, 'tahun.update', 'TAHUN_PELAJARAN', row.tahunId, 'Mengubah tahun pelajaran ' + row.nama, patch);
  return { item: item };
}

/** Jadikan satu tahun pelajaran aktif (yang lain nonaktif). */
function tahunSetActive_(payload, ctx) {
  var t = Table_('TAHUN_PELAJARAN');
  var target = getById_(t, 'tahunId', payload.tahunId, 'Tahun pelajaran');
  t.all().forEach(function (r) {
    var aktif = r.tahunId === target.tahunId;
    if (!!r.isAktif !== aktif) t.update(r._row, { isAktif: aktif, updatedAt: nowIso_(), updatedBy: ctx.user.userId });
  });
  writeSettings_({ tahunPelajaranAktif: target.tahunId }, ctx.user.userId);
  logActivity_(ctx, 'tahun.setActive', 'TAHUN_PELAJARAN', target.tahunId, 'Tahun pelajaran aktif: ' + target.nama);
  return { tahunId: target.tahunId };
}

function activeTahunId_() {
  var id = readSettings_().tahunPelajaranAktif;
  if (id) return id;
  var aktif = Table_('TAHUN_PELAJARAN').all().filter(function (r) { return r.isAktif; })[0];
  return aktif ? aktif.tahunId : '';
}

// ---------- Kelas ----------
var KELAS_SPEC = {
  tahunId: { label: 'Tahun pelajaran', req: true, max: 40 },
  tingkat: { label: 'Tingkat', req: true, max: 10 },
  namaRombel: { label: 'Nama rombel', req: true, max: 30 },
  waliKelas: { label: 'Wali kelas', max: 100 },
  status: { label: 'Status', oneOf: STATUS_MASTER }
};

function kelasList_(payload) {
  var siswa = {};
  Table_('ANGGOTA').all().forEach(function (a) {
    if (a.status === 'aktif' && a.kelasId) siswa[a.kelasId] = (siswa[a.kelasId] || 0) + 1;
  });
  var filters = payload && payload.filters ? payload.filters : {};
  if (!filters.tahunId) payload = Object.assign({}, payload, { filters: Object.assign({}, filters, { tahunId: activeTahunId_() }) });
  return listQuery_(Table_('KELAS').all(), payload, {
    search: ['namaRombel', 'tingkat', 'waliKelas'], filters: ['tahunId', 'status', 'tingkat'],
    sort: byText_('namaRombel'),
    map: function (r) { var o = stripRow_(r); o.jumlahSiswa = siswa[r.kelasId] || 0; return o; }
  });
}

function kelasCreate_(payload, ctx) {
  var data = cleanFields_(payload, KELAS_SPEC);
  getById_(Table_('TAHUN_PELAJARAN'), 'tahunId', data.tahunId, 'Tahun pelajaran');
  var t = Table_('KELAS');
  var sameYear = t.all().filter(function (r) { return r.tahunId === data.tahunId; });
  assertUnique_(sameYear, 'namaRombel', data.namaRombel, 'kelasId', null, 'Nama rombel');
  data.kelasId = newId_('KLS');
  data.status = data.status || 'aktif';
  var row = t.insert(Object.assign(data, auditNew_(ctx)));
  logActivity_(ctx, 'kelas.create', 'KELAS', row.kelasId, 'Kelas ' + data.namaRombel);
  return { item: stripRow_(row) };
}

function kelasUpdate_(payload, ctx) {
  var t = Table_('KELAS');
  var row = getById_(t, 'kelasId', payload.kelasId, 'Kelas');
  var patch = cleanFields_(payload, KELAS_SPEC, true);
  delete patch.tahunId;
  if (patch.namaRombel) {
    var sameYear = t.all().filter(function (r) { return r.tahunId === row.tahunId; });
    assertUnique_(sameYear, 'namaRombel', patch.namaRombel, 'kelasId', row.kelasId, 'Nama rombel');
  }
  var item = applyUpdate_(t, row, patch, ctx);
  logActivity_(ctx, 'kelas.update', 'KELAS', row.kelasId, 'Mengubah kelas ' + item.namaRombel, patch);
  return { item: item };
}

/** Pilihan dropdown dalam satu panggilan. */
function masterOptions_() {
  var aktif = activeTahunId_();
  var pick = function (rows, id, label) {
    return rows.filter(function (r) { return r.status !== 'arsip'; }).map(function (r) {
      var o = { value: r[id], label: typeof label === 'function' ? label(r) : r[label] };
      return o;
    });
  };
  var tahun = Table_('TAHUN_PELAJARAN').all().sort(function (a, b) { return String(b.nama).localeCompare(String(a.nama)); });
  return {
    tahunAktif: aktif,
    tahun: tahun.map(function (r) { return { value: r.tahunId, label: r.nama + (r.isAktif ? ' (aktif)' : '') }; }),
    kategori: pick(Table_('KATEGORI').all().sort(byText_('kode')), 'kategoriId', function (r) { return r.kode + ' — ' + r.nama; }),
    jenisKoleksi: pick(Table_('JENIS_KOLEKSI').all().sort(function (a, b) { return (a.urutan || 0) - (b.urutan || 0); }), 'jenisKoleksiId', 'nama'),
    kelas: pick(Table_('KELAS').all().filter(function (k) { return k.tahunId === aktif; }).sort(byText_('namaRombel')), 'kelasId', 'namaRombel')
  };
}

// ============================================================
// apps-script/Members.gs
// ============================================================

/** Data anggota (PRD 5.6) dan ringkasan dashboard (PRD 5.2). */

var JENIS_ANGGOTA = ['siswa', 'guru', 'tendik', 'lainnya'];
var STATUS_ANGGOTA = ['aktif', 'nonaktif', 'lulus', 'pindah'];

var ANGGOTA_SPEC = {
  nomorInduk: { label: 'Nomor induk (NIS/NIP)', req: true, max: 30 },
  nama: { label: 'Nama lengkap', req: true, max: 120 },
  jenisAnggota: { label: 'Jenis anggota', req: true, oneOf: JENIS_ANGGOTA },
  kelasId: { label: 'Kelas', max: 40 },
  nisn: { label: 'NISN', max: 10, pattern: /^\d{10}$/, patternMessage: 'NISN harus 10 digit angka.' },
  angkatan: { label: 'Angkatan', max: 9 },
  kontak: { label: 'Kontak', max: 60 },
  tanggalBergabung: { label: 'Tanggal bergabung', type: 'date' },
  status: { label: 'Status', oneOf: STATUS_ANGGOTA }
};

/** Jumlah pinjaman aktif per anggota (dipakai daftar anggota & sirkulasi). */
function activeLoanCounts_() {
  var out = {};
  var pinjam = indexBy_(Table_('PEMINJAMAN').all(), 'pinjamId');
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    if (d.status !== 'dipinjam') return;
    var p = pinjam[d.pinjamId];
    if (!p || p.status === 'batal') return;
    out[p.anggotaId] = (out[p.anggotaId] || 0) + 1;
  });
  return out;
}

function resolveKelas_(data) {
  if (data.jenisAnggota === 'siswa' && !data.kelasId) {
    throw AppError_(ERR.VALIDATION, 'Kelas wajib dipilih untuk anggota siswa.', { field: 'kelasId' });
  }
  if (!data.kelasId) { data.kelasSnapshot = data.jenisAnggota === 'guru' ? 'Guru' : (data.jenisAnggota === 'tendik' ? 'Tendik' : ''); return; }
  var kelas = getById_(Table_('KELAS'), 'kelasId', data.kelasId, 'Kelas');
  data.kelasSnapshot = kelas.namaRombel;
}

function membersList_(payload) {
  var loans = activeLoanCounts_();
  var p = Object.assign({}, payload);
  p.filters = Object.assign({ status: 'aktif' }, payload && payload.filters);
  if (p.filters.status === 'semua') delete p.filters.status;
  return listQuery_(Table_('ANGGOTA').all(), p, {
    search: ['nama', 'nomorInduk', 'nisn', 'kelasSnapshot'],
    filters: ['jenisAnggota', 'kelasId', 'status'],
    sort: function (a, b) {
      return String(a.kelasSnapshot || '').localeCompare(String(b.kelasSnapshot || ''), 'id', { numeric: true }) ||
        String(a.nama).localeCompare(String(b.nama), 'id');
    },
    map: function (r) { var o = stripRow_(r); o.pinjamanAktif = loans[r.anggotaId] || 0; return o; }
  });
}

function membersCreate_(payload, ctx) {
  var data = cleanFields_(payload, ANGGOTA_SPEC);
  var t = Table_('ANGGOTA');
  var rows = t.all();
  assertUnique_(rows, 'nomorInduk', data.nomorInduk, 'anggotaId', null, 'Nomor induk');
  if (data.nisn) assertUnique_(rows, 'nisn', data.nisn, 'anggotaId', null, 'NISN');
  resolveKelas_(data);
  data.anggotaId = newId_('AGT');
  data.status = data.status || 'aktif';
  data.tanggalBergabung = data.tanggalBergabung || todayLocal_();
  data.sumberData = 'manual';
  var row = t.insert(Object.assign(data, auditNew_(ctx)));
  logActivity_(ctx, 'members.create', 'ANGGOTA', row.anggotaId, 'Anggota ' + data.nama + ' (' + (data.kelasSnapshot || data.jenisAnggota) + ')');
  return { item: stripRow_(row) };
}

function membersUpdate_(payload, ctx) {
  var t = Table_('ANGGOTA');
  var row = getById_(t, 'anggotaId', payload.anggotaId, 'Anggota');
  var patch = cleanFields_(payload, ANGGOTA_SPEC, true);
  var rows = null;
  if (patch.nomorInduk) { rows = t.all(); assertUnique_(rows, 'nomorInduk', patch.nomorInduk, 'anggotaId', row.anggotaId, 'Nomor induk'); }
  if (patch.nisn) { rows = rows || t.all(); assertUnique_(rows, 'nisn', patch.nisn, 'anggotaId', row.anggotaId, 'NISN'); }
  if (patch.kelasId !== undefined || patch.jenisAnggota !== undefined) {
    var merged = { jenisAnggota: patch.jenisAnggota || row.jenisAnggota, kelasId: patch.kelasId !== undefined ? patch.kelasId : row.kelasId };
    if (merged.jenisAnggota !== 'siswa' && patch.kelasId === undefined) merged.kelasId = '';
    resolveKelas_(merged);
    patch.kelasId = merged.kelasId;
    patch.kelasSnapshot = merged.kelasSnapshot;
  }
  if (patch.status && patch.status !== 'aktif' && row.status === 'aktif') patch.tanggalKeluar = todayLocal_();
  if (patch.status === 'aktif') patch.tanggalKeluar = '';
  var item = applyUpdate_(t, row, patch, ctx);
  logActivity_(ctx, 'members.update', 'ANGGOTA', row.anggotaId, 'Mengubah anggota ' + item.nama, patch);
  return { item: item };
}

/** Angka ringkasan dashboard. Statistik sirkulasi terisi setelah modul transaksi berjalan. */
var DASH_CACHE_KEY_ = 'dash:summary';

/** Ringkasan dashboard, disimpan di cache 2 menit; dikosongkan setiap ada penyimpanan data (handleRequest_). */
function dashboardSummary_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get(DASH_CACHE_KEY_);
  if (hit) {
    try { var cached = JSON.parse(hit); if (cached && cached._hari === todayLocal_()) return cached; } catch (e) { /* abaikan */ }
  }
  var res = dashboardCompute_();
  res._hari = todayLocal_();
  try { var str = JSON.stringify(res); if (str.length < 90000) cache.put(DASH_CACHE_KEY_, str, 120); } catch (e) { /* abaikan */ }
  return res;
}

function dashboardCompute_() {
  var eks = Table_('EKSEMPLAR').all().filter(function (e) { return e.status !== 'dihapus'; });
  var count = function (st) { return eks.filter(function (e) { return st.indexOf(e.status) >= 0; }).length; };
  var buku = Table_('BUKU').all().filter(function (b) { return b.status !== 'arsip'; });
  var anggota = Table_('ANGGOTA').all().filter(function (a) { return a.status === 'aktif'; });
  var today = todayLocal_();
  var month = today.slice(0, 7);
  var circ = circulationDashboard_();
  var pinjam = Table_('PEMINJAMAN').all().filter(function (p) { return p.status !== 'batal'; });
  var terlambat = 0;
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    if (d.status === 'dipinjam' && d.jatuhTempo && d.jatuhTempo < today) terlambat++;
  });
  var kunjungan = Table_('KUNJUNGAN').recent('tanggal', month + '-01').filter(function (k) { return String(k.tanggal).slice(0, 7) === month; }).length;
  var kondisi = { baik: 0, rusak_ringan: 0, rusak_berat: 0, hilang: 0 };
  eks.forEach(function (e) {
    if (e.status === 'hilang') kondisi.hilang++;
    else if (kondisi[e.kondisi] !== undefined) kondisi[e.kondisi]++;
  });
  return {
    judul: buku.length,
    eksemplar: eks.length,
    tersedia: count(['tersedia']),
    dipinjam: count(['dipinjam', 'di_kelas']),
    anggotaAktif: anggota.length,
    siswaAktif: anggota.filter(function (a) { return a.jenisAnggota === 'siswa'; }).length,
    transaksiHariIni: pinjam.filter(function (p) { return p.tanggalPinjam === today; }).length,
    terlambat: terlambat,
    kunjunganBulanIni: kunjungan,
    kondisi: kondisi,
    jatuhTempo: circ.jatuhTempo,
    transaksiTerbaru: circ.transaksiTerbaru,
    grafikPinjam: loanChart_(pinjam, today, 30),
    populer: popularBooks_(pinjam, 3),
    aktivitas: recentActivity_(6)
  };
}

/** Jumlah buku dipinjam per hari untuk n hari terakhir (termasuk hari ini). */
function loanChart_(pinjam, today, n) {
  var byDate = {};
  pinjam.forEach(function (p) { byDate[p.tanggalPinjam] = (byDate[p.tanggalPinjam] || 0) + (Number(p.jumlahBuku) || 0); });
  var out = [];
  for (var i = n - 1; i >= 0; i--) {
    var d = addDays_(today, -i);
    out.push({ tanggal: d, jumlah: byDate[d] || 0 });
  }
  return out;
}

/** Judul paling sering dipinjam (semua waktu, transaksi batal tidak dihitung). */
function popularBooks_(pinjam, n) {
  var valid = {};
  pinjam.forEach(function (p) { valid[p.pinjamId] = true; });
  var count = {};
  var judul = {};
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    if (!valid[d.pinjamId] || d.status === 'batal' || !d.bukuId) return;
    count[d.bukuId] = (count[d.bukuId] || 0) + 1;
    judul[d.bukuId] = d.judulSnapshot;
  });
  return Object.keys(count).sort(function (a, b) { return count[b] - count[a]; }).slice(0, n).map(function (id) {
    return { bukuId: id, judul: judul[id] || '', jumlah: count[id] };
  });
}

/** Baris terakhir LOG_AKTIVITAS tanpa membaca seluruh sheet. */
function recentActivity_(n) {
  var t = Table_('LOG_AKTIVITAS');
  var last = t.sheet.getLastRow();
  if (last < 2) return [];
  var start = Math.max(2, last - n * 3 + 1);
  var values = t.sheet.getRange(start, 1, last - start + 1, t.width).getValues();
  var out = [];
  for (var r = values.length - 1; r >= 0 && out.length < n; r--) {
    if (isEmptyRow_(values[r])) continue;
    var o = rowToObject_(t, values[r], start + r);
    if (/^auth\./.test(o.aksi)) continue; // login/logout tidak relevan untuk dashboard
    out.push({ waktu: o.waktu, aksi: o.aksi, ringkasan: o.ringkasan, username: o.username });
  }
  return out;
}

// ============================================================
// apps-script/Packages.gs
// ============================================================

/**
 * Distribusi buku paket per kelas (PRD 5.21) dan peminjaman ke kelas / pojok baca (PRD 5.22).
 *
 * Buku paket: setiap siswa tetap punya pinjaman pribadi (PEMINJAMAN jenisPinjam = 'paket',
 * terhubung ke DISTRIBUSI_PAKET), sehingga terlambat/hilang/bebas pustaka terlacak per siswa.
 * Pinjaman paket tidak mengurangi kuota pinjaman reguler.
 */

// ---------------------------------------------------------------- Buku paket

/** Data untuk layar distribusi: siswa kelas, stok tersedia per judul, dan paket yang sudah dipegang. */
function textbooksPrepare_(payload) {
  var kelas = getById_(Table_('KELAS'), 'kelasId', payload.kelasId, 'Kelas');
  var bukuIds = Array.isArray(payload.bukuIds) ? payload.bukuIds : [];
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var siswa = Table_('ANGGOTA').all().filter(function (a) { return a.kelasId === kelas.kelasId && a.status === 'aktif'; })
    .sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama), 'id'); });
  var stock = {};
  Table_('EKSEMPLAR').all().forEach(function (e) {
    if (e.status === 'tersedia' && bukuIds.indexOf(e.bukuId) >= 0) (stock[e.bukuId] = stock[e.bukuId] || []).push(e.nomorInduk);
  });
  var held = heldTextbooks_();
  return {
    kelas: stripRow_(kelas),
    siswa: siswa.map(function (a) { return { anggotaId: a.anggotaId, nama: a.nama, nomorInduk: a.nomorInduk, sudahPegang: held[a.anggotaId] || {} }; }),
    buku: bukuIds.map(function (id) {
      var b = books[id];
      if (!b) throw AppError_(ERR.NOT_FOUND, 'Buku tidak ditemukan.');
      return { bukuId: id, judul: b.judul, tersedia: (stock[id] || []).length };
    }),
    jatuhTempoSaran: semesterEnd_()
  };
}

/** { anggotaId: { bukuId: nomorInduk } } untuk pinjaman paket yang masih aktif. */
function heldTextbooks_() {
  var heads = indexBy_(Table_('PEMINJAMAN').all().filter(function (p) { return p.jenisPinjam === 'paket' && p.status !== 'batal'; }), 'pinjamId');
  var out = {};
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    var h = heads[d.pinjamId];
    if (!h || d.status !== 'dipinjam') return;
    (out[h.anggotaId] = out[h.anggotaId] || {})[d.bukuId] = d.nomorIndukSnapshot;
  });
  return out;
}

/** Saran jatuh tempo: akhir semester berjalan (Desember atau Juni), atau tanggal selesai TP aktif. */
function semesterEnd_() {
  var t = todayLocal_();
  var y = +t.slice(0, 4);
  var m = +t.slice(5, 7);
  var tp = Table_('TAHUN_PELAJARAN').findOne('tahunId', activeTahunId_());
  // Akhir semester ganjil; bila sudah lewat (mis. 20–31 Desember), pakai akhir tahun pelajaran.
  if (m >= 7 && y + '-12-19' >= t) return y + '-12-19';
  if (tp && tp.tanggalSelesai && tp.tanggalSelesai >= t) return tp.tanggalSelesai;
  return (m >= 7 ? y + 1 : y) + '-06-20';
}

/**
 * Bagikan buku paket ke satu kelas. Otomatis: setiap judul dibagikan berurutan dari eksemplar
 * tersedia (nomor induk terkecil) ke siswa yang belum memegang judul tersebut.
 */
function textbooksDistribute_(payload, ctx) {
  var prep = textbooksPrepare_(payload);
  if (!prep.buku.length) throw AppError_(ERR.VALIDATION, 'Pilih minimal satu judul buku paket.', { field: 'bukuIds' });
  if (!prep.siswa.length) throw AppError_(ERR.CONFLICT, 'Belum ada siswa aktif di kelas ' + prep.kelas.namaRombel + '.');
  var jatuhTempo = optionalString_(payload, 'jatuhTempo', { label: 'Jatuh tempo', max: 10 }) || prep.jatuhTempoSaran;
  if (!DATE_RE.test(jatuhTempo) || jatuhTempo < todayLocal_()) throw AppError_(ERR.VALIDATION, 'Jatuh tempo tidak valid.', { field: 'jatuhTempo' });

  var pools = {};
  Table_('EKSEMPLAR').all().filter(function (e) { return e.status === 'tersedia'; }).sort(byText_('nomorInduk')).forEach(function (e) {
    (pools[e.bukuId] = pools[e.bukuId] || []).push(e.eksemplarId);
  });
  var dist = Table_('DISTRIBUSI_PAKET').insert(Object.assign({
    distribusiId: newId_('DST'), nomor: nextNumber_('DISTRIBUSI_PAKET', 'nomor', 'DP'), tahunId: activeTahunId_(),
    semester: optionalString_(payload, 'semester', { max: 10 }) || '', kelasId: prep.kelas.kelasId, kelasSnapshot: prep.kelas.namaRombel,
    tanggalDistribusi: todayLocal_(), jatuhTempo: jatuhTempo, judulBuku: prep.buku.map(function (b) { return { bukuId: b.bukuId, judul: b.judul }; }),
    jumlahSiswa: prep.siswa.length, jumlahEksemplar: 0, penanggungJawab: optionalString_(payload, 'penanggungJawab', { max: 100 }) || prep.kelas.waliKelas || '',
    status: 'aktif', catatan: optionalString_(payload, 'catatan', { max: 300 })
  }, auditNew_(ctx)));

  var total = 0;
  var kurang = [];
  prep.siswa.forEach(function (s) {
    var ids = [];
    prep.buku.forEach(function (b) {
      if (s.sudahPegang[b.bukuId]) return;
      var e = (pools[b.bukuId] || []).shift();
      if (e) ids.push(e); else kurang.push({ nama: s.nama, judul: b.judul });
    });
    if (!ids.length) return;
    loansCreate_({ anggotaId: s.anggotaId, eksemplar: ids, jatuhTempo: jatuhTempo, jenisPinjam: 'paket', distribusiId: dist.distribusiId,
      catatan: 'Buku paket ' + dist.nomor }, ctx);
    total += ids.length;
  });
  Table_('DISTRIBUSI_PAKET').update(dist._row, { jumlahEksemplar: total });
  logActivity_(ctx, 'textbooks.distribute', 'DISTRIBUSI_PAKET', dist.distribusiId,
    dist.nomor + ' kelas ' + prep.kelas.namaRombel + ': ' + total + ' eksemplar' + (kurang.length ? ', kurang ' + kurang.length : ''));
  return { distribusi: stripRow_(dist), jumlahEksemplar: total, kekurangan: kurang };
}

/** Matriks siswa × judul untuk satu distribusi. */
function textbooksGet_(payload) {
  var dist = getById_(Table_('DISTRIBUSI_PAKET'), 'distribusiId', payload.distribusiId, 'Distribusi');
  var heads = Table_('PEMINJAMAN').all().filter(function (p) { return p.distribusiId === dist.distribusiId && p.status !== 'batal'; });
  var byHead = indexBy_(heads, 'pinjamId');
  var rows = {};
  heads.forEach(function (h) { rows[h.anggotaId] = { anggotaId: h.anggotaId, nama: h.anggotaNamaSnapshot, buku: {} }; });
  var counts = { total: 0, kembali: 0, dipinjam: 0 };
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    var h = byHead[d.pinjamId];
    if (!h || d.status === 'batal') return;
    rows[h.anggotaId].buku[d.bukuId] = { detailId: d.detailId, pinjamId: d.pinjamId, nomorInduk: d.nomorIndukSnapshot, status: d.status, kondisiKembali: d.kondisiKembali };
    counts.total++;
    if (d.status === 'dipinjam') counts.dipinjam++; else counts.kembali++;
  });
  var d = stripRow_(dist);
  d.statusEfektif = counts.dipinjam ? 'aktif' : 'selesai';
  return { distribusi: d, judul: dist.judulBuku || [], siswa: Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); }), ringkasan: counts };
}

function textbooksList_(payload) {
  var stat = {};
  var heads = indexBy_(Table_('PEMINJAMAN').all().filter(function (p) { return p.jenisPinjam === 'paket'; }), 'pinjamId');
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    var h = heads[d.pinjamId];
    if (!h || !h.distribusiId || d.status === 'batal') return;
    var s = stat[h.distribusiId] || (stat[h.distribusiId] = { dipinjam: 0, kembali: 0 });
    if (d.status === 'dipinjam') s.dipinjam++; else s.kembali++;
  });
  return listQuery_(Table_('DISTRIBUSI_PAKET').all(), payload, {
    search: ['nomor', 'kelasSnapshot', 'penanggungJawab'], filters: ['kelasId'],
    sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); },
    map: function (r) {
      var o = stripRow_(r);
      var s = stat[r.distribusiId] || { dipinjam: 0, kembali: 0 };
      o.dipinjam = s.dipinjam; o.kembali = s.kembali; o.statusEfektif = s.dipinjam ? 'aktif' : 'selesai';
      return o;
    }
  });
}

/** Tarik kembali satu eksemplar buku paket dari hasil pindai (dalam distribusi tertentu). */
function textbooksCollect_(payload, ctx) {
  var dist = getById_(Table_('DISTRIBUSI_PAKET'), 'distribusiId', payload.distribusiId, 'Distribusi');
  var e = findCopyByCode_(payload.code);
  if (!e) throw AppError_(ERR.NOT_FOUND, 'Eksemplar "' + String(payload.code || '').slice(0, 40) + '" tidak ditemukan.');
  var heads = indexBy_(Table_('PEMINJAMAN').all().filter(function (p) { return p.distribusiId === dist.distribusiId; }), 'pinjamId');
  var d = Table_('DETAIL_PINJAM').all().filter(function (x) { return x.eksemplarId === e.eksemplarId && x.status === 'dipinjam' && heads[x.pinjamId]; })[0];
  if (!d) throw AppError_(ERR.CONFLICT, e.nomorInduk + ' bukan buku paket yang sedang dipinjam dalam ' + dist.nomor + '.');
  var res = returnsProcess_({ pinjamId: d.pinjamId, items: [{ detailId: d.detailId, kondisiKembali: payload.kondisiKembali || 'baik' }] }, ctx);
  return { nama: heads[d.pinjamId].anggotaNamaSnapshot, judul: d.judulSnapshot, nomorInduk: d.nomorIndukSnapshot, denda: res.totalDenda };
}

// ---------------------------------------------------------------- Pinjam ke kelas / pojok baca

function classLoansCreate_(payload, ctx) {
  var kelas = getById_(Table_('KELAS'), 'kelasId', payload.kelasId, 'Kelas');
  var codes = Array.isArray(payload.eksemplar) ? payload.eksemplar : [];
  if (!codes.length) throw AppError_(ERR.VALIDATION, 'Pilih minimal satu buku.', { field: 'eksemplar' });
  var pj = requireString_(payload, 'penanggungJawab', { label: 'Penanggung jawab', max: 100 });
  var jatuhTempo = optionalString_(payload, 'jatuhTempo', { label: 'Jatuh tempo', max: 10 }) || semesterEnd_();
  if (!DATE_RE.test(jatuhTempo)) throw AppError_(ERR.VALIDATION, 'Jatuh tempo tidak valid.', { field: 'jatuhTempo' });
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var seen = {};
  var copies = codes.map(function (c) {
    var e = findCopyByCode_(c);
    if (!e) throw AppError_(ERR.NOT_FOUND, 'Eksemplar "' + String(c).slice(0, 40) + '" tidak ditemukan.');
    if (seen[e.eksemplarId]) throw AppError_(ERR.VALIDATION, e.nomorInduk + ' dipilih dua kali.');
    seen[e.eksemplarId] = true;
    if (e.status !== 'tersedia') throw AppError_(ERR.CONFLICT, e.nomorInduk + ' tidak tersedia (status: ' + e.status + ').');
    return e;
  });
  var audit = auditNew_(ctx);
  var head = Table_('PINJAM_KELAS').insert(Object.assign({
    pinjamKelasId: newId_('PK'), nomor: nextNumber_('PINJAM_KELAS', 'nomor', 'PK'), kelasId: kelas.kelasId, kelasSnapshot: kelas.namaRombel,
    penanggungJawab: pj, tujuan: optionalString_(payload, 'tujuan', { label: 'Tujuan', max: 100 }) || 'Pojok baca',
    tanggalPinjam: todayLocal_(), jatuhTempo: jatuhTempo, jumlahEksemplar: copies.length, status: 'aktif',
    catatan: optionalString_(payload, 'catatan', { max: 300 })
  }, audit));
  Table_('DETAIL_PINJAM_KELAS').insertMany(copies.map(function (e) {
    return Object.assign({ detailId: newId_('DK'), pinjamKelasId: head.pinjamKelasId, eksemplarId: e.eksemplarId,
      judulSnapshot: (books[e.bukuId] || {}).judul || '', nomorIndukSnapshot: e.nomorInduk, status: 'di_kelas', tanggalKembali: '', kondisiKembali: '' }, audit);
  }));
  var eksT = Table_('EKSEMPLAR');
  copies.forEach(function (e) { eksT.update(e._row, { status: 'di_kelas', updatedAt: audit.updatedAt, updatedBy: ctx.user.userId }); });
  logActivity_(ctx, 'classLoans.create', 'PINJAM_KELAS', head.pinjamKelasId, head.nomor + ': ' + copies.length + ' buku ke kelas ' + kelas.namaRombel);
  return { item: stripRow_(head) };
}

function classLoansList_(payload) {
  var today = todayLocal_();
  return listQuery_(Table_('PINJAM_KELAS').all(), payload, {
    search: ['nomor', 'kelasSnapshot', 'penanggungJawab', 'tujuan'], filters: ['status', 'kelasId'],
    sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); },
    map: function (r) { var o = stripRow_(r); o.terlambat = r.status === 'aktif' && r.jatuhTempo < today; return o; }
  });
}

function classLoansGet_(payload) {
  var h = getById_(Table_('PINJAM_KELAS'), 'pinjamKelasId', payload.pinjamKelasId, 'Peminjaman kelas');
  var det = Table_('DETAIL_PINJAM_KELAS').all().filter(function (d) { return d.pinjamKelasId === h.pinjamKelasId; }).map(stripRow_);
  return { item: stripRow_(h), detail: det };
}

function classLoansReturn_(payload, ctx) {
  var ht = Table_('PINJAM_KELAS');
  var h = getById_(ht, 'pinjamKelasId', payload.pinjamKelasId, 'Peminjaman kelas');
  var items = Array.isArray(payload.items) ? payload.items : [];
  if (!items.length) throw AppError_(ERR.VALIDATION, 'Pilih buku yang dikembalikan.');
  var dt = Table_('DETAIL_PINJAM_KELAS');
  var eksT = Table_('EKSEMPLAR');
  var now = nowIso_();
  var today = todayLocal_();
  items.forEach(function (it) {
    var d = getById_(dt, 'detailId', it.detailId, 'Buku');
    if (d.pinjamKelasId !== h.pinjamKelasId || d.status !== 'di_kelas') throw AppError_(ERR.CONFLICT, d.nomorIndukSnapshot + ' sudah dikembalikan.');
    var kondisi = KONDISI_KEMBALI.indexOf(it.kondisiKembali) >= 0 ? it.kondisiKembali : 'baik';
    dt.update(d._row, { status: 'kembali', tanggalKembali: today, kondisiKembali: kondisi, updatedAt: now, updatedBy: ctx.user.userId });
    var e = eksT.findOne('eksemplarId', d.eksemplarId);
    if (e) {
      var st = kondisi === 'rusak_berat' ? 'rusak' : 'tersedia';
      if (kondisi !== e.kondisi) {
        Table_('KONDISI_BUKU').insert({ riwayatId: newId_('RK'), eksemplarId: e.eksemplarId, kondisiLama: e.kondisi, kondisiBaru: kondisi,
          statusLama: e.status, statusBaru: st, tanggal: today, alasan: 'Kembali dari kelas ' + h.kelasSnapshot, sumber: 'pinjam_kelas',
          referensiId: h.pinjamKelasId, lampiranFileId: '', createdAt: now, createdBy: ctx.user.userId });
      }
      eksT.update(e._row, { status: st, kondisi: kondisi, updatedAt: now, updatedBy: ctx.user.userId });
    }
  });
  var sisa = dt.all().filter(function (d) { return d.pinjamKelasId === h.pinjamKelasId && d.status === 'di_kelas'; }).length;
  if (!sisa) applyUpdate_(ht, h, { status: 'selesai' }, ctx);
  logActivity_(ctx, 'classLoans.return', 'PINJAM_KELAS', h.pinjamKelasId, items.length + ' buku kembali dari kelas ' + h.kelasSnapshot);
  return { sisa: sisa };
}

// ============================================================
// apps-script/Periodic.gs
// ============================================================

/**
 * Tahap 4 — laporan kegiatan, pengelolaan, periodik (bulanan/semester/tahunan), ekspor IPLM, dan arsip laporan.
 * Angka ditarik otomatis; narasi diisi petugas di layar dan ikut tersimpan ketika laporan diarsipkan
 * (PRD 6.5: sistem tidak membuat narasi capaian sendiri).
 */

var BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function monthsBetween_(dari, sampai) {
  var out = [];
  var y = +dari.slice(0, 4), m = +dari.slice(5, 7);
  while (y * 100 + m <= +sampai.slice(0, 4) * 100 + +sampai.slice(5, 7)) {
    out.push(y + '-' + (m < 10 ? '0' : '') + m);
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

// ============================================================ Laporan kegiatan (PRD 6.4)

function reportsActivities_(payload) {
  var r = reportRange_(payload);
  var prog = namesById_('PROGRAM_KERJA', 'programId', 'nama');
  var docs = countByField_('DOKUMENTASI', 'refId', function (d) { return d.refTipe === 'kegiatan'; });
  var keg = Table_('KEGIATAN').all().filter(function (k) { return r.has(k.tanggal); })
    .sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); });
  var done = keg.filter(function (k) { return k.status === 'terlaksana'; });
  var perJenis = {};
  done.forEach(function (k) {
    var j = perJenis[k.jenis] || (perJenis[k.jenis] = { label: k.jenis, jumlah: 0, peserta: 0 });
    j.jumlah++; j.peserta += +k.jumlahPeserta || 0;
  });
  // Pemanfaatan perpustakaan per bulan.
  var bulan = {};
  monthsBetween_(r.dari, r.sampai).forEach(function (b) { bulan[b] = { bulan: b, kunjungan: 0, peminjaman: 0, kegiatan: 0, peserta: 0 }; });
  Table_('KUNJUNGAN').all().forEach(function (k) { if (r.has(k.tanggal) && bulan[k.tanggal.slice(0, 7)]) bulan[k.tanggal.slice(0, 7)].kunjungan++; });
  Table_('BUKU_TAMU').all().forEach(function (k) { if (r.has(k.tanggal) && bulan[k.tanggal.slice(0, 7)]) bulan[k.tanggal.slice(0, 7)].kunjungan++; });
  var heads = indexBy_(Table_('PEMINJAMAN').all().filter(function (h) { return h.status !== 'batal' && h.jenisPinjam !== 'paket' && r.has(h.tanggalPinjam); }), 'pinjamId');
  Table_('DETAIL_PINJAM').all().forEach(function (d) { var h = heads[d.pinjamId]; if (h && bulan[h.tanggalPinjam.slice(0, 7)]) bulan[h.tanggalPinjam.slice(0, 7)].peminjaman++; });
  done.forEach(function (k) { var b = bulan[k.tanggal.slice(0, 7)]; if (b) { b.kegiatan++; b.peserta += +k.jumlahPeserta || 0; } });
  return {
    dari: r.dari, sampai: r.sampai,
    ringkasan: { direncanakan: keg.length, terlaksana: done.length, batal: keg.filter(function (k) { return k.status === 'batal'; }).length,
      peserta: done.reduce(function (s, k) { return s + (+k.jumlahPeserta || 0); }, 0),
      dokumentasi: done.reduce(function (s, k) { return s + (docs[k.kegiatanId] || 0); }, 0) },
    perJenis: Object.keys(perJenis).map(function (k) { return perJenis[k]; }).sort(function (a, b) { return b.jumlah - a.jumlah; }),
    kegiatan: keg.map(function (k) {
      var o = stripRow_(k); o.programNama = prog[k.programId] || ''; o.jumlahDokumentasi = docs[k.kegiatanId] || 0; return o;
    }),
    pemanfaatan: Object.keys(bulan).map(function (k) { return bulan[k]; })
  };
}

// ============================================================ Laporan pengelolaan (PRD 6.3)

function reportsManagement_(payload) {
  var r = reportRange_(payload);
  var s = readSettings_();
  var pel = {};
  Table_('PELATIHAN').all().forEach(function (p) { (pel[p.tenagaId] = pel[p.tenagaId] || []).push(p); });
  var overlap = function (a, b) { return (!a || a <= r.sampai) && (!b || b >= r.dari); };
  var kegByProg = {}, doneByProg = {};
  Table_('KEGIATAN').all().forEach(function (k) {
    if (!k.programId || !r.has(k.tanggal)) return;
    kegByProg[k.programId] = (kegByProg[k.programId] || 0) + 1;
    if (k.status === 'terlaksana') doneByProg[k.programId] = (doneByProg[k.programId] || 0) + 1;
  });
  var tenaga = indexBy_(Table_('TENAGA').all(), 'tenagaId');
  var sarpras = Table_('SARPRAS').all().filter(function (x) { return x.status === 'aktif'; }).sort(function (a, b) { return byText_('kategori')(a, b) || byText_('nama')(a, b); });
  var jurnal = Table_('JURNAL_HARIAN').all().filter(function (j) { return r.has(j.tanggal); });
  var jUser = {};
  jurnal.forEach(function (j) {
    var u = jUser[j.userId] || (jUser[j.userId] = { nama: j.namaSnapshot, entri: 0, hari: {}, perKategori: {} });
    u.entri++; u.hari[j.tanggal] = 1; u.perKategori[j.kategori] = (u.perKategori[j.kategori] || 0) + 1;
  });
  return {
    dari: r.dari, sampai: r.sampai,
    profil: { namaSekolah: s.namaSekolah, npsn: s.npsn, jenjang: s.jenjang, alamat: s.alamat, kabupatenKota: s.kabupatenKota, provinsi: s.provinsi,
      kepalaSekolah: s.kepalaSekolah, namaPerpustakaan: s.namaPerpustakaan, kepalaPerpustakaan: s.kepalaPerpustakaan },
    petugas: Table_('TENAGA').all().filter(function (t) { return t.status === 'aktif'; }).sort(byText_('nama')).map(function (t) {
      return { nama: t.nama, jabatan: t.jabatan, statusPenugasan: t.statusPenugasan, kualifikasi: t.kualifikasi, pelatihan: (pel[t.tenagaId] || []).length };
    }),
    program: Table_('PROGRAM_KERJA').all().filter(function (p) { return p.status !== 'batal' && overlap(p.periodeMulai, p.periodeSelesai); })
      .sort(function (a, b) { return String(a.periodeMulai).localeCompare(String(b.periodeMulai)); })
      .map(function (p) { var o = stripRow_(p); o.kegiatan = kegByProg[p.programId] || 0; o.terlaksana = doneByProg[p.programId] || 0; return o; }),
    evaluasi: Table_('EVALUASI').all().filter(function (e) { return r.has(localDateOf_(e.createdAt)) || (e.tenggat && r.has(e.tenggat)); }).map(stripRow_),
    sarpras: sarpras.map(stripRow_),
    pelatihan: Table_('PELATIHAN').all().filter(function (p) { return r.has(p.tanggal); }).sort(function (a, b) { return String(a.tanggal).localeCompare(String(b.tanggal)); })
      .map(function (p) { var o = stripRow_(p); o.namaTenaga = (tenaga[p.tenagaId] || {}).nama || ''; return o; }),
    kerjaSama: Table_('KERJA_SAMA').all().filter(function (k) { return k.status !== 'rencana' && overlap(k.periodeMulai, k.periodeSelesai); }).map(stripRow_),
    dokumen: Table_('DOKUMEN_LEMBAGA').all().filter(function (d) { return d.status === 'aktif'; }).sort(byText_('jenis')).map(stripRow_),
    jurnal: Object.keys(jUser).map(function (id) {
      var u = jUser[id];
      return { nama: u.nama, entri: u.entri, hariTercatat: Object.keys(u.hari).length, perKategori: u.perKategori };
    })
  };
}

// ============================================================ Laporan periodik (PRD 5.37, 6.5)

/** jenis: bulanan (bulan YYYY-MM) | semester (tahun + semester 1/2, semester 1 = Jul–Des) | tahunan (tahun) | tahun_pelajaran (tahun awal) */
function periodicRange_(p) {
  var jenis = p.jenis || 'bulanan';
  if (jenis === 'bulanan') {
    var b = String(p.bulan || todayLocal_().slice(0, 7));
    if (!/^\d{4}-\d{2}$/.test(b)) throw AppError_(ERR.VALIDATION, 'Bulan tidak valid.', { field: 'bulan' });
    var last = new Date(Date.UTC(+b.slice(0, 4), +b.slice(5, 7), 0)).getUTCDate();
    return { jenis: jenis, dari: b + '-01', sampai: b + '-' + last, label: 'Bulan ' + BULAN_ID[+b.slice(5, 7) - 1] + ' ' + b.slice(0, 4) };
  }
  var y = parseInt(p.tahun, 10);
  if (!(y > 2000 && y < 2100)) throw AppError_(ERR.VALIDATION, 'Tahun tidak valid.', { field: 'tahun' });
  if (jenis === 'semester') {
    var ganjil = String(p.semester) !== '2';
    return ganjil ? { jenis: jenis, dari: y + '-07-01', sampai: y + '-12-31', label: 'Semester Ganjil TP ' + y + '/' + (y + 1) }
      : { jenis: jenis, dari: (y + 1) + '-01-01', sampai: (y + 1) + '-06-30', label: 'Semester Genap TP ' + y + '/' + (y + 1) };
  }
  if (jenis === 'tahun_pelajaran') return { jenis: jenis, dari: y + '-07-01', sampai: (y + 1) + '-06-30', label: 'Tahun Pelajaran ' + y + '/' + (y + 1) };
  if (jenis === 'tahunan') return { jenis: jenis, dari: y + '-01-01', sampai: y + '-12-31', label: 'Tahun ' + y };
  throw AppError_(ERR.VALIDATION, 'Jenis laporan tidak dikenal.', { field: 'jenis' });
}

function reportsPeriodic_(payload) {
  var pr = periodicRange_(payload || {});
  var dari = pr.dari, sampai = pr.sampai;
  var has = function (d) { return !!d && String(d).slice(0, 10) >= dari && String(d).slice(0, 10) <= sampai; };
  var copies = Table_('EKSEMPLAR').all();
  var dihapusPada = {};
  Table_('KONDISI_BUKU').all().forEach(function (k) { if (k.statusBaru === 'dihapus') dihapusPada[k.eksemplarId] = k.tanggal; });
  var adaPada = function (tgl) {
    return copies.filter(function (e) { return e.tanggalPerolehan && e.tanggalPerolehan <= tgl && !(dihapusPada[e.eksemplarId] && dihapusPada[e.eksemplarId] <= tgl); });
  };
  var awal = adaPada(addDays_(dari, -1));
  var akhir = adaPada(sampai);
  var judul = function (rows) { var o = {}; rows.forEach(function (e) { o[e.bukuId] = 1; }); return Object.keys(o).length; };
  var riwayat = Table_('KONDISI_BUKU').all().filter(function (k) { return has(k.tanggal) && k.statusBaru !== k.statusLama; });
  var pengadaan = Table_('PENGADAAN').all().filter(function (p) { return has(p.tanggal) && p.status !== 'batal'; });
  var terima = Table_('PENERIMAAN').all().filter(function (p) { return has(p.tanggalTerima); });
  var anggota = Table_('ANGGOTA').all();
  var svc = reportsService_({ dari: dari, sampai: sampai });
  var act = reportsActivities_({ dari: dari, sampai: sampai });
  // Pembanding periode sebelumnya (panjang sama) untuk indikator kegemaran membaca (Perpusnas 4/2024 butir 10).
  var hari = Math.round((new Date(sampai + 'T00:00:00Z') - new Date(dari + 'T00:00:00Z')) / 86400000) + 1;
  var prev = reportsService_({ dari: addDays_(dari, -hari), sampai: addDays_(dari, -1) });
  var naik = function (now, before) { return before > 0 ? Math.round((now - before) * 1000 / before) / 10 : null; };
  var kunjNow = (+svc.kunjungan.total || 0) + (+svc.kunjungan.tamu || 0);
  var kunjPrev = (+prev.kunjungan.total || 0) + (+prev.kunjungan.tamu || 0);
  var sarpras = Table_('SARPRAS').all().filter(function (x) { return x.status !== 'tidak_aktif'; });
  var sumBy = function (rows, k) { return rows.filter(function (x) { return x.kondisi === k; }).reduce(function (s, x) { return s + (+x.jumlah || 0); }, 0); };
  var tenaga = Table_('TENAGA').all().filter(function (t) { return t.status !== 'nonaktif'; });
  var namaTenaga = indexBy_(Table_('TENAGA').all(), 'tenagaId');
  var pelatihan = Table_('PELATIHAN').all().filter(function (x) { return has(x.tanggal); });
  var kerjaSama = Table_('KERJA_SAMA').all().filter(function (x) {
    return x.status === 'aktif' || ((!x.periodeMulai || x.periodeMulai <= sampai) && (!x.periodeSelesai || x.periodeSelesai >= dari) && x.status !== 'rencana');
  });
  return {
    jenis: pr.jenis, label: pr.label, dari: dari, sampai: sampai,
    koleksi: { judulAwal: judul(awal), eksemplarAwal: awal.length, judulAkhir: judul(akhir), eksemplarAkhir: akhir.length,
      masuk: copies.filter(function (e) { return has(e.tanggalPerolehan); }).length },
    pengadaan: { pesanan: pengadaan.length, eksemplarDipesan: pengadaan.reduce(function (s, p) { return s + (+p.totalEksemplar || 0); }, 0),
      penerimaan: terima.length, eksemplarDiterima: terima.reduce(function (s, p) { return s + (+p.jumlahDiterima || 0); }, 0) },
    kondisi: { rusak: riwayat.filter(function (k) { return k.statusBaru === 'rusak'; }).length, hilang: riwayat.filter(function (k) { return k.statusBaru === 'hilang'; }).length,
      diusulkanDihapus: Table_('PENGHAPUSAN').all().filter(function (p) { return has(p.tanggalUsulan); }).length,
      dihapus: riwayat.filter(function (k) { return k.statusBaru === 'dihapus'; }).length },
    anggota: { aktif: anggota.filter(function (m) { return m.status === 'aktif'; }).length,
      siswa: anggota.filter(function (m) { return m.status === 'aktif' && m.jenisAnggota === 'siswa'; }).length,
      baru: anggota.filter(function (m) { return has(m.tanggalBergabung); }).length },
    sirkulasi: svc.sirkulasi, denda: svc.denda, kunjungan: svc.kunjungan, bukuTerpopuler: svc.bukuTerpopuler.slice(0, 5),
    kegiatan: { ringkasan: act.ringkasan, daftar: act.kegiatan.filter(function (k) { return k.status === 'terlaksana'; }).map(function (k) { return { tanggal: k.tanggal, nama: k.nama, jenis: k.jenis, jumlahPeserta: k.jumlahPeserta }; }) },
    kegemaranMembaca: { kunjungan: kunjNow, kunjunganSebelumnya: kunjPrev, persenKunjungan: naik(kunjNow, kunjPrev),
      dipinjam: +svc.sirkulasi.eksemplarDipinjam || 0, dipinjamSebelumnya: +prev.sirkulasi.eksemplarDipinjam || 0,
      persenDipinjam: naik(+svc.sirkulasi.eksemplarDipinjam || 0, +prev.sirkulasi.eksemplarDipinjam || 0) },
    sarpras: { jenis: sarpras.length, unit: sarpras.reduce(function (s, x) { return s + (+x.jumlah || 0); }, 0),
      baik: sumBy(sarpras, 'baik'), rusakRingan: sumBy(sarpras, 'rusak_ringan'), rusakBerat: sumBy(sarpras, 'rusak_berat'),
      daftar: sarpras.map(function (x) { return { nama: x.nama, kategori: x.kategori, jumlah: +x.jumlah || 0, kondisi: x.kondisi || 'baik' }; }) },
    tenaga: { daftar: tenaga.map(function (t) { return { nama: t.nama, jabatan: t.jabatan, statusPenugasan: t.statusPenugasan || '', kualifikasi: t.kualifikasi || '' }; }),
      pelatihan: pelatihan.map(function (x) { var t = namaTenaga[x.tenagaId]; return { tanggal: x.tanggal, nama: t ? t.nama : '-', pelatihan: x.namaPelatihan, penyelenggara: x.penyelenggara || '' }; }) },
    kerjaSama: kerjaSama.map(function (x) { return { mitra: x.mitra, bentuk: x.bentuk, status: x.status }; }),
    evaluasi: Table_('EVALUASI').all().filter(function (e) { return has(localDateOf_(e.createdAt)); }).map(function (e) {
      return { indikator: e.indikator, capaian: e.capaian, kendala: e.kendala, tindakLanjut: e.tindakLanjut, status: e.status };
    })
  };
}

// ============================================================ Ekspor pendataan / IPLM (PRD 5.36)

function reportsIplm_(payload) {
  var r = reportRange_(payload);
  var s = readSettings_();
  var inv = reportsInventory_({ dari: r.dari, sampai: r.sampai });
  var svc = reportsService_({ dari: r.dari, sampai: r.sampai });
  var act = reportsActivities_({ dari: r.dari, sampai: r.sampai });
  var anggota = Table_('ANGGOTA').all().filter(function (m) { return m.status === 'aktif'; });
  var tenaga = Table_('TENAGA').all().filter(function (t) { return t.status === 'aktif'; });
  var terlatih = {};
  Table_('PELATIHAN').all().forEach(function (p) { terlatih[p.tenagaId] = 1; });
  var sar = Table_('SARPRAS').all().filter(function (x) { return x.status === 'aktif'; });
  var kom = {};
  inv.komposisi.forEach(function (k) { kom[k.label] = k; });
  var f = [];
  var add = function (grup, key, label, nilai, ket) { f.push({ grup: grup, key: key, label: label, nilai: nilai === undefined || nilai === null ? '' : nilai, keterangan: ket || '' }); };
  add('Identitas', 'npsn', 'NPSN', s.npsn);
  add('Identitas', 'namaSekolah', 'Nama sekolah', s.namaSekolah);
  add('Identitas', 'namaPerpustakaan', 'Nama perpustakaan', s.namaPerpustakaan);
  add('Identitas', 'jenjang', 'Jenjang', s.jenjang);
  add('Identitas', 'alamat', 'Alamat', s.alamat);
  add('Identitas', 'kabupatenKota', 'Kabupaten/kota', s.kabupatenKota);
  add('Identitas', 'provinsi', 'Provinsi', s.provinsi);
  add('Identitas', 'kepalaPerpustakaan', 'Kepala perpustakaan', s.kepalaPerpustakaan);
  add('Koleksi', 'judul', 'Jumlah judul koleksi', inv.ringkasan.judul, 'posisi saat ekspor');
  add('Koleksi', 'eksemplar', 'Jumlah eksemplar koleksi', inv.ringkasan.eksemplar, 'posisi saat ekspor');
  inv.komposisi.forEach(function (k) { add('Koleksi', 'jenis_' + k.label, 'Eksemplar ' + k.label.toLowerCase(), k.eksemplar, k.judul + ' judul'); });
  add('Koleksi', 'eksemplarBaru', 'Penambahan eksemplar dalam periode', inv.mutasi.masuk);
  add('Anggota', 'anggotaTotal', 'Jumlah anggota aktif', anggota.length);
  add('Anggota', 'anggotaSiswa', 'Anggota siswa', anggota.filter(function (m) { return m.jenisAnggota === 'siswa'; }).length);
  add('Anggota', 'anggotaGuru', 'Anggota guru/tendik', anggota.filter(function (m) { return m.jenisAnggota !== 'siswa'; }).length);
  add('Pemanfaatan', 'kunjunganTotal', 'Jumlah kunjungan dalam periode', svc.kunjungan.total + svc.kunjungan.tamu);
  add('Pemanfaatan', 'kunjunganHarian', 'Rata-rata kunjungan per hari layanan', svc.kunjungan.rataPerHari, svc.kunjungan.hariLayanan + ' hari layanan');
  add('Pemanfaatan', 'peminjamanEksemplar', 'Jumlah eksemplar dipinjam', svc.sirkulasi.eksemplarDipinjam);
  add('Pemanfaatan', 'peminjamBerbeda', 'Jumlah peminjam berbeda', svc.sirkulasi.peminjamBerbeda);
  add('Pemanfaatan', 'bacaDiTempat', 'Buku dibaca di tempat', svc.kunjungan.bacaDiTempat);
  add('Tenaga', 'tenagaTotal', 'Jumlah tenaga perpustakaan', tenaga.length);
  add('Tenaga', 'tenagaTerlatih', 'Tenaga yang pernah mengikuti pelatihan', tenaga.filter(function (t) { return terlatih[t.tenagaId]; }).length);
  add('Kegiatan', 'kegiatanLiterasi', 'Kegiatan literasi terlaksana', act.ringkasan.terlaksana);
  add('Kegiatan', 'pesertaKegiatan', 'Jumlah peserta kegiatan', act.ringkasan.peserta);
  add('Sarana', 'sarprasJenis', 'Jenis sarana tercatat', sar.length);
  add('Sarana', 'sarprasUnit', 'Unit sarana tercatat', sar.reduce(function (t, x) { return t + (+x.jumlah || 0); }, 0));
  var luas = Table_('STANDAR').all().filter(function (x) { return x.rumus === 'manual' && /luas/i.test(x.uraian) && x.nilaiManual !== ''; })[0];
  add('Sarana', 'luasRuang', 'Luas ruang perpustakaan (m²)', luas ? luas.nilaiManual : '', luas ? 'dari Cek Pemenuhan Standar' : 'isi di Cek Pemenuhan Standar');
  return { dari: r.dari, sampai: r.sampai, fields: f };
}

// ============================================================ Arsip laporan (PRD 6.7)

var JENIS_ARSIP = ['inventaris', 'pelayanan', 'kegiatan', 'pengelolaan', 'bulanan', 'semester', 'tahunan', 'tahun_pelajaran', 'iplm', 'standar', 'akreditasi', 'peringkat', 'jurnal', 'lainnya'];

/** Nomor dokumen dari format pengaturan cetak, mis. "{no}/PERPUS/{romawi}/{tahun}". */
function documentNumber_(s, seq, tgl) {
  var romawi = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][+tgl.slice(5, 7) - 1];
  return String(s.cetakFormatNomor || '{no}/PERPUS/{romawi}/{tahun}')
    .replace('{no}', (seq < 10 ? '00' : seq < 100 ? '0' : '') + seq).replace('{romawi}', romawi)
    .replace('{bulan}', tgl.slice(5, 7)).replace('{tahun}', tgl.slice(0, 4));
}

function archiveNext_(payload) {
  var s = readSettings_();
  if (s.cetakNomorDokumen !== 'true') return { nomor: '' };
  var tgl = todayLocal_();
  var seq = Table_('ARSIP_LAPORAN').all().filter(function (a) { return localDateOf_(a.createdAt).slice(0, 4) === tgl.slice(0, 4); }).length + 1;
  return { nomor: documentNumber_(s, seq, tgl) };
}

/** Simpan snapshot laporan (HTML siap cetak) ke Drive; data transaksi berikutnya tidak mengubahnya. */
function archiveCreate_(payload, ctx) {
  var jenis = requireString_(payload, 'jenisLaporan', { label: 'Jenis laporan', oneOf: JENIS_ARSIP });
  var judul = requireString_(payload, 'judul', { label: 'Judul', max: 200 });
  var dari = optionalString_(payload, 'periodeMulai', { max: 10 });
  var sampai = optionalString_(payload, 'periodeSelesai', { max: 10 });
  var htmlStr = String(payload.html || '');
  if (!htmlStr) throw AppError_(ERR.VALIDATION, 'Isi laporan kosong.');
  if (htmlStr.length > 3 * 1024 * 1024) throw AppError_(ERR.VALIDATION, 'Laporan terlalu besar untuk diarsipkan (maks 3 MB).');
  var nomor = archiveNext_().nomor;
  if (nomor) htmlStr = htmlStr.replace('{{NOMOR_DOKUMEN}}', nomor);
  var fname = judul.replace(/[\\\/:*?"<>|]+/g, '_') + ' — ' + todayLocal_() + '.html';
  var file = filesFolder_('Arsip Laporan').createFile(Utilities.newBlob(htmlStr, 'text/html', fname));
  var param = payload.parameter && typeof payload.parameter === 'object' ? payload.parameter : {};
  if (nomor) param.nomorDokumen = nomor;
  var row = Table_('ARSIP_LAPORAN').insert({
    arsipId: newId_('ARS'), jenisLaporan: jenis, judul: judul, periodeMulai: dari, periodeSelesai: sampai,
    parameter: param, snapshotFileId: file.getId(), createdAt: nowIso_(), createdBy: ctx.user.userId
  });
  logActivity_(ctx, 'archive.create', 'ARSIP_LAPORAN', row.arsipId, 'Arsip laporan "' + judul + '"');
  return { item: stripRow_(row), nomor: nomor };
}

function archiveList_(payload) {
  var users = namesById_('USERS', 'userId', 'nama');
  var rows = Table_('ARSIP_LAPORAN').all();
  if (payload && payload.tahun) rows = rows.filter(function (a) { return String(a.createdAt).slice(0, 4) === String(payload.tahun) || String(a.periodeMulai).slice(0, 4) === String(payload.tahun); });
  return listQuery_(rows, payload, {
    search: ['judul'], filters: ['jenisLaporan'],
    sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); },
    map: function (a) { var o = stripRow_(a); o.pembuat = users[a.createdBy] || ''; o.nomorDokumen = (a.parameter && a.parameter.nomorDokumen) || ''; return o; }
  });
}

function archiveGet_(payload) {
  var a = getById_(Table_('ARSIP_LAPORAN'), 'arsipId', payload && payload.arsipId, 'Arsip');
  var f = ownFile_(a.snapshotFileId);
  var o = stripRow_(a);
  o.html = f.getBlob().getDataAsString();
  return { item: o };
}

function archiveDelete_(payload, ctx) {
  var t = Table_('ARSIP_LAPORAN');
  var a = getById_(t, 'arsipId', payload && payload.arsipId, 'Arsip');
  trashOwnFile_(a.snapshotFileId);
  t.clear(a._row);
  logActivity_(ctx, 'archive.delete', 'ARSIP_LAPORAN', a.arsipId, 'Arsip laporan "' + a.judul + '" dihapus');
  return { ok: true };
}

// ============================================================
// apps-script/Procurement.gs
// ============================================================

/**
 * Usulan buku (PRD 5.32), pengadaan dan penerimaan (PRD 5.12).
 * Catatan PRD: data ini bukan pengganti faktur/kuitansi/kontrak resmi; harga & sumber dana diisi
 * hanya bila petugas memegang dokumen pendukung.
 */

var STATUS_USULAN = ['diusulkan', 'disetujui', 'dibeli', 'ditolak'];
var JENIS_PENGUSUL = ['guru', 'siswa', 'petugas', 'kepala_sekolah', 'lainnya'];
var PRIORITAS = ['tinggi', 'sedang', 'rendah'];

var USULAN_SPEC = {
  tanggal: { label: 'Tanggal', type: 'date' },
  judul: { label: 'Judul', req: true, max: 300 },
  pengarang: { label: 'Pengarang', max: 200 },
  isbn: { label: 'ISBN', max: 20 },
  pengusul: { label: 'Pengusul', req: true, max: 120 },
  jenisPengusul: { label: 'Jenis pengusul', oneOf: JENIS_PENGUSUL },
  mataPelajaran: { label: 'Mata pelajaran', max: 80 },
  alasan: { label: 'Alasan', max: 500 },
  prioritas: { label: 'Prioritas', oneOf: PRIORITAS }
};

// ---------------------------------------------------------------- Usulan buku

function proposalsList_(payload) {
  var p = Object.assign({}, payload);
  return listQuery_(Table_('USULAN_BUKU').all(), p, {
    search: ['judul', 'pengarang', 'pengusul', 'mataPelajaran'],
    filters: ['status', 'prioritas', 'jenisPengusul'],
    sort: function (a, b) {
      var pr = { tinggi: 0, sedang: 1, rendah: 2 };
      return (pr[a.prioritas] - pr[b.prioritas]) || String(b.tanggal).localeCompare(String(a.tanggal));
    }
  });
}

function proposalsCreate_(payload, ctx) {
  var data = cleanFields_(payload, USULAN_SPEC);
  data.usulanId = newId_('USL');
  data.tanggal = data.tanggal || todayLocal_();
  data.jenisPengusul = data.jenisPengusul || 'guru';
  data.prioritas = data.prioritas || 'sedang';
  data.status = 'diusulkan';
  data.alasanTolak = '';
  data.pengadaanId = '';
  var row = Table_('USULAN_BUKU').insert(Object.assign(data, auditNew_(ctx)));
  logActivity_(ctx, 'proposals.create', 'USULAN_BUKU', row.usulanId, 'Usulan "' + data.judul + '" dari ' + data.pengusul);
  return { item: stripRow_(row) };
}

function proposalsUpdate_(payload, ctx) {
  var t = Table_('USULAN_BUKU');
  var row = getById_(t, 'usulanId', payload.usulanId, 'Usulan');
  if (row.status === 'dibeli') throw AppError_(ERR.CONFLICT, 'Usulan yang sudah dibeli tidak dapat diubah.');
  var item = applyUpdate_(t, row, cleanFields_(payload, USULAN_SPEC, true), ctx);
  return { item: item };
}

/** Setujui / tolak (wajib alasan) / kembalikan ke diusulkan. 'dibeli' hanya lewat pengadaan. */
function proposalsSetStatus_(payload, ctx) {
  var t = Table_('USULAN_BUKU');
  var row = getById_(t, 'usulanId', payload.usulanId, 'Usulan');
  var status = requireString_(payload, 'status', { label: 'Status', oneOf: ['diusulkan', 'disetujui', 'ditolak'] });
  if (row.status === 'dibeli') throw AppError_(ERR.CONFLICT, 'Usulan sudah dibeli lewat pengadaan.');
  var patch = { status: status, alasanTolak: '' };
  if (status === 'ditolak') patch.alasanTolak = requireString_(payload, 'alasanTolak', { label: 'Alasan penolakan', max: 300 });
  var item = applyUpdate_(t, row, patch, ctx);
  logActivity_(ctx, 'proposals.setStatus', 'USULAN_BUKU', row.usulanId, 'Usulan "' + row.judul + '" → ' + status);
  return { item: item };
}

// ---------------------------------------------------------------- Pengadaan

var PENGADAAN_SPEC = {
  tanggal: { label: 'Tanggal', type: 'date', req: true },
  sumberDana: { label: 'Sumber dana / perolehan', req: true, max: 100 },
  penyedia: { label: 'Penyedia / pemberi', max: 150 },
  referensiDokumen: { label: 'Referensi dokumen', max: 150 },
  catatan: { label: 'Catatan', max: 500 }
};

/**
 * items: [{ bukuId? | usulanId? | judul, jumlahDipesan, hargaSatuan? }]
 * Baris tanpa bukuId (judul baru / dari usulan) dikatalogkan saat penerimaan.
 */
function procurementsCreate_(payload, ctx) {
  var data = cleanFields_(payload, PENGADAAN_SPEC);
  var items = Array.isArray(payload.items) ? payload.items : [];
  if (!items.length) throw AppError_(ERR.VALIDATION, 'Tambahkan minimal satu judul buku.', { field: 'items' });
  if (items.length > 200) throw AppError_(ERR.VALIDATION, 'Maksimal 200 judul per pengadaan.');
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var ut = Table_('USULAN_BUKU');
  var usulan = indexBy_(ut.all(), 'usulanId');
  var pengadaanId = newId_('PGD');
  var audit = auditNew_(ctx);
  var totalEks = 0, totalHarga = 0;
  var usedProposals = [];
  var details = items.map(function (it, i) {
    var label = 'Baris ' + (i + 1);
    var jumlah = Number(it.jumlahDipesan);
    if (!isFinite(jumlah) || jumlah < 1 || jumlah > 500 || Math.floor(jumlah) !== jumlah) throw AppError_(ERR.VALIDATION, label + ': jumlah harus 1–500.');
    var harga = it.hargaSatuan === '' || it.hargaSatuan === undefined || it.hargaSatuan === null ? '' : Number(it.hargaSatuan);
    if (harga !== '' && (!isFinite(harga) || harga < 0 || harga > 100000000)) throw AppError_(ERR.VALIDATION, label + ': harga tidak valid.');
    var judul = String(it.judul || '').trim().slice(0, 300);
    var bukuId = '';
    if (it.bukuId) {
      if (!books[it.bukuId]) throw AppError_(ERR.NOT_FOUND, label + ': buku tidak ditemukan.');
      bukuId = it.bukuId; judul = books[bukuId].judul;
    }
    var catatan = String(it.catatan || '').slice(0, 300);
    if (it.usulanId) {
      var u = usulan[it.usulanId];
      if (!u) throw AppError_(ERR.NOT_FOUND, label + ': usulan tidak ditemukan.');
      if (u.status !== 'disetujui') throw AppError_(ERR.CONFLICT, 'Usulan "' + u.judul + '" belum disetujui.');
      judul = judul || u.judul;
      catatan = catatan || ('Usulan ' + u.pengusul + (u.pengarang ? ' · ' + u.pengarang : ''));
      usedProposals.push(u);
    }
    if (!judul) throw AppError_(ERR.VALIDATION, label + ': judul wajib diisi.');
    totalEks += jumlah;
    if (harga !== '') totalHarga += harga * jumlah;
    return Object.assign({ detailId: newId_('DPG'), pengadaanId: pengadaanId, bukuId: bukuId, judulSnapshot: judul,
      jumlahDipesan: jumlah, hargaSatuan: harga, subtotal: harga === '' ? '' : harga * jumlah, catatan: catatan }, audit);
  });
  var head = Table_('PENGADAAN').insert(Object.assign(data, {
    pengadaanId: pengadaanId, nomorPengadaan: nextNumber_('PENGADAAN', 'nomorPengadaan', 'PGD', data.tanggal),
    totalJudul: details.length, totalEksemplar: totalEks, totalHarga: totalHarga, status: 'dipesan'
  }, audit));
  Table_('DETAIL_PENGADAAN').insertMany(details);
  usedProposals.forEach(function (u) {
    ut.update(u._row, { status: 'dibeli', pengadaanId: pengadaanId, updatedAt: audit.updatedAt, updatedBy: ctx.user.userId });
  });
  logActivity_(ctx, 'procurements.create', 'PENGADAAN', pengadaanId, head.nomorPengadaan + ': ' + details.length + ' judul, ' + totalEks + ' eksemplar');
  return { item: stripRow_(head) };
}

/** Rangkuman diterima per baris detail pengadaan. */
function receivedByDetail_(pengadaanId) {
  var out = {};
  Table_('PENERIMAAN').all().forEach(function (r) {
    if (r.pengadaanId === pengadaanId) out[r.detailPengadaanId] = (out[r.detailPengadaanId] || 0) + (+r.jumlahDiterima || 0);
  });
  return out;
}

function procurementsList_(payload) {
  var rec = {};
  Table_('PENERIMAAN').all().forEach(function (r) { rec[r.pengadaanId] = (rec[r.pengadaanId] || 0) + (+r.jumlahDiterima || 0); });
  return listQuery_(Table_('PENGADAAN').all(), payload, {
    search: ['nomorPengadaan', 'sumberDana', 'penyedia', 'referensiDokumen'], filters: ['status'],
    sort: function (a, b) { return String(b.tanggal).localeCompare(String(a.tanggal)) || String(b.createdAt).localeCompare(String(a.createdAt)); },
    map: function (r) { var o = stripRow_(r); o.diterima = rec[r.pengadaanId] || 0; return o; }
  });
}

function procurementsGet_(payload) {
  var head = getById_(Table_('PENGADAAN'), 'pengadaanId', payload.pengadaanId, 'Pengadaan');
  var rec = receivedByDetail_(head.pengadaanId);
  var detail = Table_('DETAIL_PENGADAAN').all().filter(function (d) { return d.pengadaanId === head.pengadaanId; }).map(function (d) {
    var o = stripRow_(d); o.diterima = rec[d.detailId] || 0; o.sisa = Math.max(0, d.jumlahDipesan - o.diterima); return o;
  });
  var penerimaan = Table_('PENERIMAAN').all().filter(function (r) { return r.pengadaanId === head.pengadaanId; })
    .sort(function (a, b) { return String(a.tanggalTerima).localeCompare(String(b.tanggalTerima)); }).map(stripRow_);
  var eksemplar = Table_('EKSEMPLAR').all().filter(function (e) { return e.pengadaanId === head.pengadaanId; }).sort(byText_('nomorInduk'))
    .map(function (e) { return { eksemplarId: e.eksemplarId, nomorInduk: e.nomorInduk, bukuId: e.bukuId }; });
  return { item: stripRow_(head), detail: detail, penerimaan: penerimaan, eksemplar: eksemplar };
}

function procurementsCancel_(payload, ctx) {
  var t = Table_('PENGADAAN');
  var head = getById_(t, 'pengadaanId', payload.pengadaanId, 'Pengadaan');
  var alasan = requireString_(payload, 'alasan', { label: 'Alasan', max: 300 });
  var rec = receivedByDetail_(head.pengadaanId);
  if (Object.keys(rec).some(function (k) { return rec[k] > 0; })) throw AppError_(ERR.CONFLICT, 'Pengadaan yang sudah ada penerimaannya tidak dapat dibatalkan.');
  var item = applyUpdate_(t, head, { status: 'batal', catatan: (head.catatan ? head.catatan + ' | ' : '') + 'Dibatalkan: ' + alasan }, ctx);
  var ut = Table_('USULAN_BUKU');
  ut.all().forEach(function (u) { if (u.pengadaanId === head.pengadaanId) ut.update(u._row, { status: 'disetujui', pengadaanId: '' }); });
  logActivity_(ctx, 'procurements.cancel', 'PENGADAAN', head.pengadaanId, 'Membatalkan ' + head.nomorPengadaan + ': ' + alasan);
  return { item: item };
}

// ---------------------------------------------------------------- Penerimaan

/**
 * Terima buku dari satu pengadaan. items: [{ detailId, jumlahDiterima, kondisi?, bukuId? }]
 * Eksemplar dibuat otomatis (nomor induk berurutan) dengan harga & sumber dari pengadaan.
 */
function receiptsCreate_(payload, ctx) {
  var ht = Table_('PENGADAAN');
  var head = getById_(ht, 'pengadaanId', payload.pengadaanId, 'Pengadaan');
  if (head.status === 'batal') throw AppError_(ERR.CONFLICT, 'Pengadaan sudah dibatalkan.');
  var tanggal = optionalString_(payload, 'tanggalTerima', { label: 'Tanggal terima', max: 10 }) || todayLocal_();
  if (!DATE_RE.test(tanggal) || tanggal > todayLocal_()) throw AppError_(ERR.VALIDATION, 'Tanggal terima tidak valid.', { field: 'tanggalTerima' });
  var items = (Array.isArray(payload.items) ? payload.items : []).filter(function (it) { return Number(it.jumlahDiterima) > 0; });
  if (!items.length) throw AppError_(ERR.VALIDATION, 'Isi jumlah diterima minimal pada satu judul.');
  var dt = Table_('DETAIL_PENGADAAN');
  var details = indexBy_(dt.all().filter(function (d) { return d.pengadaanId === head.pengadaanId; }), 'detailId');
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var rec = receivedByDetail_(head.pengadaanId);
  var meta = {
    nomorReferensi: optionalString_(payload, 'nomorReferensi', { label: 'Nomor BA / referensi', max: 100 }),
    pihakPenyerah: optionalString_(payload, 'pihakPenyerah', { label: 'Pihak penyerah', max: 120 }),
    pihakPenerima: optionalString_(payload, 'pihakPenerima', { label: 'Pihak penerima', max: 120 }) || ctx.user.nama || '',
    catatan: optionalString_(payload, 'catatan', { label: 'Catatan', max: 300 }),
    lokasiRak: optionalString_(payload, 'lokasiRak', { label: 'Lokasi rak', max: 30 })
  };
  // Validasi seluruh baris dulu agar tidak ada penerimaan setengah jadi.
  var plan = items.map(function (it) {
    var d = details[it.detailId];
    if (!d) throw AppError_(ERR.NOT_FOUND, 'Baris pengadaan tidak ditemukan.');
    var n = Number(it.jumlahDiterima);
    if (Math.floor(n) !== n || n < 1) throw AppError_(ERR.VALIDATION, d.judulSnapshot + ': jumlah diterima tidak valid.');
    var sisa = d.jumlahDipesan - (rec[d.detailId] || 0);
    if (n > sisa) throw AppError_(ERR.CONFLICT, d.judulSnapshot + ': diterima ' + n + ' melebihi sisa pesanan (' + sisa + ').');
    var bukuId = d.bukuId || it.bukuId || '';
    if (!bukuId || !books[bukuId]) throw AppError_(ERR.VALIDATION, '"' + d.judulSnapshot + '" belum dikatalogkan. Pilih atau tambahkan data bukunya dulu.', { detailId: d.detailId, needsCatalog: true });
    var kondisi = KONDISI_EKS.indexOf(it.kondisi) >= 0 ? it.kondisi : 'baik';
    return { d: d, n: n, bukuId: bukuId, kondisi: kondisi };
  });
  var created = [];
  var audit = auditNew_(ctx);
  plan.forEach(function (x) {
    if (!x.d.bukuId) dt.update(x.d._row, { bukuId: x.bukuId, updatedAt: audit.updatedAt, updatedBy: ctx.user.userId });
    var copies = createCopies_(books[x.bukuId], {
      jumlah: x.n, tanggalPerolehan: tanggal, sumberPerolehan: head.sumberDana, hargaPerolehan: x.d.hargaSatuan,
      pengadaanId: head.pengadaanId, lokasiRak: meta.lokasiRak, kondisi: x.kondisi
    }, ctx);
    Table_('PENERIMAAN').insert(Object.assign({
      penerimaanId: newId_('TRM'), pengadaanId: head.pengadaanId, detailPengadaanId: x.d.detailId, bukuId: x.bukuId,
      nomorReferensi: meta.nomorReferensi, tanggalTerima: tanggal, pihakPenyerah: meta.pihakPenyerah, pihakPenerima: meta.pihakPenerima,
      jumlahDipesan: x.d.jumlahDipesan, jumlahDiterima: x.n, kondisi: x.kondisi, lampiranFileId: '', catatan: meta.catatan
    }, audit));
    rec[x.d.detailId] = (rec[x.d.detailId] || 0) + x.n;
    created = created.concat(copies);
  });
  var selesai = Object.keys(details).every(function (k) { return (rec[k] || 0) >= details[k].jumlahDipesan; });
  applyUpdate_(ht, head, { status: selesai ? 'selesai' : 'sebagian' }, ctx);
  logActivity_(ctx, 'receipts.create', 'PENERIMAAN', head.pengadaanId, head.nomorPengadaan + ': diterima ' + created.length + ' eksemplar' +
    (created.length ? ' (' + created[0].nomorInduk + (created.length > 1 ? ' – ' + created[created.length - 1].nomorInduk : '') + ')' : ''));
  return { eksemplar: created, status: selesai ? 'selesai' : 'sebagian' };
}

/** Riwayat penerimaan seluruh pengadaan (menu Penerimaan Buku). */
function receiptsList_(payload) {
  var heads = indexBy_(Table_('PENGADAAN').all(), 'pengadaanId');
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var rows = Table_('PENERIMAAN').all().map(function (r) {
    var o = stripRow_(r);
    o.nomorPengadaan = (heads[r.pengadaanId] || {}).nomorPengadaan || '';
    o.judul = (books[r.bukuId] || {}).judul || '';
    return o;
  });
  return listQuery_(rows, payload, {
    search: ['nomorPengadaan', 'judul', 'nomorReferensi', 'pihakPenyerah'],
    sort: function (a, b) { return String(b.tanggalTerima).localeCompare(String(a.tanggalTerima)) || String(b.createdAt).localeCompare(String(a.createdAt)); }
  });
}

// ============================================================
// apps-script/Reports.gs
// ============================================================

/**
 * Laporan inventaris (PRD 5.14, 5.29 komposisi koleksi) dan laporan pelayanan (sirkulasi + kunjungan).
 * Semua angka dihitung langsung dari sheet; tidak ada tabel ringkasan terpisah.
 */

function countBy_(rows, keyFn) {
  var out = {};
  rows.forEach(function (r) { var k = keyFn(r) || '(kosong)'; out[k] = (out[k] || 0) + 1; });
  return Object.keys(out).map(function (k) { return { label: k, jumlah: out[k] }; }).sort(function (a, b) { return b.jumlah - a.jumlah; });
}

function reportRange_(p) {
  var today = todayLocal_();
  var dari = (p && p.dari) || today.slice(0, 4) + '-01-01';
  var sampai = (p && p.sampai) || today;
  if (!DATE_RE.test(dari) || !DATE_RE.test(sampai) || sampai < dari) throw AppError_(ERR.VALIDATION, 'Rentang tanggal tidak valid.');
  return { dari: dari, sampai: sampai, has: function (d) { return !!d && String(d).slice(0, 10) >= dari && String(d).slice(0, 10) <= sampai; } };
}

/** Laporan inventaris: posisi koleksi saat ini + mutasi dalam periode. */
function reportsInventory_(payload) {
  var r = reportRange_(payload);
  var books = Table_('BUKU').all();
  var bookBy = indexBy_(books, 'bukuId');
  var kat = indexBy_(Table_('KATEGORI').all(), 'kategoriId');
  var jenis = indexBy_(Table_('JENIS_KOLEKSI').all(), 'jenisKoleksiId');
  var copies = Table_('EKSEMPLAR').all();
  var aktif = copies.filter(function (e) { return e.status !== 'dihapus'; });
  var judulAktif = {};
  aktif.forEach(function (e) { judulAktif[e.bukuId] = true; });
  var activeBooks = books.filter(function (b) { return judulAktif[b.bukuId]; });

  // Komposisi per jenis koleksi: judul & eksemplar.
  var komposisi = {};
  activeBooks.forEach(function (b) {
    var j = jenis[b.jenisKoleksiId] || { nama: '(tanpa jenis)', kelompok: '' };
    var k = komposisi[j.nama] || (komposisi[j.nama] = { label: j.nama, kelompok: j.kelompok, judul: 0, eksemplar: 0 });
    k.judul++;
  });
  aktif.forEach(function (e) {
    var b = bookBy[e.bukuId] || {};
    var j = jenis[b.jenisKoleksiId] || { nama: '(tanpa jenis)' };
    if (komposisi[j.nama]) komposisi[j.nama].eksemplar++;
  });
  var nilai = aktif.reduce(function (s, e) { return s + (+e.hargaPerolehan || 0); }, 0);

  var mutasiMasuk = copies.filter(function (e) { return r.has(e.tanggalPerolehan); });
  var riwayat = Table_('KONDISI_BUKU').all().filter(function (k) { return r.has(k.tanggal) && k.statusBaru !== k.statusLama; });
  var keluar = function (st) { return riwayat.filter(function (k) { return k.statusBaru === st; }).length; };
  var pengadaan = Table_('PENGADAAN').all().filter(function (p) { return r.has(p.tanggal) && p.status !== 'batal'; });
  var opname = Table_('STOCK_OPNAME').all().filter(function (o) { return r.has(o.tanggalMulai); })
    .map(function (o) { return { nama: o.nama, tanggal: o.tanggalMulai, status: o.status, total: o.totalEksemplar, sesuai: o.totalSesuai, selisih: o.totalSelisih }; });

  return {
    dari: r.dari, sampai: r.sampai,
    ringkasan: { judul: activeBooks.length, eksemplar: aktif.length, nilaiPerolehan: nilai,
      tersedia: aktif.filter(function (e) { return e.status === 'tersedia'; }).length },
    perStatus: countBy_(aktif, function (e) { return e.status; }),
    perKondisi: countBy_(aktif, function (e) { return e.kondisi; }),
    komposisi: Object.keys(komposisi).map(function (k) { return komposisi[k]; }).sort(function (a, b) { return b.eksemplar - a.eksemplar; }),
    perKategori: countBy_(aktif, function (e) { var b = bookBy[e.bukuId] || {}; var k = kat[b.kategoriId]; return k ? (k.kode + ' ' + k.nama) : ''; }),
    perBahasa: countBy_(activeBooks, function (b) { return b.bahasa || 'Indonesia'; }),
    perJenjang: countBy_(activeBooks, function (b) { return b.jenjangPembaca; }),
    perTahunTerbit: countBy_(activeBooks, function (b) { var y = +b.tahunTerbit; return !y ? '' : y >= 2020 ? '2020–sekarang' : y >= 2010 ? '2010–2019' : y >= 2000 ? '2000–2009' : 'sebelum 2000'; }),
    mutasi: {
      masuk: mutasiMasuk.length,
      masukPerSumber: countBy_(mutasiMasuk, function (e) { return e.sumberPerolehan; }),
      nilaiMasuk: mutasiMasuk.reduce(function (s, e) { return s + (+e.hargaPerolehan || 0); }, 0),
      hilang: keluar('hilang'), rusak: keluar('rusak'), dihapus: keluar('dihapus'),
      pengadaan: pengadaan.length, eksemplarDipesan: pengadaan.reduce(function (s, p) { return s + (+p.totalEksemplar || 0); }, 0)
    },
    opname: opname
  };
}

/** Laporan pelayanan: peminjaman, pengembalian, keterlambatan, denda, kunjungan, buku & peminjam terpopuler. */
function reportsService_(payload) {
  var r = reportRange_(payload);
  var heads = Table_('PEMINJAMAN').all().filter(function (h) { return h.status !== 'batal'; });
  var headBy = indexBy_(heads, 'pinjamId');
  var details = Table_('DETAIL_PINJAM').all().filter(function (d) { return headBy[d.pinjamId]; });
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var jenis = indexBy_(Table_('JENIS_KOLEKSI').all(), 'jenisKoleksiId');

  var pinjamPeriode = heads.filter(function (h) { return r.has(h.tanggalPinjam); });
  var regulerIds = {};
  pinjamPeriode.forEach(function (h) { if (h.jenisPinjam !== 'paket') regulerIds[h.pinjamId] = h; });
  var detPinjam = details.filter(function (d) { return regulerIds[d.pinjamId]; });
  var kembali = details.filter(function (d) { return d.status === 'kembali' && r.has(d.tanggalKembali); });
  var terlambat = kembali.filter(function (d) { return +d.hariTerlambat > 0; });
  var dendaRows = details.filter(function (d) { return +d.denda > 0 && r.has(d.tanggalKembali); });
  var sumDenda = function (st) { return dendaRows.filter(function (d) { return !st || d.dendaStatus === st; }).reduce(function (s, d) { return s + (+d.denda || 0); }, 0); };

  var top = function (rows, keyFn, labelFn, n) {
    var m = {};
    rows.forEach(function (x) { var k = keyFn(x); if (!k) return; (m[k] = m[k] || { label: labelFn(x), jumlah: 0 }).jumlah++; });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.jumlah - a.jumlah; }).slice(0, n || 10);
  };
  var vis = visitsRecap_({ periode: 'rentang', dari: r.dari, sampai: r.sampai });
  var paket = heads.filter(function (h) { return h.jenisPinjam === 'paket' && r.has(h.tanggalPinjam); });
  var hilang = Table_('KEHILANGAN').all().filter(function (k) { return r.has(k.tanggal); });

  return {
    dari: r.dari, sampai: r.sampai,
    sirkulasi: {
      transaksi: Object.keys(regulerIds).length, eksemplarDipinjam: detPinjam.length,
      peminjamBerbeda: Object.keys(indexBy_(Object.keys(regulerIds).map(function (k) { return regulerIds[k]; }), 'anggotaId')).length,
      dikembalikan: kembali.length, terlambat: terlambat.length,
      persenTepatWaktu: kembali.length ? Math.round((kembali.length - terlambat.length) / kembali.length * 100) : 0,
      masihDipinjam: details.filter(function (d) { return d.status === 'dipinjam' && headBy[d.pinjamId].jenisPinjam !== 'paket'; }).length,
      bukuPaketDibagikan: details.filter(function (d) { return paket.some(function (h) { return h.pinjamId === d.pinjamId; }); }).length,
      hilangRusak: hilang.length
    },
    denda: { total: sumDenda(''), lunas: sumDenda('lunas'), dibebaskan: sumDenda('dibebaskan'), belum: sumDenda('belum') },
    kunjungan: { total: vis.total, tamu: vis.tamu, pengunjungUnik: vis.pengunjungUnik, rataPerHari: vis.rataPerHari, hariLayanan: vis.hariLayanan, bacaDiTempat: vis.bacaDiTempat, perTujuan: vis.perTujuan },
    pinjamPerBulan: countBy_(pinjamPeriode.filter(function (h) { return regulerIds[h.pinjamId]; }), function (h) { return h.tanggalPinjam.slice(0, 7); })
      .sort(function (a, b) { return a.label.localeCompare(b.label); }),
    pinjamPerKelas: countBy_(detPinjam, function (d) { return regulerIds[d.pinjamId].kelasSnapshot; }),
    pinjamPerJenis: countBy_(detPinjam, function (d) { var b = books[d.bukuId] || {}; return (jenis[b.jenisKoleksiId] || {}).nama; }),
    bukuTerpopuler: top(detPinjam, function (d) { return d.bukuId; }, function (d) { return d.judulSnapshot; }),
    peminjamTeraktif: top(detPinjam, function (d) { return regulerIds[d.pinjamId].anggotaId; }, function (d) { var h = regulerIds[d.pinjamId]; return h.anggotaNamaSnapshot + (h.kelasSnapshot ? ' (' + h.kelasSnapshot + ')' : ''); })
  };
}

// ============================================================
// apps-script/Routes.gs
// ============================================================

/**
 * Daftar aksi API backend SEKOLAH.
 * Dibangun lewat fungsi (bukan variabel global) karena urutan pemuatan file .gs
 * tidak dijamin: handler di file lain mungkin belum terdefinisi saat file ini dimuat.
 */
function getRoutes_() {
  var routes = {
    'system.info': { handler: systemInfo_, public: true },
    'system.updateInfo': { handler: systemUpdateInfo_, roles: [ROLES.ADMIN] },

    'auth.login': { handler: authLogin_, public: true, lock: true },
    'auth.logout': { handler: authLogout_, lock: true, allowWhenPasswordChangeRequired: true },
    'auth.logoutAll': { handler: authLogoutAll_, lock: true },
    'auth.me': { handler: authMe_, allowWhenPasswordChangeRequired: true },
    'auth.changePassword': { handler: authChangePassword_, lock: true, allowWhenPasswordChangeRequired: true },

    'settings.get': { handler: settingsGet_ },
    'settings.update': { handler: settingsUpdate_, lock: true, idempotent: true },

    'users.list': { handler: usersList_, roles: [ROLES.ADMIN] },
    'users.create': { handler: usersCreate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'users.update': { handler: usersUpdate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'users.resetPassword': { handler: usersResetPassword_, roles: [ROLES.ADMIN], lock: true, idempotent: true },

    // ---- Tahap 1A: data master ----
    'dashboard.summary': { handler: dashboardSummary_ },
    'master.options': { handler: masterOptions_ },

    'kategori.list': { handler: kategoriList_ },
    'kategori.create': { handler: kategoriCreate_, lock: true, idempotent: true },
    'kategori.update': { handler: kategoriUpdate_, lock: true, idempotent: true },
    'jenisKoleksi.list': { handler: jenisList_ },
    'jenisKoleksi.create': { handler: jenisCreate_, lock: true, idempotent: true },
    'jenisKoleksi.update': { handler: jenisUpdate_, lock: true, idempotent: true },

    'tahun.list': { handler: tahunList_ },
    'tahun.create': { handler: tahunCreate_, lock: true, idempotent: true },
    'tahun.update': { handler: tahunUpdate_, lock: true, idempotent: true },
    'tahun.setActive': { handler: tahunSetActive_, lock: true, idempotent: true },
    'kelas.list': { handler: kelasList_ },
    'kelas.create': { handler: kelasCreate_, lock: true, idempotent: true },
    'kelas.update': { handler: kelasUpdate_, lock: true, idempotent: true },

    'books.list': { handler: booksList_ },
    'books.get': { handler: booksGet_ },
    'books.create': { handler: booksCreate_, lock: true, idempotent: true },
    'books.update': { handler: booksUpdate_, lock: true, idempotent: true },
    'books.setStatus': { handler: booksSetStatus_, lock: true, idempotent: true },
    'copies.list': { handler: copiesList_ },
    'copies.create': { handler: copiesCreate_, lock: true, idempotent: true },
    'copies.update': { handler: copiesUpdate_, lock: true, idempotent: true },

    'members.list': { handler: membersList_ },
    'members.create': { handler: membersCreate_, lock: true, idempotent: true },
    'members.update': { handler: membersUpdate_, lock: true, idempotent: true },

    // ---- Tahap 1B: sirkulasi ----
    'holidays.list': { handler: holidaysList_ },
    'holidays.create': { handler: holidaysCreate_, lock: true, idempotent: true },
    'holidays.delete': { handler: holidaysDelete_, lock: true, idempotent: true },
    'holidays.importFixed': { handler: holidaysImportFixed_, lock: true, idempotent: true },
    'loans.checkMember': { handler: loansCheckMember_ },
    'copies.lookup': { handler: copiesLookup_ },
    'loans.create': { handler: loansCreate_, lock: true, idempotent: true },
    'loans.list': { handler: loansList_ },
    'loans.get': { handler: loansGet_ },
    'loans.cancel': { handler: loansCancel_, lock: true, idempotent: true },
    'loans.renew': { handler: loansRenew_, lock: true, idempotent: true },
    'returns.lookup': { handler: returnsLookup_ },
    'returns.process': { handler: returnsProcess_, lock: true, idempotent: true },
    'overdue.list': { handler: overdueList_ },
    'fines.list': { handler: finesList_ },
    'fines.settle': { handler: finesSettle_, lock: true, idempotent: true },

    // ---- Tahap 1C: layanan ----
    'visits.create': { handler: visitsCreate_, lock: true, idempotent: true },
    'visits.createClass': { handler: visitsCreateClass_, lock: true, idempotent: true },
    'visits.today': { handler: visitsToday_ },
    'visits.delete': { handler: visitsDelete_, lock: true, idempotent: true },
    'visits.recap': { handler: withClosingNotice_(visitsRecap_) },
    'guests.create': { handler: guestsCreate_, lock: true, idempotent: true },
    'guests.list': { handler: guestsList_ },
    'inLibraryUse.create': { handler: inLibraryUseCreate_, lock: true, idempotent: true },
    'inLibraryUse.list': { handler: inLibraryUseList_ },

    // ---- Tahap 1D: pelengkap P1 ----
    'textbooks.prepare': { handler: textbooksPrepare_ },
    'textbooks.distribute': { handler: textbooksDistribute_, lock: true, idempotent: true },
    'textbooks.list': { handler: textbooksList_ },
    'textbooks.get': { handler: textbooksGet_ },
    'textbooks.collect': { handler: textbooksCollect_, lock: true, idempotent: true },
    'classLoans.create': { handler: classLoansCreate_, lock: true, idempotent: true },
    'classLoans.list': { handler: classLoansList_ },
    'classLoans.get': { handler: classLoansGet_ },
    'classLoans.return': { handler: classLoansReturn_, lock: true, idempotent: true },
    'clearance.check': { handler: clearanceCheck_ },
    'clearance.checkBulk': { handler: clearanceCheckBulk_ },
    'clearance.issue': { handler: clearanceIssue_, lock: true, idempotent: true },
    'clearance.list': { handler: clearanceList_ },
    'members.import': { handler: membersImport_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'labels.data': { handler: labelsData_ },

    // ---- Tahap 2A: usulan, pengadaan, penerimaan ----
    'proposals.list': { handler: proposalsList_ },
    'proposals.create': { handler: proposalsCreate_, lock: true, idempotent: true },
    'proposals.update': { handler: proposalsUpdate_, lock: true, idempotent: true },
    'proposals.setStatus': { handler: proposalsSetStatus_, lock: true, idempotent: true },
    'procurements.list': { handler: procurementsList_ },
    'procurements.get': { handler: procurementsGet_ },
    'procurements.create': { handler: procurementsCreate_, lock: true, idempotent: true },
    'procurements.cancel': { handler: procurementsCancel_, lock: true, idempotent: true },
    'receipts.create': { handler: receiptsCreate_, lock: true, idempotent: true },
    'receipts.list': { handler: receiptsList_ },

    // ---- Tahap 2B: inventaris ----
    'opname.create': { handler: opnameCreate_, lock: true, idempotent: true },
    'opname.list': { handler: opnameList_ },
    'opname.get': { handler: opnameGet_ },
    'opname.scan': { handler: opnameScan_, lock: true },
    'opname.mark': { handler: opnameMark_, lock: true, idempotent: true },
    'opname.finish': { handler: opnameFinish_, lock: true, idempotent: true },
    'opname.adjust': { handler: opnameAdjust_, lock: true, idempotent: true },
    'conditions.history': { handler: conditionsHistory_ },
    'maintenance.list': { handler: maintenanceList_ },
    'maintenance.create': { handler: maintenanceCreate_, lock: true, idempotent: true },
    'maintenance.complete': { handler: maintenanceComplete_, lock: true, idempotent: true },
    'losses.list': { handler: lossesList_ },
    'losses.create': { handler: lossesCreate_, lock: true, idempotent: true },
    'losses.settle': { handler: lossesSettle_, lock: true, idempotent: true },
    'deletions.candidates': { handler: deletionsCandidates_ },
    'deletions.list': { handler: deletionsList_ },
    'deletions.propose': { handler: deletionsPropose_, lock: true, idempotent: true },
    'deletions.decide': { handler: deletionsDecide_, roles: [ROLES.ADMIN], lock: true, idempotent: true },

    // ---- Tahap 2C: berseri & laporan ----
    'serials.list': { handler: serialsList_ },
    'serials.create': { handler: serialsCreate_, lock: true, idempotent: true },
    'serials.update': { handler: serialsUpdate_, lock: true, idempotent: true },
    'serials.issues': { handler: serialsIssues_ },
    'serials.receive': { handler: serialsReceive_, lock: true, idempotent: true },
    'serials.missing': { handler: serialsMissing_, lock: true, idempotent: true },
    'reports.inventory': { handler: reportsInventory_ },
    'reports.service': { handler: withClosingNotice_(reportsService_) },

    // ---- Tahap 3: administrasi (modul CRUD dibuat oleh adminRoutes_) ----
    'docs.list': { handler: docsList_ },
    'docs.upload': { handler: docsUpload_, lock: true, idempotent: true },
    'docs.file': { handler: docsFile_ },
    'docs.delete': { handler: docsDelete_, lock: true, idempotent: true },
    'journal.suggest': { handler: journalSuggest_ },
    'journal.recap': { handler: journalRecap_ },
    'rankings.get': { handler: withClosingNotice_(rankingsGet_) },

    // ---- Tahap 4: laporan, standar, akreditasi, arsip, backup ----
    'reports.activities': { handler: reportsActivities_ },
    'reports.management': { handler: reportsManagement_ },
    'reports.periodic': { handler: withClosingNotice_(reportsPeriodic_) },
    'reports.iplm': { handler: withClosingNotice_(reportsIplm_) },
    'standards.check': { handler: standardsCheck_ },
    'standards.seed': { handler: standardsSeed_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'accreditation.summary': { handler: accreditationSummary_ },
    'accreditation.seed': { handler: accreditationSeed_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'archive.next': { handler: archiveNext_ },
    'archive.list': { handler: archiveList_ },
    'archive.get': { handler: archiveGet_ },
    'archive.create': { handler: archiveCreate_, lock: true, idempotent: true },
    'archive.delete': { handler: archiveDelete_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'backup.list': { handler: backupList_, roles: [ROLES.ADMIN] },
    'backup.create': { handler: backupCreate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'backup.verify': { handler: backupVerify_, roles: [ROLES.ADMIN], lock: true },
    'backup.restore': { handler: backupRestore_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'backup.delete': { handler: backupDelete_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'backup.schedule': { handler: backupSchedule_, roles: [ROLES.ADMIN], lock: true },
    'closing.list': { handler: closingList_, roles: [ROLES.ADMIN] },
    'closing.preview': { handler: closingPreview_, roles: [ROLES.ADMIN] },
    'closing.run': { handler: closingRun_, roles: [ROLES.ADMIN], lock: true, idempotent: true }
  };
  var admin = adminRoutes_();
  Object.keys(admin).forEach(function (k) { routes[k] = admin[k]; });
  return routes;
}

/** Pemeriksaan sebelum setiap aksi: lisensi harus aktif (kecuali system.info). */
function beforeRoute_(action, route) {
  if (action === 'system.info') return;
  licenseGuard_();
}

/** Info publik untuk layar "Hubungkan Sekolah". Tidak memuat data pribadi. */
/** Data untuk halaman Pembaruan Aplikasi (khusus admin): versi server + tautan editor Apps Script sekolah. */
function systemUpdateInfo_() {
  var scriptId = '';
  var ssUrl = '';
  try { scriptId = ScriptApp.getScriptId(); } catch (e) { scriptId = ''; }
  try { ssUrl = SpreadsheetApp.getActiveSpreadsheet().getUrl(); } catch (e) { ssUrl = ''; }
  return {
    version: APP.VERSION, apiVersion: APP.API_VERSION, schemaVersion: APP.SCHEMA_VERSION,
    editorUrl: scriptId ? 'https://script.google.com/d/' + scriptId + '/edit' : '',
    spreadsheetUrl: ssUrl
  };
}

function systemInfo_() {
  var info = {
    app: APP.NAME,
    kind: 'sekolah',
    version: APP.VERSION,
    apiVersion: APP.API_VERSION,
    setupComplete: isSetupComplete_(),
    namaSekolah: '',
    namaPerpustakaan: '',
    jenjang: '',
    license: licensePublicInfo_()
  };
  if (info.setupComplete) {
    var s = readSettings_();
    info.namaSekolah = s.namaSekolah;
    info.namaPerpustakaan = s.namaPerpustakaan;
    info.jenjang = s.jenjang;
  }
  return info;
}

// ============================================================
// apps-script/Schema.gs
// ============================================================

/**
 * Skema database SEKOLAH (Google Sheets). Lihat SchemaCommon.gs untuk aturan format kolom.
 */
var SCHOOL_SCHEMA_CACHE_ = null;

function getSchema_() {
  if (SCHOOL_SCHEMA_CACHE_) return SCHOOL_SCHEMA_CACHE_;
  var c = commonSchema_();
  SCHOOL_SCHEMA_CACHE_ = {
    SETTINGS: ['key', 'value', 'updatedAt:datetime', 'updatedBy'],

    USERS: c.USERS,
    SESSIONS: c.SESSIONS,

    TAHUN_PELAJARAN: withAudit_([
      'tahunId', 'nama', 'tanggalMulai:date', 'tanggalSelesai:date', 'semesterAktif', 'isAktif:bool'
    ]),

    KELAS: withAudit_([
      'kelasId', 'tahunId', 'tingkat', 'namaRombel', 'waliKelas', 'status'
    ]),

    KATEGORI: withAudit_([
      'kategoriId', 'kode', 'nama', 'nomorKlasifikasi', 'deskripsi', 'status'
    ]),

    BUKU: withAudit_([
      'bukuId', 'nomorKlasifikasi', 'isbn', 'judul', 'pengarang', 'editorPenerjemah',
      'penerbit', 'kotaTerbit', 'tahunTerbit:number', 'edisi', 'bahasa', 'kategoriId',
      'jenjangPembaca', 'deskripsi', 'sampulFileId', 'status',
      'jenisKoleksiId', 'nomorPanggil'                       // 1.1
    ]),

    EKSEMPLAR: withAudit_([
      'eksemplarId', 'bukuId', 'nomorInduk', 'kodeBarcode', 'tanggalPerolehan:date',
      'sumberPerolehan', 'hargaPerolehan:number', 'pengadaanId', 'lokasiRak', 'kondisi',
      'status', 'catatan'
    ]),

    ANGGOTA: withAudit_([
      'anggotaId', 'nomorInduk', 'nama', 'jenisAnggota', 'kelasId', 'kelasSnapshot',
      'angkatan', 'kontak', 'tanggalBergabung:date', 'status',
      'nisn', 'sumberData', 'tanggalKeluar:date', 'alasanKeluar'  // 1.1 (Dapodik, bebas pustaka)
    ]),

    PEMINJAMAN: withAudit_([
      'pinjamId', 'nomorTransaksi', 'anggotaId', 'anggotaNamaSnapshot', 'kelasSnapshot',
      'jenisAnggotaSnapshot', 'tahunId', 'tanggalPinjam:date', 'jatuhTempo:date',
      'jumlahBuku:number', 'status', 'catatan', 'alasanBatal', 'requestId',
      'jenisPinjam', 'distribusiId'                          // 1.1: reguler | paket
    ]),

    DETAIL_PINJAM: withAudit_([
      'detailId', 'pinjamId', 'eksemplarId', 'bukuId', 'judulSnapshot', 'nomorIndukSnapshot',
      'status', 'tanggalKembali:date', 'kondisiKembali', 'hariTerlambat:number',
      'denda:number', 'pengembalianId',
      'jatuhTempo:date', 'jumlahPerpanjangan:number', 'dendaStatus'  // 1.1
    ]),

    PENGEMBALIAN: withAudit_([
      'pengembalianId', 'pinjamId', 'tanggalKembali:date', 'jumlahBuku:number',
      'totalHariTerlambat:number', 'totalDenda:number', 'catatan', 'requestId'
    ]),

    KUNJUNGAN: withAudit_([
      'kunjunganId', 'anggotaId', 'namaSnapshot', 'kelasSnapshot', 'jenisAnggotaSnapshot',
      'tahunId', 'tanggal:date', 'waktuKunjungan:datetime', 'tujuan', 'catatan'
    ]),

    PENGADAAN: withAudit_([
      'pengadaanId', 'nomorPengadaan', 'tanggal:date', 'sumberDana', 'penyedia',
      'referensiDokumen', 'totalJudul:number', 'totalEksemplar:number', 'totalHarga:number',
      'status', 'catatan'
    ]),

    DETAIL_PENGADAAN: withAudit_([
      'detailId', 'pengadaanId', 'bukuId', 'judulSnapshot', 'jumlahDipesan:number',
      'hargaSatuan:number', 'subtotal:number', 'catatan'
    ]),

    PENERIMAAN: withAudit_([
      'penerimaanId', 'pengadaanId', 'detailPengadaanId', 'bukuId', 'nomorReferensi',
      'tanggalTerima:date', 'pihakPenyerah', 'pihakPenerima', 'jumlahDipesan:number',
      'jumlahDiterima:number', 'kondisi', 'lampiranFileId', 'catatan'
    ]),

    STOCK_OPNAME: withAudit_([
      'opnameId', 'nama', 'tanggalMulai:date', 'tanggalSelesai:date', 'status', 'pemeriksa',
      'totalEksemplar:number', 'totalSesuai:number', 'totalSelisih:number', 'catatan'
    ]),

    DETAIL_STOCK_OPNAME: withAudit_([
      'detailId', 'opnameId', 'eksemplarId', 'nomorIndukSnapshot', 'judulSnapshot',
      'statusSistem', 'hasil', 'kondisiFisik', 'diperiksaOleh', 'diperiksaAt:datetime',
      'catatan', 'penyesuaianDilakukan:bool', 'alasanPenyesuaian'
    ]),

    KONDISI_BUKU: [
      'riwayatId', 'eksemplarId', 'kondisiLama', 'kondisiBaru', 'statusLama', 'statusBaru',
      'tanggal:date', 'alasan', 'sumber', 'referensiId', 'lampiranFileId',
      'createdAt:datetime', 'createdBy'
    ],

    KEHILANGAN: withAudit_([                                 // 3: buku hilang/rusak oleh peminjam
      'kehilanganId', 'tanggal:date', 'jenis', 'eksemplarId', 'nomorIndukSnapshot', 'judulSnapshot',
      'anggotaId', 'namaSnapshot', 'pinjamId', 'detailPinjamId', 'penyelesaian', 'nominal:number',
      'status', 'tanggalSelesai:date', 'eksemplarPenggantiId', 'catatan'
    ]),

    PENGHAPUSAN: withAudit_([
      'penghapusanId', 'eksemplarId', 'tanggalUsulan:date', 'alasan', 'status',
      'nomorDokumenPersetujuan', 'tanggalKeputusan:date', 'catatan'
    ]),

    PROGRAM_KERJA: withAudit_([
      'programId', 'nama', 'tujuan', 'sasaran', 'jenisPeriode', 'periodeMulai:date',
      'periodeSelesai:date', 'penanggungJawab', 'indikator', 'target', 'rencanaWaktu',
      'anggaran:number', 'status'
    ]),

    KEGIATAN: withAudit_([
      'kegiatanId', 'programId', 'nama', 'jenis', 'tanggal:date', 'lokasi', 'sasaran',
      'jumlahPeserta:number', 'deskripsi', 'hasil', 'kendala', 'tindakLanjut', 'status'
    ]),

    DOKUMENTASI: [
      'dokumentasiId', 'refTipe', 'refId', 'namaFile', 'driveFileId', 'mimeType',
      'ukuran:number', 'keterangan', 'createdAt:datetime', 'createdBy'
    ],

    EVALUASI: withAudit_([
      'evaluasiId', 'periode', 'programId', 'indikator', 'target', 'realisasi', 'capaian',
      'kendala', 'rekomendasi', 'tindakLanjut', 'penanggungJawab', 'tenggat:date', 'status'
    ]),

    SARPRAS: withAudit_([
      'sarprasId', 'nama', 'kategori', 'jumlah:number', 'kondisi', 'lokasi',
      'tahunPerolehan:number', 'catatan', 'fotoFileId', 'status'
    ]),

    // Data tenaga perpustakaan (bisa berbeda dari akun login di USERS).
    TENAGA: withAudit_([
      'tenagaId', 'nama', 'jabatan', 'statusPenugasan', 'kualifikasi', 'userId', 'status'
    ]),

    PELATIHAN: withAudit_([
      'pelatihanId', 'tenagaId', 'namaPelatihan', 'tanggal:date', 'penyelenggara',
      'sertifikatFileId', 'catatan'
    ]),

    KERJA_SAMA: withAudit_([
      'kerjaSamaId', 'mitra', 'bentuk', 'tujuan', 'periodeMulai:date', 'periodeSelesai:date',
      'dokumenFileId', 'hasil', 'status'
    ]),

    ARSIP_LAPORAN: [
      'arsipId', 'jenisLaporan', 'judul', 'periodeMulai:date', 'periodeSelesai:date',
      'parameter:json', 'snapshotFileId', 'createdAt:datetime', 'createdBy'
    ],

    BACKUP_LOG: [
      'backupId', 'waktu:datetime', 'fileId', 'status', 'keterangan', 'createdBy'
    ],

    // ---------- Revisi 1.1: fitur pelengkap (PRD 5.21–5.39) ----------

    HARI_LIBUR: withAudit_([
      'liburId', 'tanggal:date', 'keterangan', 'jenis'              // nasional | sekolah | semester
    ]),

    DISTRIBUSI_PAKET: withAudit_([
      'distribusiId', 'nomor', 'tahunId', 'semester', 'kelasId', 'kelasSnapshot',
      'tanggalDistribusi:date', 'jatuhTempo:date', 'judulBuku:json', 'jumlahSiswa:number',
      'jumlahEksemplar:number', 'penanggungJawab', 'status', 'catatan'
    ]),

    PINJAM_KELAS: withAudit_([
      'pinjamKelasId', 'nomor', 'kelasId', 'kelasSnapshot', 'penanggungJawab', 'tujuan',
      'tanggalPinjam:date', 'jatuhTempo:date', 'jumlahEksemplar:number', 'status', 'catatan'
    ]),

    DETAIL_PINJAM_KELAS: withAudit_([
      'detailId', 'pinjamKelasId', 'eksemplarId', 'judulSnapshot', 'nomorIndukSnapshot',
      'status', 'tanggalKembali:date', 'kondisiKembali'
    ]),

    PERPANJANGAN: [
      'perpanjanganId', 'detailId', 'pinjamId', 'jatuhTempoLama:date', 'jatuhTempoBaru:date',
      'alasan', 'createdAt:datetime', 'createdBy'
    ],

    BEBAS_PUSTAKA: withAudit_([
      'bebasPustakaId', 'nomorSurat', 'anggotaId', 'namaSnapshot', 'kelasSnapshot',
      'keperluan', 'tanggal:date', 'hasilPemeriksaan:json', 'status', 'arsipFileId'
    ]),

    BUKU_TAMU: withAudit_([
      'tamuId', 'tanggal:date', 'waktu:datetime', 'nama', 'instansi', 'keperluan', 'catatan'
    ]),

    BACA_DI_TEMPAT: [
      'bacaId', 'tanggal:date', 'waktu:datetime', 'eksemplarId', 'bukuId', 'judulSnapshot',
      'anggotaId', 'createdAt:datetime', 'createdBy'
    ],

    JENIS_KOLEKSI: withAudit_([
      'jenisKoleksiId', 'kode', 'nama', 'kelompok', 'urutan:number', 'status'
    ]),

    BERSERI: withAudit_([
      'berseriId', 'judul', 'penerbit', 'issn', 'frekuensi', 'sumber', 'bolehDipinjam:bool', 'status',
      'kategoriId', 'bukuId', 'catatan'                     // 3: eksemplar edisi
    ]),

    EDISI_BERSERI: withAudit_([
      'edisiId', 'berseriId', 'volume', 'nomor', 'tanggalTerbit:date', 'tanggalTerima:date',
      'eksemplarId', 'status', 'catatan'
    ]),

    PERAWATAN: withAudit_([
      'perawatanId', 'tanggal:date', 'jenisTindakan', 'sasaran', 'eksemplarId', 'lokasi',
      'uraian', 'biaya:number', 'fotoSebelumId', 'fotoSesudahId', 'jadwalBerikut:date', 'status'
    ]),

    USULAN_BUKU: withAudit_([
      'usulanId', 'tanggal:date', 'judul', 'pengarang', 'isbn', 'pengusul', 'jenisPengusul',
      'mataPelajaran', 'alasan', 'prioritas', 'status', 'alasanTolak', 'pengadaanId'
    ]),

    DOKUMEN_LEMBAGA: withAudit_([
      'dokumenId', 'jenis', 'judul', 'nomor', 'tanggal:date', 'berlakuSampai:date',
      'fileId', 'keterangan', 'status'
    ]),

    INDIKATOR_AKREDITASI: withAudit_([
      'indikatorId', 'instrumen', 'komponen', 'kode', 'uraian', 'buktiDisarankan', 'urutan:number', 'status'
    ]),

    BUKTI_AKREDITASI: withAudit_([
      'buktiId', 'indikatorId', 'jenisBukti', 'referensi', 'fileId', 'keterangan', 'status'
    ]),

    STANDAR: withAudit_([
      'standarId', 'kode', 'uraian', 'rumus', 'ambang:number', 'satuan', 'sumberAturan', 'nilaiManual', 'aktif:bool'
    ]),

    JURNAL_HARIAN: withAudit_([
      'jurnalId', 'tanggal:date', 'userId', 'namaSnapshot', 'kategori', 'uraian',
      'volume:number', 'satuan', 'otomatis:bool'
    ]),

    TUTUP_BUKU: [                                            // 6: tutup buku tahunan
      'tutupId', 'tahunId', 'namaTahun', 'sampaiTanggal:date', 'fileId', 'backupId',
      'ringkasan:json', 'totalBaris:number', 'createdAt:datetime', 'createdBy'
    ],

    LOG_AKTIVITAS: c.LOG_AKTIVITAS
  };
  return SCHOOL_SCHEMA_CACHE_;
}

/** Jenis koleksi bawaan (PRD 5.29). Dibuat saat setup bila sheet masih kosong; dapat diubah sekolah. */
var DEFAULT_JENIS_KOLEKSI = [
  ['TEKS', 'Buku teks pelajaran', 'Buku teks'],
  ['NONTEKS', 'Buku pengayaan / nonteks', 'Buku nonteks'],
  ['REF', 'Referensi', 'Buku nonteks'],
  ['FIKSI', 'Fiksi', 'Buku nonteks'],
  ['BERSERI', 'Terbitan berseri', 'Nonbuku'],
  ['AV', 'Audio-visual', 'Nonbuku'],
  ['DIGITAL', 'Koleksi digital', 'Nonbuku'],
  ['MULOK', 'Muatan lokal', 'Buku nonteks']
];

/** Nilai awal SETTINGS. Kunci di luar SETTING_RULES ditolak oleh settings.update. */
var DEFAULT_SETTINGS = {
  // Profil sekolah
  namaSekolah: '',
  npsn: '',
  jenjang: '',            // SD | SMP | SMA | SMK (dan sederajat)
  alamat: '',
  kabupatenKota: '',
  provinsi: '',
  kepalaSekolah: '',
  nipKepalaSekolah: '',
  // Profil perpustakaan
  namaPerpustakaan: '',
  kepalaPerpustakaan: '',
  nipKepalaPerpustakaan: '',
  // Aturan peminjaman
  lamaPinjamHari: '7',
  maksPinjamPerAnggota: '3',
  dendaAktif: 'false',
  dendaPerHari: '0',
  jedaKunjunganMenit: '30',
  maksPinjamGuru: '5',
  batasDendaPerBuku: '0',        // 0 = tanpa batas
  maksPerpanjangan: '1',
  lamaPerpanjanganHari: '7',
  perpanjangSaatTerlambat: 'false',
  hariTutup: '0',                // 0 = Minggu; mis. "0,6" untuk Sabtu–Minggu
  // Tahap 3: administrasi
  jenisKegiatan: 'Membaca bersama,Kunjungan kelas,Pojok baca kelas,Lomba literasi,Bedah buku,Pameran buku,Mendongeng,Lainnya',
  // Tahap 4: pengaturan cetak (PRD 6.6)
  cetakKertas: 'A4',
  cetakBarisKop: '',
  cetakKotaTtd: '',
  cetakTtdKiri: 'kepala_sekolah',
  cetakTtdKanan: 'kepala_perpustakaan',
  cetakNomorDokumen: 'false',
  cetakFormatNomor: '{no}/PERPUS/{romawi}/{tahun}',
  cetakCatatanKaki: 'Dokumen ini merupakan rekap dari aplikasi Pustaka Sekolah dan bukan pengganti dokumen sumber resmi (faktur, kuitansi, berita acara, atau dokumen pengadaan).',
  peringkatTampil: 'penuh',      // penuh | inisial | sembunyi (PRD 5.39)
  backupTerakhir: '',
  // Lain-lain
  tahunPelajaranAktif: '',
  schemaVersion: '',      // diisi saat setup
  setupAt: ''
};

// ============================================================
// apps-script/SchemaCommon.gs
// ============================================================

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

// ============================================================
// apps-script/Serials.gs
// ============================================================

/** Terbitan berseri (PRD 5.30): judul majalah/koran/buletin/jurnal dan kedatangan per edisi. */

var FREKUENSI = { harian: 1, mingguan: 7, dwimingguan: 14, bulanan: 30, dwibulanan: 61, triwulanan: 91, semesteran: 182, tahunan: 365, tidak_tentu: 0 };

var BERSERI_SPEC = {
  judul: { label: 'Judul', req: true, max: 200 },
  penerbit: { label: 'Penerbit', max: 150 },
  issn: { label: 'ISSN', max: 20, pattern: /^\d{4}-?\d{3}[\dXx]$/, patternMessage: 'ISSN berformat 1234-567X.' },
  frekuensi: { label: 'Frekuensi', req: true, oneOf: Object.keys(FREKUENSI) },
  sumber: { label: 'Sumber', max: 100 },
  bolehDipinjam: { label: 'Boleh dipinjam', type: 'bool' },
  kategoriId: { label: 'Kategori', max: 40 },
  status: { label: 'Status', oneOf: ['aktif', 'berhenti'] },
  catatan: { label: 'Catatan', max: 300 }
};

/** Perkiraan edisi berikutnya + tanda terlambat (toleransi ½ periode, minimal 3 hari). */
function serialSchedule_(s, last, today) {
  var hari = FREKUENSI[s.frekuensi] || 0;
  if (!hari || !last || s.status !== 'aktif') return { perkiraanBerikut: '', terlambat: false };
  var base = last.tanggalTerbit || last.tanggalTerima;
  var next = addDays_(base, hari);
  return { perkiraanBerikut: next, terlambat: today > addDays_(next, Math.max(3, Math.round(hari / 2))) };
}

function serialsList_(payload) {
  var today = todayLocal_();
  var lastBy = {}, countBy = {};
  Table_('EDISI_BERSERI').all().forEach(function (e) {
    if (e.status !== 'diterima') return;
    countBy[e.berseriId] = (countBy[e.berseriId] || 0) + 1;
    var k = e.tanggalTerbit || e.tanggalTerima;
    var cur = lastBy[e.berseriId];
    if (!cur || k > (cur.tanggalTerbit || cur.tanggalTerima)) lastBy[e.berseriId] = e;
  });
  var p = Object.assign({}, payload);
  p.filters = Object.assign({ status: 'aktif' }, payload && payload.filters);
  if (p.filters.status === 'semua') delete p.filters.status;
  return listQuery_(Table_('BERSERI').all(), p, {
    search: ['judul', 'penerbit', 'issn'], filters: ['status', 'frekuensi'],
    sort: byText_('judul'),
    map: function (r) {
      var o = stripRow_(r);
      var last = lastBy[r.berseriId];
      o.jumlahEdisi = countBy[r.berseriId] || 0;
      o.edisiTerakhir = last ? { volume: last.volume, nomor: last.nomor, tanggalTerbit: last.tanggalTerbit, tanggalTerima: last.tanggalTerima } : null;
      var sch = serialSchedule_(r, last, today);
      o.perkiraanBerikut = sch.perkiraanBerikut; o.terlambat = sch.terlambat;
      return o;
    }
  });
}

function serialsCreate_(payload, ctx) {
  var data = cleanFields_(payload, BERSERI_SPEC);
  if (data.kategoriId) getById_(Table_('KATEGORI'), 'kategoriId', data.kategoriId, 'Kategori');
  data.berseriId = newId_('BRS');
  data.status = data.status || 'aktif';
  data.bukuId = '';
  var row = Table_('BERSERI').insert(Object.assign(data, auditNew_(ctx)));
  logActivity_(ctx, 'serials.create', 'BERSERI', row.berseriId, 'Terbitan berseri "' + data.judul + '"');
  return { item: stripRow_(row) };
}

function serialsUpdate_(payload, ctx) {
  var t = Table_('BERSERI');
  var row = getById_(t, 'berseriId', payload.berseriId, 'Terbitan berseri');
  var patch = cleanFields_(payload, BERSERI_SPEC, true);
  if (patch.kategoriId) getById_(Table_('KATEGORI'), 'kategoriId', patch.kategoriId, 'Kategori');
  return { item: applyUpdate_(t, row, patch, ctx) };
}

function serialsIssues_(payload) {
  var s = getById_(Table_('BERSERI'), 'berseriId', payload.berseriId, 'Terbitan berseri');
  var copies = indexBy_(Table_('EKSEMPLAR').all(), 'eksemplarId');
  var items = Table_('EDISI_BERSERI').all().filter(function (e) { return e.berseriId === s.berseriId; })
    .sort(function (a, b) { return String(b.tanggalTerbit || b.tanggalTerima).localeCompare(String(a.tanggalTerbit || a.tanggalTerima)); })
    .map(function (e) { var o = stripRow_(e); var c = copies[e.eksemplarId]; o.nomorInduk = c ? c.nomorInduk : ''; o.statusEksemplar = c ? c.status : ''; return o; });
  var last = items.filter(function (e) { return e.status === 'diterima'; })[0];
  var o = stripRow_(s);
  var sch = serialSchedule_(s, last, todayLocal_());
  o.perkiraanBerikut = sch.perkiraanBerikut; o.terlambat = sch.terlambat;
  return { item: o, items: items };
}

/** Buku katalog penampung eksemplar edisi (dibuat sekali per judul berseri). */
function serialBook_(s, ctx) {
  if (s.bukuId) { var b = Table_('BUKU').findOne('bukuId', s.bukuId); if (b) return b; }
  var kategoriId = s.kategoriId;
  if (!kategoriId) throw AppError_(ERR.VALIDATION, 'Pilih kategori pada data "' + s.judul + '" agar edisi bisa dijadikan eksemplar.', { field: 'kategoriId' });
  var jenis = Table_('JENIS_KOLEKSI').findOne('kode', 'BERSERI');
  if (!jenis) throw AppError_(ERR.NOT_SETUP, 'Jenis koleksi "Terbitan berseri" (kode BERSERI) tidak ditemukan.');
  var row = Table_('BUKU').insert(Object.assign({
    bukuId: newId_('BK'), nomorKlasifikasi: '', isbn: '', judul: s.judul, pengarang: s.penerbit || s.judul, editorPenerjemah: '',
    penerbit: s.penerbit || '-', kotaTerbit: '', tahunTerbit: +todayLocal_().slice(0, 4), edisi: '', bahasa: '', kategoriId: kategoriId,
    jenjangPembaca: '', deskripsi: 'Terbitan berseri' + (s.issn ? ' · ISSN ' + s.issn : ''), sampulFileId: '', status: 'aktif',
    jenisKoleksiId: jenis.jenisKoleksiId, nomorPanggil: ''
  }, auditNew_(ctx)));
  Table_('BERSERI').update(s._row, { bukuId: row.bukuId, updatedAt: nowIso_(), updatedBy: ctx.user.userId });
  return row;
}

/** Catat kedatangan satu edisi; opsional langsung jadi eksemplar (boleh dipinjam / baca di tempat). */
function serialsReceive_(payload, ctx) {
  var t = Table_('BERSERI');
  var s = getById_(t, 'berseriId', payload.berseriId, 'Terbitan berseri');
  var volume = optionalString_(payload, 'volume', { label: 'Volume', max: 20 });
  var nomor = requireString_(payload, 'nomor', { label: 'Nomor / edisi', max: 40 });
  var terbit = optionalString_(payload, 'tanggalTerbit', { label: 'Tanggal terbit', max: 10 });
  var terima = optionalString_(payload, 'tanggalTerima', { label: 'Tanggal terima', max: 10 }) || todayLocal_();
  if ((terbit && !DATE_RE.test(terbit)) || !DATE_RE.test(terima)) throw AppError_(ERR.VALIDATION, 'Tanggal tidak valid.');
  var et = Table_('EDISI_BERSERI');
  var dup = et.all().filter(function (e) { return e.berseriId === s.berseriId && String(e.volume) === volume && String(e.nomor) === nomor && e.status === 'diterima'; })[0];
  if (dup) throw AppError_(ERR.CONFLICT, 'Edisi ' + (volume ? 'Vol. ' + volume + ' ' : '') + 'No. ' + nomor + ' sudah tercatat diterima.');
  var copy = null;
  if (payload.jadikanEksemplar) {
    var b = serialBook_(s, ctx);
    copy = createCopies_(b, { jumlah: 1, tanggalPerolehan: terima, sumberPerolehan: s.sumber || 'Langganan', hargaPerolehan: '', lokasiRak: optionalString_(payload, 'lokasiRak', { max: 30 }) || 'Rak majalah', kondisi: 'baik' }, ctx)[0];
    var ct = Table_('EKSEMPLAR');
    var c = ct.findOne('eksemplarId', copy.eksemplarId);
    ct.update(c._row, { catatan: (volume ? 'Vol. ' + volume + ' ' : '') + 'No. ' + nomor + (s.bolehDipinjam ? '' : ' · baca di tempat') });
  }
  var row = et.insert(Object.assign({
    edisiId: newId_('ED'), berseriId: s.berseriId, volume: volume, nomor: nomor, tanggalTerbit: terbit, tanggalTerima: terima,
    eksemplarId: copy ? copy.eksemplarId : '', status: 'diterima', catatan: optionalString_(payload, 'catatan', { max: 300 })
  }, auditNew_(ctx)));
  return { item: stripRow_(row), eksemplar: copy };
}

/** Tandai edisi yang tidak datang (untuk klaim ke penerbit/pemasok). */
function serialsMissing_(payload, ctx) {
  var s = getById_(Table_('BERSERI'), 'berseriId', payload.berseriId, 'Terbitan berseri');
  var row = Table_('EDISI_BERSERI').insert(Object.assign({
    edisiId: newId_('ED'), berseriId: s.berseriId, volume: optionalString_(payload, 'volume', { max: 20 }),
    nomor: requireString_(payload, 'nomor', { label: 'Nomor / edisi', max: 40 }), tanggalTerbit: optionalString_(payload, 'tanggalTerbit', { max: 10 }),
    tanggalTerima: '', eksemplarId: '', status: 'tidak_datang', catatan: optionalString_(payload, 'catatan', { max: 300 })
  }, auditNew_(ctx)));
  return { item: stripRow_(row) };
}

// ============================================================
// apps-script/Services.gs
// ============================================================

/** Layanan: kunjungan, buku tamu, baca di tempat (PRD 5.11, 5.27). */

var TUJUAN_KUNJUNGAN = ['membaca', 'meminjam', 'belajar', 'kegiatan', 'lainnya'];

function nowLocalParts_() {
  var now = new Date();
  return { tanggal: todayLocal_(), iso: now.toISOString() };
}

/** Cari anggota dari kode kartu / nomor induk / NISN / id. */
function findMemberByCode_(code) {
  var c = String(code || '').trim();
  if (!c) return null;
  var t = Table_('ANGGOTA');
  return t.findOne('nomorInduk', c) || t.findOne('nisn', c) || t.findOne('anggotaId', c);
}

// ---------------------------------------------------------------- Kunjungan anggota

function visitsCreate_(payload, ctx) {
  var a = payload.anggotaId ? getById_(Table_('ANGGOTA'), 'anggotaId', payload.anggotaId, 'Anggota') : findMemberByCode_(payload.code);
  if (!a) throw AppError_(ERR.NOT_FOUND, 'Anggota "' + String(payload.code || '').slice(0, 40) + '" tidak ditemukan.');
  if (a.status !== 'aktif') throw AppError_(ERR.CONFLICT, a.nama + ' berstatus ' + a.status + '.');
  var tujuan = requireString_(payload, 'tujuan', { label: 'Tujuan', oneOf: TUJUAN_KUNJUNGAN });
  var t = Table_('KUNJUNGAN');
  var now = nowLocalParts_();
  var jeda = +readSettings_().jedaKunjunganMenit || 0;
  if (jeda > 0) {
    var batas = new Date(Date.now() - jeda * 60000).toISOString();
    var last = t.recent('waktuKunjungan', batas).filter(function (k) { return k.anggotaId === a.anggotaId; })[0];
    if (last && !payload.paksa) {
      var menit = Math.max(1, Math.round((Date.now() - new Date(last.waktuKunjungan).getTime()) / 60000));
      throw AppError_(ERR.CONFLICT, a.nama + (a.kelasSnapshot ? ' (' + a.kelasSnapshot + ')' : '') + ' sudah tercatat ' + menit +
        ' menit lalu. Kunjungan tidak dicatat dua kali.', { duplicate: true, nama: a.nama });
    }
  }
  var row = t.insert(Object.assign({
    kunjunganId: newId_('KJ'), anggotaId: a.anggotaId, namaSnapshot: a.nama, kelasSnapshot: a.kelasSnapshot || '',
    jenisAnggotaSnapshot: a.jenisAnggota, tahunId: activeTahunId_(), tanggal: now.tanggal, waktuKunjungan: now.iso,
    tujuan: tujuan, catatan: optionalString_(payload, 'catatan', { label: 'Catatan', max: 200 })
  }, auditNew_(ctx)));
  return { item: stripRow_(row) };
}

/** Kunjungan rombongan satu kelas (mis. jam literasi): satu catatan per siswa aktif. */
function visitsCreateClass_(payload, ctx) {
  var kelas = getById_(Table_('KELAS'), 'kelasId', payload.kelasId, 'Kelas');
  var tujuan = requireString_(payload, 'tujuan', { label: 'Tujuan', oneOf: TUJUAN_KUNJUNGAN });
  var siswa = Table_('ANGGOTA').all().filter(function (a) { return a.kelasId === kelas.kelasId && a.status === 'aktif'; });
  if (!siswa.length) throw AppError_(ERR.CONFLICT, 'Belum ada siswa aktif di kelas ' + kelas.namaRombel + '.');
  var now = nowLocalParts_();
  var audit = auditNew_(ctx);
  var catatan = optionalString_(payload, 'catatan', { label: 'Catatan', max: 200 }) || ('Kunjungan kelas ' + kelas.namaRombel);
  var rows = siswa.map(function (a) {
    return Object.assign({
      kunjunganId: newId_('KJ'), anggotaId: a.anggotaId, namaSnapshot: a.nama, kelasSnapshot: a.kelasSnapshot || kelas.namaRombel,
      jenisAnggotaSnapshot: a.jenisAnggota, tahunId: activeTahunId_(), tanggal: now.tanggal, waktuKunjungan: now.iso,
      tujuan: tujuan, catatan: catatan
    }, audit);
  });
  Table_('KUNJUNGAN').insertMany(rows);
  logActivity_(ctx, 'visits.createClass', 'KUNJUNGAN', kelas.kelasId, 'Kunjungan kelas ' + kelas.namaRombel + ' (' + rows.length + ' siswa)');
  return { jumlah: rows.length, kelas: kelas.namaRombel };
}

function visitsToday_(payload) {
  var tgl = (payload && payload.tanggal) || todayLocal_();
  var rows = Table_('KUNJUNGAN').recent('tanggal', tgl).filter(function (k) { return k.tanggal === tgl; })
    .sort(function (a, b) { return String(b.waktuKunjungan).localeCompare(String(a.waktuKunjungan)); });
  var perTujuan = {};
  TUJUAN_KUNJUNGAN.forEach(function (t) { perTujuan[t] = 0; });
  rows.forEach(function (k) { perTujuan[k.tujuan] = (perTujuan[k.tujuan] || 0) + 1; });
  var tamu = Table_('BUKU_TAMU').all().filter(function (g) { return g.tanggal === tgl; }).length;
  var baca = Table_('BACA_DI_TEMPAT').all().filter(function (b) { return b.tanggal === tgl; }).length;
  return { tanggal: tgl, total: rows.length, perTujuan: perTujuan, tamu: tamu, bacaDiTempat: baca, items: rows.slice(0, 100).map(stripRow_) };
}

function visitsDelete_(payload, ctx) {
  var t = Table_('KUNJUNGAN');
  var row = getById_(t, 'kunjunganId', payload.kunjunganId, 'Kunjungan');
  if (row.tanggal !== todayLocal_()) throw AppError_(ERR.CONFLICT, 'Hanya kunjungan hari ini yang dapat dihapus (salah catat).');
  t.deleteRow(row._row);
  logActivity_(ctx, 'visits.delete', 'KUNJUNGAN', row.kunjunganId, 'Menghapus kunjungan salah catat: ' + row.namaSnapshot);
  return { deleted: true };
}

/**
 * Rekap kunjungan.
 * periode: 'bulanan' (per hari dalam satu bulan), 'tahunan' (per bulan dalam satu tahun),
 *          'rentang' (dari–sampai, per hari).
 */
function visitsRecap_(payload) {
  var p = payload || {};
  var today = todayLocal_();
  var dari, sampai, unit;
  if (p.periode === 'tahunan') {
    var y = String(p.tahun || today.slice(0, 4));
    dari = y + '-01-01'; sampai = y + '-12-31'; unit = 'bulan';
  } else if (p.periode === 'rentang') {
    dari = p.dari || today; sampai = p.sampai || today; unit = 'hari';
    if (!DATE_RE.test(dari) || !DATE_RE.test(sampai) || sampai < dari) throw AppError_(ERR.VALIDATION, 'Rentang tanggal tidak valid.');
  } else {
    var ym = String(p.bulan || today.slice(0, 7));
    if (!/^\d{4}-\d{2}$/.test(ym)) throw AppError_(ERR.VALIDATION, 'Bulan tidak valid.');
    dari = ym + '-01'; sampai = fmtDate_(new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0))); unit = 'hari';
  }
  var inRange = function (d) { return d >= dari && d <= sampai; };
  var visits = Table_('KUNJUNGAN').all().filter(function (k) { return inRange(k.tanggal); });
  var guests = Table_('BUKU_TAMU').all().filter(function (g) { return inRange(g.tanggal); });
  var reads = Table_('BACA_DI_TEMPAT').all().filter(function (b) { return inRange(b.tanggal); });

  var keyOf = function (d) { return unit === 'bulan' ? d.slice(0, 7) : d; };
  var series = {};
  if (unit === 'bulan') { for (var m = 1; m <= 12; m++) series[dari.slice(0, 4) + '-' + (m < 10 ? '0' : '') + m] = 0; }
  else { for (var d = dari, i = 0; d <= sampai && i < 400; d = addDays_(d, 1), i++) series[d] = 0; }
  visits.forEach(function (k) { var key = keyOf(k.tanggal); if (series[key] !== undefined) series[key]++; });

  var group = function (rows, field, fallback) {
    var out = {};
    rows.forEach(function (r) { var k = r[field] || fallback; out[k] = (out[k] || 0) + 1; });
    return Object.keys(out).map(function (k) { return { label: k, jumlah: out[k] }; }).sort(function (a, b) { return b.jumlah - a.jumlah; });
  };
  var cal = serviceCalendar_();
  var hariLayanan = 0;
  for (var x = dari, j = 0; x <= sampai && x <= today && j < 400; x = addDays_(x, 1), j++) if (cal.isOpen(x)) hariLayanan++;
  return {
    dari: dari, sampai: sampai, unit: unit,
    total: visits.length, tamu: guests.length, bacaDiTempat: reads.length,
    pengunjungUnik: Object.keys(indexBy_(visits, 'anggotaId')).length,
    hariLayanan: hariLayanan,
    rataPerHari: hariLayanan ? Math.round((visits.length + guests.length) / hariLayanan * 10) / 10 : 0,
    series: Object.keys(series).map(function (k) { return { label: k, jumlah: series[k] }; }),
    perKelas: group(visits, 'kelasSnapshot', 'Lainnya'),
    perTujuan: group(visits, 'tujuan', 'lainnya'),
    perJenis: group(visits, 'jenisAnggotaSnapshot', 'lainnya')
  };
}

// ---------------------------------------------------------------- Buku tamu

var TAMU_SPEC = {
  nama: { label: 'Nama', req: true, max: 120 },
  instansi: { label: 'Instansi / hubungan', max: 120 },
  keperluan: { label: 'Keperluan', req: true, max: 200 },
  catatan: { label: 'Catatan', max: 200 }
};

function guestsCreate_(payload, ctx) {
  var data = cleanFields_(payload, TAMU_SPEC);
  var now = nowLocalParts_();
  data.tamuId = newId_('TM');
  data.tanggal = now.tanggal;
  data.waktu = now.iso;
  var row = Table_('BUKU_TAMU').insert(Object.assign(data, auditNew_(ctx)));
  return { item: stripRow_(row) };
}

function guestsList_(payload) {
  var p = Object.assign({}, payload);
  var f = p.filters || {};
  var rows = Table_('BUKU_TAMU').all().filter(function (g) {
    return (!f.dari || g.tanggal >= f.dari) && (!f.sampai || g.tanggal <= f.sampai);
  });
  return listQuery_(rows, { q: p.q, page: p.page, pageSize: p.pageSize }, {
    search: ['nama', 'instansi', 'keperluan'],
    sort: function (a, b) { return String(b.waktu).localeCompare(String(a.waktu)); }
  });
}

// ---------------------------------------------------------------- Baca di tempat

function inLibraryUseCreate_(payload, ctx) {
  var e = findCopyByCode_(payload.code);
  if (!e) throw AppError_(ERR.NOT_FOUND, 'Eksemplar "' + String(payload.code || '').slice(0, 40) + '" tidak ditemukan.');
  var b = Table_('BUKU').findOne('bukuId', e.bukuId) || {};
  var now = nowLocalParts_();
  var row = Table_('BACA_DI_TEMPAT').insert({
    bacaId: newId_('BC'), tanggal: now.tanggal, waktu: now.iso, eksemplarId: e.eksemplarId, bukuId: e.bukuId,
    judulSnapshot: b.judul || '', anggotaId: payload.anggotaId || '', createdAt: now.iso, createdBy: ctx.user.userId
  });
  return { item: stripRow_(row), nomorInduk: e.nomorInduk };
}

function inLibraryUseList_(payload) {
  var p = Object.assign({}, payload);
  var f = p.filters || {};
  var rows = Table_('BACA_DI_TEMPAT').all().filter(function (r) {
    return (!f.dari || r.tanggal >= f.dari) && (!f.sampai || r.tanggal <= f.sampai);
  });
  var perJudul = {};
  rows.forEach(function (r) { perJudul[r.judulSnapshot] = (perJudul[r.judulSnapshot] || 0) + 1; });
  var res = listQuery_(rows, { q: p.q, page: p.page, pageSize: p.pageSize }, {
    search: ['judulSnapshot'], sort: function (a, b) { return String(b.waktu).localeCompare(String(a.waktu)); }
  });
  res.terbanyak = Object.keys(perJudul).map(function (k) { return { judul: k, jumlah: perJudul[k] }; })
    .sort(function (a, b) { return b.jumlah - a.jumlah; }).slice(0, 10);
  return res;
}

// ============================================================
// apps-script/Settings.gs
// ============================================================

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

// ============================================================
// apps-script/Setup.gs
// ============================================================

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
  var url = findWebAppUrl_();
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

// ============================================================
// apps-script/Standards.gs
// ============================================================

/**
 * Cek pemenuhan standar (PRD 5.35) dan pusat bukti akreditasi (PRD 5.34).
 *
 * Nilai ambang TIDAK diisi otomatis: PRD mewajibkan angka diverifikasi terhadap Standar Nasional
 * Perpustakaan Sekolah/Madrasah yang berlaku (Peraturan Perpusnas No. 4 Tahun 2024) sebelum dipakai.
 * Template hanya menyediakan indikator dan cara hitung; sekolah mengisi ambang dan sumber aturannya.
 */

var STANDAR_RUMUS = {
  judul_per_siswa: { label: 'Judul koleksi per peserta didik', satuan: 'judul/siswa' },
  eksemplar_per_siswa: { label: 'Eksemplar koleksi per peserta didik', satuan: 'eks/siswa' },
  judul_total: { label: 'Jumlah judul koleksi', satuan: 'judul' },
  eksemplar_total: { label: 'Jumlah eksemplar koleksi', satuan: 'eksemplar' },
  pertumbuhan_judul_tahun: { label: 'Judul baru dalam 12 bulan terakhir', satuan: 'judul' },
  pertumbuhan_eksemplar_tahun: { label: 'Eksemplar baru dalam 12 bulan terakhir', satuan: 'eksemplar' },
  persen_nonteks: { label: 'Persentase eksemplar buku nonteks', satuan: '%' },
  persen_teks: { label: 'Persentase eksemplar buku teks', satuan: '%' },
  jumlah_tenaga: { label: 'Jumlah tenaga perpustakaan aktif', satuan: 'orang' },
  tenaga_terlatih: { label: 'Tenaga yang pernah mengikuti pelatihan', satuan: 'orang' },
  kegiatan_tahun: { label: 'Kegiatan literasi terlaksana dalam 12 bulan', satuan: 'kegiatan' },
  rata_kunjungan_harian: { label: 'Rata-rata kunjungan per hari layanan (12 bulan)', satuan: 'kunjungan/hari' },
  persen_siswa_meminjam: { label: 'Siswa aktif yang meminjam minimal sekali (12 bulan)', satuan: '%' },
  manual: { label: 'Diisi manual (mis. luas ruang, jam buka)', satuan: '' }
};

var STANDAR_TEMPLATE = [
  ['KOL-1', 'Rasio judul koleksi per peserta didik', 'judul_per_siswa'],
  ['KOL-2', 'Rasio eksemplar koleksi per peserta didik', 'eksemplar_per_siswa'],
  ['KOL-3', 'Penambahan judul koleksi per tahun', 'pertumbuhan_judul_tahun'],
  ['KOL-4', 'Komposisi buku nonteks', 'persen_nonteks'],
  ['SAR-1', 'Luas ruang perpustakaan (m²)', 'manual'],
  ['TEN-1', 'Jumlah tenaga perpustakaan', 'jumlah_tenaga'],
  ['TEN-2', 'Tenaga perpustakaan yang telah mengikuti pelatihan', 'tenaga_terlatih'],
  ['LAY-1', 'Rata-rata kunjungan per hari layanan', 'rata_kunjungan_harian'],
  ['LAY-2', 'Persentase siswa yang memanfaatkan layanan peminjaman', 'persen_siswa_meminjam'],
  ['PRG-1', 'Kegiatan pembudayaan kegemaran membaca per tahun', 'kegiatan_tahun']
];

/** Hitung semua metrik sekali per permintaan. */
function standardMetrics_() {
  var today = todayLocal_();
  var setahun = addDays_(today, -365);
  var copies = Table_('EKSEMPLAR').all().filter(function (e) { return e.status !== 'dihapus'; });
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var jenis = indexBy_(Table_('JENIS_KOLEKSI').all(), 'jenisKoleksiId');
  var judul = {};
  copies.forEach(function (e) { judul[e.bukuId] = true; });
  var judulAktif = Object.keys(judul).length;
  var siswa = Table_('ANGGOTA').all().filter(function (m) { return m.status === 'aktif' && m.jenisAnggota === 'siswa'; });
  var kelompok = function (e) { var b = books[e.bukuId] || {}; return (jenis[b.jenisKoleksiId] || {}).kelompok || ''; };
  var baru = copies.filter(function (e) { return e.tanggalPerolehan >= setahun; });
  var judulBaru = {};
  baru.forEach(function (e) {
    var b = books[e.bukuId];
    if (b && localDateOf_(b.createdAt) >= setahun) judulBaru[e.bukuId] = true;
  });
  var tenaga = Table_('TENAGA').all().filter(function (t) { return t.status === 'aktif'; });
  var terlatih = {};
  Table_('PELATIHAN').all().forEach(function (p) { terlatih[p.tenagaId] = true; });
  var heads = Table_('PEMINJAMAN').all().filter(function (h) { return h.status !== 'batal' && h.jenisPinjam !== 'paket' && h.tanggalPinjam >= setahun; });
  var peminjam = {};
  heads.forEach(function (h) { peminjam[h.anggotaId] = true; });
  var vis = visitsRecap_({ periode: 'rentang', dari: setahun, sampai: today });
  var pct = function (a, b) { return b ? Math.round(a / b * 1000) / 10 : null; };
  var ratio = function (a, b) { return b ? Math.round(a / b * 100) / 100 : null; };
  return {
    judul_per_siswa: ratio(judulAktif, siswa.length),
    eksemplar_per_siswa: ratio(copies.length, siswa.length),
    judul_total: judulAktif,
    eksemplar_total: copies.length,
    pertumbuhan_judul_tahun: Object.keys(judulBaru).length,
    pertumbuhan_eksemplar_tahun: baru.length,
    persen_nonteks: pct(copies.filter(function (e) { return kelompok(e) === 'Buku nonteks'; }).length, copies.length),
    persen_teks: pct(copies.filter(function (e) { return kelompok(e) === 'Buku teks'; }).length, copies.length),
    jumlah_tenaga: tenaga.length,
    tenaga_terlatih: tenaga.filter(function (t) { return terlatih[t.tenagaId]; }).length,
    kegiatan_tahun: Table_('KEGIATAN').all().filter(function (k) { return k.status === 'terlaksana' && k.tanggal >= setahun && k.tanggal <= today; }).length,
    rata_kunjungan_harian: vis.hariLayanan ? vis.rataPerHari : null,
    persen_siswa_meminjam: pct(siswa.filter(function (m) { return peminjam[m.anggotaId]; }).length, siswa.length),
    _konteks: { siswaAktif: siswa.length, dari: setahun, sampai: today }
  };
}

function standardsCheck_() {
  var m = standardMetrics_();
  var items = Table_('STANDAR').all().filter(function (s) { return s.aktif; }).sort(byText_('kode')).map(function (s) {
    var o = stripRow_(s);
    var nilai = s.rumus === 'manual' ? (s.nilaiManual === '' ? null : Number(String(s.nilaiManual).replace(',', '.'))) : m[s.rumus];
    if (nilai !== null && nilai !== undefined && !isFinite(nilai)) nilai = null;
    o.caraHitung = (STANDAR_RUMUS[s.rumus] || {}).label || s.rumus;
    o.nilai = nilai === undefined ? null : nilai;
    if (o.nilai === null) o.hasil = 'data_belum_lengkap';
    else if (s.ambang === '' || s.ambang === null) o.hasil = 'ambang_belum_diatur';
    else o.hasil = o.nilai >= +s.ambang ? 'memenuhi' : 'belum_memenuhi';
    return o;
  });
  var c = { memenuhi: 0, belum_memenuhi: 0, data_belum_lengkap: 0, ambang_belum_diatur: 0 };
  items.forEach(function (i) { c[i.hasil]++; });
  return { items: items, ringkasan: c, konteks: m._konteks, rumus: Object.keys(STANDAR_RUMUS).map(function (k) { return { value: k, label: STANDAR_RUMUS[k].label, satuan: STANDAR_RUMUS[k].satuan }; }) };
}

function standardsSeed_(payload, ctx) {
  var t = Table_('STANDAR');
  var have = {};
  t.all().forEach(function (s) { have[s.kode] = true; });
  var rows = STANDAR_TEMPLATE.filter(function (x) { return !have[x[0]]; }).map(function (x) {
    return Object.assign({ standarId: newId_('STD'), kode: x[0], uraian: x[1], rumus: x[2], ambang: '', satuan: STANDAR_RUMUS[x[2]].satuan,
      sumberAturan: 'Isi ambang sesuai Peraturan Perpusnas No. 4 Tahun 2024 / ketentuan yang berlaku', nilaiManual: '', aktif: true }, auditNew_(ctx));
  });
  t.insertMany(rows);
  return { ditambahkan: rows.length };
}

// ============================================================ Akreditasi (5.34)

/** Template indikator umum. Bukan instrumen resmi: sekolah menyesuaikan dengan instrumen akreditasi terbaru. */
var AKREDITASI_TEMPLATE = [
  ['Koleksi', 'K.1', 'Jumlah dan jenis koleksi sesuai kebutuhan kurikulum dan peserta didik', 'Laporan Inventaris (komposisi koleksi); daftar buku teks per mapel'],
  ['Koleksi', 'K.2', 'Penambahan koleksi secara berkala', 'Laporan Inventaris (mutasi masuk); dokumen pengadaan/penerimaan'],
  ['Koleksi', 'K.3', 'Koleksi diolah: inventarisasi, klasifikasi, katalog, label', 'Buku induk (ekspor Data Eksemplar); foto rak berlabel'],
  ['Koleksi', 'K.4', 'Pemeriksaan (stock opname) dan perawatan koleksi', 'Laporan selisih stock opname; catatan perawatan'],
  ['Sarana dan Prasarana', 'S.1', 'Gedung/ruang perpustakaan dengan luas memadai', 'Denah dan foto ruang; data Sarana-Prasarana'],
  ['Sarana dan Prasarana', 'S.2', 'Perabot penyimpanan dan ruang baca', 'Data Sarana-Prasarana (rak, meja, kursi)'],
  ['Sarana dan Prasarana', 'S.3', 'Peralatan TIK untuk layanan', 'Data Sarana-Prasarana (komputer, printer, pemindai)'],
  ['Pelayanan', 'P.1', 'Layanan sirkulasi (peminjaman dan pengembalian)', 'Laporan Pelayanan; tata tertib peminjaman'],
  ['Pelayanan', 'P.2', 'Layanan baca di tempat dan referensi', 'Rekap Kunjungan; rekap baca di tempat'],
  ['Pelayanan', 'P.3', 'Jam buka perpustakaan', 'Jadwal layanan; Pengaturan hari tutup'],
  ['Pelayanan', 'P.4', 'Kegiatan pembudayaan kegemaran membaca dan literasi', 'Laporan Kegiatan; dokumentasi kegiatan'],
  ['Tenaga', 'T.1', 'Kepala perpustakaan dengan SK penugasan', 'SK kepala perpustakaan (Dokumen Kelembagaan)'],
  ['Tenaga', 'T.2', 'Tenaga perpustakaan sesuai kebutuhan', 'Data Petugas dan pembagian tugas'],
  ['Tenaga', 'T.3', 'Pengembangan kompetensi tenaga perpustakaan', 'Data Pelatihan dan sertifikat'],
  ['Penyelenggaraan', 'Y.1', 'Perpustakaan memiliki dasar pendirian', 'SK pendirian perpustakaan'],
  ['Penyelenggaraan', 'Y.2', 'Struktur organisasi dan visi-misi perpustakaan', 'Struktur organisasi; visi dan misi'],
  ['Penyelenggaraan', 'Y.3', 'Anggaran perpustakaan dari sekolah', 'Rencana anggaran perpustakaan'],
  ['Pengelolaan', 'G.1', 'Program kerja perpustakaan', 'Program Kerja (laporan pengelolaan)'],
  ['Pengelolaan', 'G.2', 'Evaluasi dan tindak lanjut program', 'Evaluasi dan Tindak Lanjut'],
  ['Pengelolaan', 'G.3', 'Laporan berkala kepada kepala sekolah', 'Laporan Bulanan & Semester; Laporan Tahunan (arsip)'],
  ['Pengelolaan', 'G.4', 'Kerja sama dengan pihak lain', 'Data Kerja Sama dan dokumen MoU'],
  ['Komponen Pendukung', 'D.1', 'Promosi dan publikasi perpustakaan', 'Foto papan informasi, media sosial, pameran'],
  ['Komponen Pendukung', 'D.2', 'Pemanfaatan TIK dalam pengelolaan', 'Aplikasi pengelolaan perpustakaan (tangkapan layar)']
];

function accreditationSeed_(payload, ctx) {
  var t = Table_('INDIKATOR_AKREDITASI');
  var have = {};
  t.all().forEach(function (r) { have[r.kode] = true; });
  var rows = AKREDITASI_TEMPLATE.filter(function (x) { return !have[x[1]]; }).map(function (x, i) {
    return Object.assign({ indikatorId: newId_('IND'), instrumen: 'Template umum (sesuaikan)', komponen: x[0], kode: x[1], uraian: x[2],
      buktiDisarankan: x[3], urutan: (i + 1) * 10, status: 'aktif' }, auditNew_(ctx));
  });
  t.insertMany(rows);
  return { ditambahkan: rows.length };
}

/** Ringkasan per komponen + indikator yang belum punya bukti. */
function accreditationSummary_() {
  var bukti = {};
  Table_('BUKTI_AKREDITASI').all().forEach(function (b) {
    (bukti[b.indikatorId] = bukti[b.indikatorId] || []).push(stripRow_(b));
  });
  var komponen = {};
  var order = [];
  Table_('INDIKATOR_AKREDITASI').all().filter(function (i) { return i.status === 'aktif'; })
    .sort(function (a, b) { return (+a.urutan || 0) - (+b.urutan || 0) || byText_('kode')(a, b); })
    .forEach(function (i) {
      if (!komponen[i.komponen]) { komponen[i.komponen] = { komponen: i.komponen, indikator: [], lengkap: 0 }; order.push(i.komponen); }
      var o = stripRow_(i);
      o.bukti = (bukti[i.indikatorId] || []).map(function (b) { b.adaBerkas = !!b.fileId; return b; });
      o.siap = o.bukti.some(function (b) { return b.status === 'siap'; });
      komponen[i.komponen].indikator.push(o);
      if (o.siap) komponen[i.komponen].lengkap++;
    });
  var list = order.map(function (k) { return komponen[k]; });
  var total = list.reduce(function (s, k) { return s + k.indikator.length; }, 0);
  var lengkap = list.reduce(function (s, k) { return s + k.lengkap; }, 0);
  return { komponen: list, total: total, lengkap: lengkap, belum: total - lengkap };
}

// ============================================================
// apps-script/Users.gs
// ============================================================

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

// ============================================================
// apps-script/Util.gs
// ============================================================

/** Utilitas umum. Fungsi berakhiran '_' tidak dapat dipanggil dari luar (google.script.run). */

function AppError_(code, message, details) {
  var err = new Error(message);
  err.isAppError = true;
  err.code = code;
  err.details = details || null;
  return err;
}

var ERR = {
  BAD_REQUEST: 'BAD_REQUEST',
  VALIDATION: 'VALIDATION',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  PASSWORD_CHANGE_REQUIRED: 'PASSWORD_CHANGE_REQUIRED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  LOCKED: 'LOCKED',
  BUSY: 'BUSY',
  NOT_SETUP: 'NOT_SETUP',
  LICENSE_REQUIRED: 'LICENSE_REQUIRED',
  LICENSE_INACTIVE: 'LICENSE_INACTIVE',
  INTERNAL: 'INTERNAL'
};

function nowIso_() {
  return new Date().toISOString();
}

/** Tanggal hari ini (YYYY-MM-DD) menurut zona waktu sekolah. */
function todayLocal_() {
  return Utilities.formatDate(new Date(), APP.TIMEZONE, 'yyyy-MM-dd');
}

function addMinutesIso_(minutes) {
  return new Date(Date.now() + minutes * 60000).toISOString();
}

/** ID acak berawalan, mis. USR-3f9a1c0b7d2e. Tidak bergantung pada nomor baris. */
function newId_(prefix) {
  return prefix + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
}

function bytesToHex_(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] & 0xff;
    out += (b < 16 ? '0' : '') + b.toString(16);
  }
  return out;
}

function sha256Hex_(text) {
  return bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
}

/** Token acak ~244 bit (UUID v4 dihasilkan dari SecureRandom). */
function randomToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

/** Perbandingan string yang waktunya tidak bergantung pada posisi perbedaan. */
function constantTimeEquals_(a, b) {
  a = String(a);
  b = String(b);
  var diff = a.length ^ b.length;
  var len = Math.max(a.length, b.length);
  for (var i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** Password sementara yang mudah dibaca (tanpa karakter mirip seperti 0/O, 1/l). */
function generateTempPassword_() {
  var alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var hex = randomToken_();
  var out = '';
  for (var i = 0; i < 10; i++) {
    out += alphabet.charAt(parseInt(hex.substr(i * 2, 2), 16) % alphabet.length);
  }
  // Pastikan memenuhi aturan: ada huruf dan angka.
  return out.slice(0, 8) + String(parseInt(hex.substr(40, 2), 16) % 10) + String(parseInt(hex.substr(42, 2), 16) % 10);
}

// ---------- Validasi input ----------

function requireString_(payload, field, opts) {
  opts = opts || {};
  var value = payload == null ? undefined : payload[field];
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw AppError_(ERR.VALIDATION, 'Isian "' + (opts.label || field) + '" tidak valid.', { field: field });
  }
  value = String(value).trim();
  if (!value && !opts.optional) {
    throw AppError_(ERR.VALIDATION, 'Isian "' + (opts.label || field) + '" wajib diisi.', { field: field });
  }
  var max = opts.max || 500;
  if (value.length > max) {
    throw AppError_(ERR.VALIDATION, 'Isian "' + (opts.label || field) + '" maksimal ' + max + ' karakter.', { field: field });
  }
  if (value && opts.pattern && !opts.pattern.test(value)) {
    throw AppError_(ERR.VALIDATION, opts.patternMessage || ('Format "' + (opts.label || field) + '" tidak valid.'), { field: field });
  }
  if (value && opts.oneOf && opts.oneOf.indexOf(value) < 0) {
    throw AppError_(ERR.VALIDATION, 'Pilihan "' + (opts.label || field) + '" tidak valid.', { field: field });
  }
  return value;
}

function optionalString_(payload, field, opts) {
  opts = opts || {};
  opts.optional = true;
  return requireString_(payload, field, opts);
}

/** Hapus kunci sensitif sebelum data masuk ke log. */
function sanitizeForLog_(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  var out = Array.isArray(obj) ? [] : {};
  Object.keys(obj).forEach(function (k) {
    if (/password|token|hash|salt|pepper/i.test(k)) {
      out[k] = '[disembunyikan]';
    } else {
      out[k] = sanitizeForLog_(obj[k]);
    }
  });
  return out;
}

  return { APP, ROLES, STATUS_AKUN, JENIS_DOKUMEN_LEMBAGA, KATEGORI_JURNAL, MASA_BERLAKU_PERINGATAN_HARI, daysBetween_, namesById_, countByField_, checkRange_, adminResources_, adminDef_, adminList_, adminAttach_, adminCreate_, adminOwnRow_, adminUpdate_, adminDelete_, adminFile_, adminRoutes_, docsList_, docsUpload_, docsFile_, docsDelete_, localDateOf_, journalSuggest_, journalRecap_, rankingsGet_, PEPPER_PROPERTY, getPepper_, utf8Bytes_, pbkdf2Sha256Hex_, hashPassword_, makePasswordRecord_, validateNewPassword_, normalizeUsername_, publicUser_, authLogin_, createSession_, cacheSession_, requireSession_, revokeSessionByHash_, revokeUserSessions_, authLogout_, authMe_, authChangePassword_, authLogoutAll_, resetPasswordByOwner_, cleanupSessions, BACKUP_SKIP_RESTORE, BACKUP_TRIGGER_FN, dataSheetNames_, sheetRowCount_, backupCore_, backupVerifyFile_, backupCreate_, backupList_, backupVerify_, backupRestore_, backupDelete_, backupSchedule_, backupTerjadwal, STATUS_EKS, STATUS_EKS_MANUAL, KONDISI_EKS, BUKU_SPEC, EKS_BATCH_SPEC, EKS_UPDATE_SPEC, buildCallNumber_, eksemplarCounts_, validateBookRefs_, findDuplicateBooks_, booksList_, booksGet_, booksCreate_, booksUpdate_, booksSetStatus_, nextInventoryNumbers_, createCopies_, copiesCreate_, copiesList_, findCopyByCode_, copiesUpdate_, parseDate_, fmtDate_, addDays_, serviceCalendar_, nextOpenDay_, dueDate_, lateServiceDays_, fineFor_, nextNumber_, LIBUR_SPEC, holidaysList_, holidaysCreate_, holidaysDelete_, holidaysImportFixed_, memberLimit_, activeLoansOf_, loansCheckMember_, copiesLookup_, loansCreate_, loanStatus_, loansList_, loansGet_, loansCancel_, loansRenew_, returnsLookup_, KONDISI_KEMBALI, returnsProcess_, overdueList_, finesList_, finesSettle_, circulationDashboard_, clearanceCheckOne_, clearanceContext_, clearanceCheck_, clearanceCheckBulk_, clearanceNumber_, clearanceIssue_, clearanceList_, IMPORT_FIELDS, membersImport_, normRombel_, CLOSING_TABLES_, CLOSING_LABELS_, CLOSING_BLANK_IN_ARCHIVE_, closedUntil_, closingNotice_, closingPlan_, closingTahun_, closingList_, closingPreview_, closingRawSheet_, closingRewrite_, closingRun_, withClosingNotice_, DATE_RE, cleanFields_, stripRow_, auditNew_, getById_, assertUnique_, applyUpdate_, listQuery_, byText_, indexBy_, DB_CACHE_, APPEND_ONLY_TABLES_, RECENT_CHUNK_, getSpreadsheet_, getSheet_, Table_, headerCacheKey_, readHeadersCached_, clearHeaderCache_, isEmptyRow_, rowToObject_, objectToRow_, numberFormatsFor_, toCell_, fromCell_, ensureRows_, shallowCopy_, LOCK_DEPTH_, withLock_, resetDbCache_, FILE_MAX_BYTES, FILE_MIME_OK, filesFolder_, ownFolderIds_, saveUpload_, ownFile_, filesDownload_, trashOwnFile_, doPost, doGet, jsonOutput_, envelope_, handleRequest_, isSetupComplete_, WEBAPP_URL_PATTERN, WEBAPP_URL_PROP_, verifyWebAppUrl_, findWebAppUrl_, menuInstall, installRun, menuInstallStatus, buildAppLink_, installerStatus, installerSaveUrl, htmlEscape_, showInstallDialog_, installDialogHtml_, HASIL_OPNAME, setCopyState_, requireCopy_, opnameCreate_, opnameCounts_, opnameList_, opnameGet_, opnameDetail_, runningOpname_, opnameScan_, opnameMark_, opnameFinish_, opnameAdjust_, JENIS_PERAWATAN, conditionsHistory_, maintenanceCreate_, maintenanceComplete_, maintenanceList_, PENYELESAIAN, lossesCreate_, lossesSettle_, lossesList_, deletionsCandidates_, deletionsPropose_, deletionsList_, deletionsDecide_, labelsData_, LICENSE_PROP_KEY, LICENSE_PROP_INSTANCE, LICENSE_PROP_STATE, LICENSE_KEY_PATTERN, licensingEnabled_, getInstanceId_, readLicenseState_, saveLicenseState_, normalizeLicenseKey_, callLicenseServer_, activateLicense_, hasActiveLicense_, refreshLicense_, licenseGuard_, licensePublicInfo_, logActivity_, STATUS_MASTER, KATEGORI_SPEC, kategoriList_, kategoriCreate_, kategoriUpdate_, JENIS_SPEC, jenisList_, jenisCreate_, jenisUpdate_, TAHUN_SPEC, tahunList_, tahunCreate_, tahunUpdate_, tahunSetActive_, activeTahunId_, KELAS_SPEC, kelasList_, kelasCreate_, kelasUpdate_, masterOptions_, JENIS_ANGGOTA, STATUS_ANGGOTA, ANGGOTA_SPEC, activeLoanCounts_, resolveKelas_, membersList_, membersCreate_, membersUpdate_, DASH_CACHE_KEY_, dashboardSummary_, dashboardCompute_, loanChart_, popularBooks_, recentActivity_, textbooksPrepare_, heldTextbooks_, semesterEnd_, textbooksDistribute_, textbooksGet_, textbooksList_, textbooksCollect_, classLoansCreate_, classLoansList_, classLoansGet_, classLoansReturn_, BULAN_ID, monthsBetween_, reportsActivities_, reportsManagement_, periodicRange_, reportsPeriodic_, reportsIplm_, JENIS_ARSIP, documentNumber_, archiveNext_, archiveCreate_, archiveList_, archiveGet_, archiveDelete_, STATUS_USULAN, JENIS_PENGUSUL, PRIORITAS, USULAN_SPEC, proposalsList_, proposalsCreate_, proposalsUpdate_, proposalsSetStatus_, PENGADAAN_SPEC, procurementsCreate_, receivedByDetail_, procurementsList_, procurementsGet_, procurementsCancel_, receiptsCreate_, receiptsList_, countBy_, reportRange_, reportsInventory_, reportsService_, getRoutes_, beforeRoute_, systemUpdateInfo_, systemInfo_, SCHOOL_SCHEMA_CACHE_, getSchema_, DEFAULT_JENIS_KOLEKSI, DEFAULT_SETTINGS, withAudit_, commonSchema_, parseColumnSpec_, getTableSpec_, ensureSheets_, checkSchema_, createFirstAccountIfNone_, FREKUENSI, BERSERI_SPEC, serialSchedule_, serialsList_, serialsCreate_, serialsUpdate_, serialsIssues_, serialBook_, serialsReceive_, serialsMissing_, TUJUAN_KUNJUNGAN, nowLocalParts_, findMemberByCode_, visitsCreate_, visitsCreateClass_, visitsToday_, visitsDelete_, visitsRecap_, TAMU_SPEC, guestsCreate_, guestsList_, inLibraryUseCreate_, inLibraryUseList_, SETTING_RULES, readSettings_, settingsGet_, settingsUpdate_, writeSettings_, onOpen, menuSetup, menuLicense, promptAndActivateLicense_, menuResetAdmin, menuCheckSchema, menuInfo, setupDatabase_, autoMigrate_, installTriggers_, STANDAR_RUMUS, STANDAR_TEMPLATE, standardMetrics_, standardsCheck_, standardsSeed_, AKREDITASI_TEMPLATE, accreditationSeed_, accreditationSummary_, USERNAME_PATTERN, usersList_, usersCreate_, usersUpdate_, usersResetPassword_, countActiveAdmins_, AppError_, ERR, nowIso_, todayLocal_, addMinutesIso_, newId_, bytesToHex_, sha256Hex_, randomToken_, constantTimeEquals_, generateTempPassword_, requireString_, optionalString_, sanitizeForLog_ };
}
