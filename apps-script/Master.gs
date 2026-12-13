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
