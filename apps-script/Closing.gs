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
