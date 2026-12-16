/**
 * Cek pemenuhan standar (PRD 5.35) dan pusat bukti akreditasi (PRD 5.34).
 *
 * Nilai ambang TIDAK diisi otomatis: PRD mewajibkan angka diverifikasi terhadap Standar Nasional
 * Perpustakaan Sekolah/Madrasah yang berlaku (Peraturan Perpusnas No. 4 Tahun 2024) sebelum dipakai.
 * Template hanya menyediakan indikator dan cara hitung; sekolah mengisi ambang dan sumber aturannya.
 */

var STANDAR_RUMUS = {
  judul_per_siswa: { label: 'Judul koleksi per peserta didik', satuan: 'judul/siswa' },
  eksemplar_per_siswa: { label: 'Eksemplar koleksi per peserta didik', satuan: 'eks/siswa' },
  judul_total: { label: 'Jumlah judul koleksi', satuan: 'judul' },
  eksemplar_total: { label: 'Jumlah eksemplar koleksi', satuan: 'eksemplar' },
  pertumbuhan_judul_tahun: { label: 'Judul baru dalam 12 bulan terakhir', satuan: 'judul' },
  pertumbuhan_eksemplar_tahun: { label: 'Eksemplar baru dalam 12 bulan terakhir', satuan: 'eksemplar' },
  persen_nonteks: { label: 'Persentase eksemplar buku nonteks', satuan: '%' },
  persen_teks: { label: 'Persentase eksemplar buku teks', satuan: '%' },
  jumlah_tenaga: { label: 'Jumlah tenaga perpustakaan aktif', satuan: 'orang' },
  tenaga_terlatih: { label: 'Tenaga yang pernah mengikuti pelatihan', satuan: 'orang' },
  kegiatan_tahun: { label: 'Kegiatan literasi terlaksana dalam 12 bulan', satuan: 'kegiatan' },
  rata_kunjungan_harian: { label: 'Rata-rata kunjungan per hari layanan (12 bulan)', satuan: 'kunjungan/hari' },
  persen_siswa_meminjam: { label: 'Siswa aktif yang meminjam minimal sekali (12 bulan)', satuan: '%' },
  manual: { label: 'Diisi manual (mis. luas ruang, jam buka)', satuan: '' }
};

var STANDAR_TEMPLATE = [
  ['KOL-1', 'Rasio judul koleksi per peserta didik', 'judul_per_siswa'],
  ['KOL-2', 'Rasio eksemplar koleksi per peserta didik', 'eksemplar_per_siswa'],
  ['KOL-3', 'Penambahan judul koleksi per tahun', 'pertumbuhan_judul_tahun'],
  ['KOL-4', 'Komposisi buku nonteks', 'persen_nonteks'],
  ['SAR-1', 'Luas ruang perpustakaan (m²)', 'manual'],
  ['TEN-1', 'Jumlah tenaga perpustakaan', 'jumlah_tenaga'],
  ['TEN-2', 'Tenaga perpustakaan yang telah mengikuti pelatihan', 'tenaga_terlatih'],
  ['LAY-1', 'Rata-rata kunjungan per hari layanan', 'rata_kunjungan_harian'],
  ['LAY-2', 'Persentase siswa yang memanfaatkan layanan peminjaman', 'persen_siswa_meminjam'],
  ['PRG-1', 'Kegiatan pembudayaan kegemaran membaca per tahun', 'kegiatan_tahun']
];

/** Hitung semua metrik sekali per permintaan. */
function standardMetrics_() {
  var today = todayLocal_();
  var setahun = addDays_(today, -365);
  var copies = Table_('EKSEMPLAR').all().filter(function (e) { return e.status !== 'dihapus'; });
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var jenis = indexBy_(Table_('JENIS_KOLEKSI').all(), 'jenisKoleksiId');
  var judul = {};
  copies.forEach(function (e) { judul[e.bukuId] = true; });
  var judulAktif = Object.keys(judul).length;
  var siswa = Table_('ANGGOTA').all().filter(function (m) { return m.status === 'aktif' && m.jenisAnggota === 'siswa'; });
  var kelompok = function (e) { var b = books[e.bukuId] || {}; return (jenis[b.jenisKoleksiId] || {}).kelompok || ''; };
  var baru = copies.filter(function (e) { return e.tanggalPerolehan >= setahun; });
  var judulBaru = {};
  baru.forEach(function (e) {
    var b = books[e.bukuId];
    if (b && localDateOf_(b.createdAt) >= setahun) judulBaru[e.bukuId] = true;
  });
  var tenaga = Table_('TENAGA').all().filter(function (t) { return t.status === 'aktif'; });
  var terlatih = {};
  Table_('PELATIHAN').all().forEach(function (p) { terlatih[p.tenagaId] = true; });
  var heads = Table_('PEMINJAMAN').all().filter(function (h) { return h.status !== 'batal' && h.jenisPinjam !== 'paket' && h.tanggalPinjam >= setahun; });
  var peminjam = {};
  heads.forEach(function (h) { peminjam[h.anggotaId] = true; });
  var vis = visitsRecap_({ periode: 'rentang', dari: setahun, sampai: today });
  var pct = function (a, b) { return b ? Math.round(a / b * 1000) / 10 : null; };
  var ratio = function (a, b) { return b ? Math.round(a / b * 100) / 100 : null; };
  return {
    judul_per_siswa: ratio(judulAktif, siswa.length),
    eksemplar_per_siswa: ratio(copies.length, siswa.length),
    judul_total: judulAktif,
    eksemplar_total: copies.length,
    pertumbuhan_judul_tahun: Object.keys(judulBaru).length,
    pertumbuhan_eksemplar_tahun: baru.length,
    persen_nonteks: pct(copies.filter(function (e) { return kelompok(e) === 'Buku nonteks'; }).length, copies.length),
    persen_teks: pct(copies.filter(function (e) { return kelompok(e) === 'Buku teks'; }).length, copies.length),
    jumlah_tenaga: tenaga.length,
    tenaga_terlatih: tenaga.filter(function (t) { return terlatih[t.tenagaId]; }).length,
    kegiatan_tahun: Table_('KEGIATAN').all().filter(function (k) { return k.status === 'terlaksana' && k.tanggal >= setahun && k.tanggal <= today; }).length,
    rata_kunjungan_harian: vis.hariLayanan ? vis.rataPerHari : null,
    persen_siswa_meminjam: pct(siswa.filter(function (m) { return peminjam[m.anggotaId]; }).length, siswa.length),
    _konteks: { siswaAktif: siswa.length, dari: setahun, sampai: today }
  };
}

function standardsCheck_() {
  var m = standardMetrics_();
  var items = Table_('STANDAR').all().filter(function (s) { return s.aktif; }).sort(byText_('kode')).map(function (s) {
    var o = stripRow_(s);
    var nilai = s.rumus === 'manual' ? (s.nilaiManual === '' ? null : Number(String(s.nilaiManual).replace(',', '.'))) : m[s.rumus];
    if (nilai !== null && nilai !== undefined && !isFinite(nilai)) nilai = null;
    o.caraHitung = (STANDAR_RUMUS[s.rumus] || {}).label || s.rumus;
    o.nilai = nilai === undefined ? null : nilai;
    if (o.nilai === null) o.hasil = 'data_belum_lengkap';
    else if (s.ambang === '' || s.ambang === null) o.hasil = 'ambang_belum_diatur';
    else o.hasil = o.nilai >= +s.ambang ? 'memenuhi' : 'belum_memenuhi';
    return o;
  });
  var c = { memenuhi: 0, belum_memenuhi: 0, data_belum_lengkap: 0, ambang_belum_diatur: 0 };
  items.forEach(function (i) { c[i.hasil]++; });
  return { items: items, ringkasan: c, konteks: m._konteks, rumus: Object.keys(STANDAR_RUMUS).map(function (k) { return { value: k, label: STANDAR_RUMUS[k].label, satuan: STANDAR_RUMUS[k].satuan }; }) };
}

function standardsSeed_(payload, ctx) {
  var t = Table_('STANDAR');
  var have = {};
  t.all().forEach(function (s) { have[s.kode] = true; });
  var rows = STANDAR_TEMPLATE.filter(function (x) { return !have[x[0]]; }).map(function (x) {
    return Object.assign({ standarId: newId_('STD'), kode: x[0], uraian: x[1], rumus: x[2], ambang: '', satuan: STANDAR_RUMUS[x[2]].satuan,
      sumberAturan: 'Isi ambang sesuai Peraturan Perpusnas No. 4 Tahun 2024 / ketentuan yang berlaku', nilaiManual: '', aktif: true }, auditNew_(ctx));
  });
  t.insertMany(rows);
  return { ditambahkan: rows.length };
}

// ============================================================ Akreditasi (5.34)

/** Template indikator umum. Bukan instrumen resmi: sekolah menyesuaikan dengan instrumen akreditasi terbaru. */
var AKREDITASI_TEMPLATE = [
  ['Koleksi', 'K.1', 'Jumlah dan jenis koleksi sesuai kebutuhan kurikulum dan peserta didik', 'Laporan Inventaris (komposisi koleksi); daftar buku teks per mapel'],
  ['Koleksi', 'K.2', 'Penambahan koleksi secara berkala', 'Laporan Inventaris (mutasi masuk); dokumen pengadaan/penerimaan'],
  ['Koleksi', 'K.3', 'Koleksi diolah: inventarisasi, klasifikasi, katalog, label', 'Buku induk (ekspor Data Eksemplar); foto rak berlabel'],
  ['Koleksi', 'K.4', 'Pemeriksaan (stock opname) dan perawatan koleksi', 'Laporan selisih stock opname; catatan perawatan'],
  ['Sarana dan Prasarana', 'S.1', 'Gedung/ruang perpustakaan dengan luas memadai', 'Denah dan foto ruang; data Sarana-Prasarana'],
  ['Sarana dan Prasarana', 'S.2', 'Perabot penyimpanan dan ruang baca', 'Data Sarana-Prasarana (rak, meja, kursi)'],
  ['Sarana dan Prasarana', 'S.3', 'Peralatan TIK untuk layanan', 'Data Sarana-Prasarana (komputer, printer, pemindai)'],
  ['Pelayanan', 'P.1', 'Layanan sirkulasi (peminjaman dan pengembalian)', 'Laporan Pelayanan; tata tertib peminjaman'],
  ['Pelayanan', 'P.2', 'Layanan baca di tempat dan referensi', 'Rekap Kunjungan; rekap baca di tempat'],
  ['Pelayanan', 'P.3', 'Jam buka perpustakaan', 'Jadwal layanan; Pengaturan hari tutup'],
  ['Pelayanan', 'P.4', 'Kegiatan pembudayaan kegemaran membaca dan literasi', 'Laporan Kegiatan; dokumentasi kegiatan'],
  ['Tenaga', 'T.1', 'Kepala perpustakaan dengan SK penugasan', 'SK kepala perpustakaan (Dokumen Kelembagaan)'],
  ['Tenaga', 'T.2', 'Tenaga perpustakaan sesuai kebutuhan', 'Data Petugas dan pembagian tugas'],
  ['Tenaga', 'T.3', 'Pengembangan kompetensi tenaga perpustakaan', 'Data Pelatihan dan sertifikat'],
  ['Penyelenggaraan', 'Y.1', 'Perpustakaan memiliki dasar pendirian', 'SK pendirian perpustakaan'],
  ['Penyelenggaraan', 'Y.2', 'Struktur organisasi dan visi-misi perpustakaan', 'Struktur organisasi; visi dan misi'],
  ['Penyelenggaraan', 'Y.3', 'Anggaran perpustakaan dari sekolah', 'Rencana anggaran perpustakaan'],
  ['Pengelolaan', 'G.1', 'Program kerja perpustakaan', 'Program Kerja (laporan pengelolaan)'],
  ['Pengelolaan', 'G.2', 'Evaluasi dan tindak lanjut program', 'Evaluasi dan Tindak Lanjut'],
  ['Pengelolaan', 'G.3', 'Laporan berkala kepada kepala sekolah', 'Laporan Bulanan & Semester; Laporan Tahunan (arsip)'],
  ['Pengelolaan', 'G.4', 'Kerja sama dengan pihak lain', 'Data Kerja Sama dan dokumen MoU'],
  ['Komponen Pendukung', 'D.1', 'Promosi dan publikasi perpustakaan', 'Foto papan informasi, media sosial, pameran'],
  ['Komponen Pendukung', 'D.2', 'Pemanfaatan TIK dalam pengelolaan', 'Aplikasi pengelolaan perpustakaan (tangkapan layar)']
];

function accreditationSeed_(payload, ctx) {
  var t = Table_('INDIKATOR_AKREDITASI');
  var have = {};
  t.all().forEach(function (r) { have[r.kode] = true; });
  var rows = AKREDITASI_TEMPLATE.filter(function (x) { return !have[x[1]]; }).map(function (x, i) {
    return Object.assign({ indikatorId: newId_('IND'), instrumen: 'Template umum (sesuaikan)', komponen: x[0], kode: x[1], uraian: x[2],
      buktiDisarankan: x[3], urutan: (i + 1) * 10, status: 'aktif' }, auditNew_(ctx));
  });
  t.insertMany(rows);
  return { ditambahkan: rows.length };
}

/** Ringkasan per komponen + indikator yang belum punya bukti. */
function accreditationSummary_() {
  var bukti = {};
  Table_('BUKTI_AKREDITASI').all().forEach(function (b) {
    (bukti[b.indikatorId] = bukti[b.indikatorId] || []).push(stripRow_(b));
  });
  var komponen = {};
  var order = [];
  Table_('INDIKATOR_AKREDITASI').all().filter(function (i) { return i.status === 'aktif'; })
    .sort(function (a, b) { return (+a.urutan || 0) - (+b.urutan || 0) || byText_('kode')(a, b); })
    .forEach(function (i) {
      if (!komponen[i.komponen]) { komponen[i.komponen] = { komponen: i.komponen, indikator: [], lengkap: 0 }; order.push(i.komponen); }
      var o = stripRow_(i);
      o.bukti = (bukti[i.indikatorId] || []).map(function (b) { b.adaBerkas = !!b.fileId; return b; });
      o.siap = o.bukti.some(function (b) { return b.status === 'siap'; });
      komponen[i.komponen].indikator.push(o);
      if (o.siap) komponen[i.komponen].lengkap++;
    });
  var list = order.map(function (k) { return komponen[k]; });
  var total = list.reduce(function (s, k) { return s + k.indikator.length; }, 0);
  var lengkap = list.reduce(function (s, k) { return s + k.lengkap; }, 0);
  return { komponen: list, total: total, lengkap: lengkap, belum: total - lengkap };
}
