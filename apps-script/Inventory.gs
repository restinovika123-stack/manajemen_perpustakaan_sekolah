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
