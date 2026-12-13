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
