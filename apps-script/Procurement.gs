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
