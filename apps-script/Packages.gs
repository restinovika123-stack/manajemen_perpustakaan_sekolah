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
