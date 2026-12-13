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
  t.sheet.deleteRow(row._row);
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
