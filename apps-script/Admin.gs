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
