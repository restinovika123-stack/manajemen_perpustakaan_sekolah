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
