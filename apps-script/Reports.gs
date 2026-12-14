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
