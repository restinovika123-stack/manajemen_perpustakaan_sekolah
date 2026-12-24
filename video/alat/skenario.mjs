// Alur dan naskah setiap video. kata() = narasi + teks; diabaikan pada video iklan.
const D = 'dialog[open] ';
const buka = async (r, no, judul, isi, narasi) => { r.bab('Pembuka'); await r.kartu({ atas: `VIDEO PANDUAN ${no}`, judul, isi }); await r.wait(400); await r.kata(narasi); await r.selesai(); await r.kartu(); };
const tutup = async (r, judul, narasi) => { await r.selesai(); await r.wait(500); r.bab('Selesai'); await r.kartu({ atas: 'SELESAI', judul, isi: 'Pustaka Sekolah' }); await r.kata(narasi); await r.selesai(); await r.wait(500); };
const nomor = async (r, q, lewati = 0) => { const x = await r.data('copies.list', { q, pageSize: 50 }); return x?.items?.filter((i) => i.status === 'tersedia')[lewati]?.nomorInduk || '0001/PUS/2026'; };

export const SKENARIO = {
  // ------------------------------------------------------------------ 1
  '01-mengenal-aplikasi': { suara: 1, mulai: '#/login', async jalan(r) {
    await buka(r, 1, 'Mengenal Aplikasi', 'Login · Dashboard · Menu · Instal ke perangkat', 'Selamat datang di Pustaka Sekolah. Di video ini Anda mengenal cara masuk, membaca dashboard, berpindah menu, dan memasang aplikasi di perangkat.');
    r.bab('Login'); await r.kata('Buka alamat aplikasi, lalu isi username dan password dari admin sekolah.'); await r.tunjuk('form input[name=username], form input[type=text]'); await r.wait(900); await r.tunjuk('form input[type=password]');
    await r.kata('Tekan tombol masuk.'); await r.klik('form [type=submit]'); await r.wait(1200); await r.muat();
    r.bab('Dashboard'); await r.kata('Ini dashboard, ringkasan perpustakaan hari ini.'); await r.kata('Di bagian atas ada jumlah buku, eksemplar, anggota aktif, transaksi hari ini, dan buku yang sedang dipinjam.'); await r.tunjuk('#main a|Jumlah Buku'); await r.wait(900); await r.tunjuk('#main a|Anggota Aktif'); await r.wait(900); await r.tunjuk('#main a|Sedang Dipinjam');
    await r.kata('Grafik peminjaman bisa dilihat untuk tujuh hari terakhir, atau rentang yang lebih panjang.'); await r.lihat('#main h2|Grafik'); await r.wait(1500);
    await r.kata('Di bawahnya ada aktivitas terbaru, tombol aksi cepat, dan buku terpopuler.'); await r.lihat('#main h2|Aksi Cepat'); await r.wait(2200);
    await r.kata('Bagian ini menampilkan buku yang jatuh tempo hari ini atau sudah terlambat, serta kondisi koleksi.'); await r.lihat('#main h2|Jatuh tempo'); await r.selesai(); await r.atas();
    r.bab('Berpindah menu'); await r.kata('Semua pekerjaan dikelompokkan di menu sebelah kiri.'); await r.kata('Klik nama kelompok untuk membukanya, lalu pilih menu yang dibutuhkan.'); await r.klik('.nav-group summary|Data Master'); await r.wait(900); await r.klik('.nav-group summary|Transaksi'); await r.selesai();
    await r.kata('Tombol garis tiga di atas menyembunyikan atau menampilkan menu. Di HP, tombol ini dipakai untuk membuka menu.'); await r.klik('#menuToggle'); await r.wait(1500); await r.klik('#menuToggle');
    await r.kata('Ikon lonceng menunjukkan jumlah anggota yang terlambat atau jatuh tempo.'); await r.tunjuk('.bell'); await r.selesai();
    await r.kata('Klik nama Anda untuk membuka akun, panduan, tur aplikasi, dan tombol keluar.'); await r.klik('.user-menu summary'); await r.selesai(); await r.klik('.user-menu summary');
    await r.kata('Di pojok bawah, tulisan Tersimpan akan muncul setiap kali data berhasil disimpan. Tunggu tulisan itu sebelum menutup aplikasi.'); await r.selesai();
    await r.kata('Terakhir, menu Instal Aplikasi, di urutan paling bawah.'); await r.menu('Instal Aplikasi'); await r.kata('Tekan Instal sekarang untuk memasang aplikasi di laptop atau HP Android, sehingga bisa dibuka langsung dari ikon.'); await r.tunjuk('#installNow'); await r.selesai();
    await r.kata('Untuk MacBook, iPhone, dan iPad, ikuti langkah yang tertulis di halaman ini.'); await r.jatuh(3500);
    await tutup(r, 'Mengenal Aplikasi', 'Anda sudah mengenal tampilan dasarnya. Lanjutkan ke video Data Master untuk mulai mengisi data.'); } },

  // ------------------------------------------------------------------ 2
  '02-data-master': { suara: 1, async jalan(r) {
    await buka(r, 2, 'Data Master', 'Kategori · Buku · Eksemplar · Terbitan berseri · Kelas · Anggota · Label dan kartu', 'Di video ini Anda belajar mengisi data dasar perpustakaan: kategori, buku, kelas, anggota, sampai mencetak label dan kartu.');
    await r.kata('Mulai dari menu Kategori dan Jenis Koleksi. Kategori mengikuti klasifikasi DDC.'); await r.menu('Data Master', 'Kategori & Jenis Koleksi', 'Kategori & Jenis Koleksi');
    await r.kata('Tekan tombol tambah kategori, isi kode dan namanya, lalu simpan.'); await r.klik('#add'); await r.isi([['kode', '200'], ['nama', 'Agama']]); await r.simpan(); await r.selesai();
    await r.kata('Berikutnya, Data Buku. Di sini semua judul buku tersimpan.'); await r.menu('Data Master', 'Data Buku');
    await r.kata('Gunakan kotak pencarian untuk mencari judul, pengarang, atau ISBN.'); await r.ketik('#main input[type=search]', 'nusantara'); await r.wait(1200); await r.ketik('#main input[type=search]', ' '); await r.selesai();
    await r.kata('Untuk menambah buku, tekan Tambah Buku.'); await r.klik('#add'); await r.kata('Isi judul, pengarang, penerbit, dan tahun terbit. Tanda bintang berarti wajib diisi.');
    await r.isi([['judul', 'Bumi Manusia'], ['pengarang', 'Pramoedya Ananta Toer'], ['penerbit', 'Lentera Dipantara'], ['tahunTerbit', '2005']]);
    await r.kata('Pilih kategori dan jenis koleksinya, lalu isi nomor klasifikasi bila ada.'); await r.isi([['kategoriId', '800', 1], ['jenisKoleksiId', 'Fiksi', 1], ['nomorKlasifikasi', '899.221']]);
    await r.kata('Isi juga jumlah eksemplar, sumber perolehan, harga, dan lokasi rak.'); await r.isi([['jumlah', '3'], ['sumberPerolehan', 'BOSP'], ['hargaPerolehan', '95000'], ['lokasiRak', 'Rak FIKSI']]);
    await r.kata('Setelah disimpan, nomor induk dan barcode untuk setiap eksemplar dibuat otomatis.'); await r.simpan(); await r.selesai();
    await r.kata('Halaman rincian buku langsung terbuka. Di sini Anda juga bisa menambah eksemplar baru.'); await r.tunjuk('#addCopy'); await r.selesai();
    await r.kata('Kembali ke daftar buku. Tombol mata membuka rincian, tombol pensil untuk mengubah, dan tombol merah untuk mengarsipkan.'); await r.klik('#main a|Data Buku'); await r.tunjuk('#main [data-act=view]'); await r.wait(1200); await r.tunjuk('#main [data-act=edit]'); await r.wait(1200); await r.tunjuk('#main [data-act=arsip]'); await r.selesai();
    await r.kata('Menu Data Eksemplar menampilkan setiap buku fisik, lengkap dengan rak, kondisi, dan statusnya.'); await r.menu('Data Master', 'Data Eksemplar'); await r.selesai();
    await r.kata('Tekan Ubah untuk memindahkan rak, atau mengganti kondisi buku.'); await r.klik('#main [data-copy]'); await r.wait(600); await r.isi([['lokasiRak', 'Rak A-01']]); await r.simpan(); await r.selesai();
    await r.kata('Menu Terbitan Berseri dipakai untuk majalah, tabloid, dan jurnal.'); await r.menu('Data Master', 'Terbitan Berseri'); await r.kata('Buka judulnya, lalu tekan Edisi diterima setiap kali edisi baru datang.'); await r.klik('#main table a'); await r.klik('#recv'); await r.isi([['volume', '15'], ['nomor', '1'], ['jadikanEksemplar', 'Tidak', 1]]); await r.simpan(); await r.selesai();
    await r.kata('Menu Data Kelas berisi daftar kelas pada tahun pelajaran aktif.'); await r.menu('Data Master', 'Data Kelas'); await r.kata('Tambahkan kelas dengan mengisi tingkat, nama rombel, dan wali kelas.'); await r.klik('#add'); await r.isi([['tingkat', '6'], ['namaRombel', '6B'], ['waliKelas', 'Ibu Ratna']]); await r.simpan(); await r.selesai();
    await r.kata('Sekarang Data Anggota, untuk siswa, guru, dan tenaga kependidikan.'); await r.menu('Data Master', 'Data Anggota'); await r.kata('Tambah satu anggota lewat tombol Tambah anggota.'); await r.klik('#add'); await r.isi([['nama', 'Putri Maharani'], ['nomorInduk', '2417'], ['kelasId', '6B', 1]]); await r.simpan(); await r.selesai();
    await r.kata('Bila siswanya banyak, tekan Import. Salin tabel dari Dapodik atau Excel, lalu tempel di sini.'); await r.klik('#main a|Import'); await r.pilih('#paste', 'NIS\tNama\tKelas\n2418\tRaka Aditya\t6B\n2419\tSalsa Nabila\t6B\n2420\tTegar Wibowo\t6B\n2421\tVina Oktavia\t6B'); await r.klik('#read');
    await r.kata('Cocokkan kolomnya, tekan Pratinjau, lalu Impor sekarang.'); await r.klik('#pre'); await r.wait(900); await r.klik('#go'); await r.wait(900); await r.selesai();
    await r.kata('Terakhir, Cetak Label dan Kartu.'); await r.menu('Data Master', 'Cetak Label & Kartu'); await r.kata('Isi nomor induk awal dan akhir, lalu pilih label punggung atau label barcode.'); await r.ketik('#dari', '0001/PUS/2026'); await r.ketik('#sampai', '0012/PUS/2026'); await r.klik('[data-l=punggung]'); await r.lihat('#pv'); await r.wait(1800); await r.selesai();
    await r.klik('[data-l=barcode]'); await r.lihat('#pv'); await r.kata('Label barcode bisa dibaca pemindai USB biasa. Tekan Cetak untuk mencetaknya di kertas A4 atau stiker.'); await r.cetak('#go');
    await r.kata('Untuk kartu anggota, pilih kelasnya, lalu tekan Cetak kartu.'); await r.pilih('#kk', '4A'); await r.klik('#kartu'); await r.lihat('#pv'); await r.cetak('#go');
    await tutup(r, 'Data Master', 'Data dasar sudah siap. Selanjutnya, lihat video Transaksi untuk melayani peminjaman.'); } },

  // ------------------------------------------------------------------ 3
  '03-transaksi': { suara: 1, async jalan(r) {
    const a = await nomor(r, 'Si Kancil'), c = await nomor(r, 'IPA Asyik'), telat = (await r.data('overdue.list', {}))?.items || [];
    await buka(r, 3, 'Transaksi', 'Peminjaman · Pengembalian · Buku paket · Keterlambatan · Bebas pustaka', 'Video ini membahas layanan sehari-hari: peminjaman, pengembalian, buku paket, denda, sampai surat bebas pustaka.');
    await r.kata('Buka Transaksi, lalu Peminjaman.'); await r.menu('Transaksi', 'Peminjaman'); await r.kata('Pindai kartu anggota, atau ketik namanya lalu tekan Enter.'); await r.ketik('#q', 'Putri', false); await r.wait(900); await r.ketik('#q', 'Kirana', true);
    await r.kata('Aplikasi memeriksa status anggota, sisa kuota, dan buku yang terlambat. Tekan Lanjut.'); await r.tunjuk('#pick dl'); await r.selesai(); await r.klik('#next');
    await r.kata('Pindai barcode buku satu per satu, atau ketik nomor induknya.'); await r.ketik('#code', a, true); await r.ketik('#code', c, true);
    await r.kata('Tanggal jatuh tempo dihitung otomatis dan melewati hari libur.'); await r.tunjuk('#jt'); await r.selesai(); await r.kata('Tekan Simpan peminjaman.'); await r.klik('#saveLoan'); await r.wait(700);
    await r.kata('Bukti pinjam langsung siap dicetak.'); await r.cetak('#print');
    await r.kata('Saat buku kembali, buka menu Pengembalian.'); await r.menu('Transaksi', 'Pengembalian'); await r.kata('Pindai bukunya. Data peminjam langsung muncul.'); await r.ketik('#code', telat[0]?.nomorInduk || a, true);
    await r.kata('Pilih kondisi buku saat kembali. Bila terlambat dan denda diaktifkan, dendanya dihitung otomatis.'); await r.tunjuk('#out select'); await r.selesai(); await r.kata('Tekan Proses pengembalian.'); await r.klik('#proc'); await r.wait(900); await r.selesai();
    await r.kata('Menu Buku Paket per Kelas membagikan buku pelajaran ke satu kelas sekaligus.'); await r.menu('Transaksi', 'Buku Paket per Kelas'); await r.kata('Tekan Distribusi baru, pilih kelas, cari judul bukunya, lalu tekan Bagikan.'); await r.klik('#add'); await r.pilih(D + '[name=kelasId]', '4B'); await r.ketik(D + '#picker input', 'Matematika untuk'); await r.klik(D + '#picker [data-id]'); await r.wait(900); await r.simpan();
    await r.kata('Setiap siswa tercatat dengan nomor bukunya. Saat buku ditarik, cukup pindai satu per satu di halaman ini.'); await r.wait(500); await r.selesai();
    await r.kata('Menu Pinjam ke Kelas dipakai untuk pojok baca, dengan wali kelas sebagai penanggung jawab.'); await r.menu('Transaksi', 'Pinjam ke Kelas'); await r.klik('#add'); await r.isi([['kelasId', '4A', 1], ['penanggungJawab', 'Ibu Sari'], ['tujuan', 'Pojok baca'], ['eksemplar', await nomor(r, 'Dongeng')]]); await r.simpan(); await r.selesai();
    await r.kata('Semua transaksi tersimpan di Riwayat Transaksi.'); await r.menu('Transaksi', 'Riwayat Transaksi'); await r.kata('Klik satu baris untuk melihat rinciannya. Dari sini pinjaman bisa diperpanjang, atau dibatalkan bila salah catat.'); await r.ketik('#main input[type=search]', 'Kirana'); await r.wait(900); await r.klik('#main tbody tr'); await r.selesai();
    await r.kata('Menu Keterlambatan menampilkan anggota yang belum mengembalikan buku.'); await r.menu('Transaksi', 'Keterlambatan'); await r.selesai(); await r.kata('Tab Denda belum lunas dipakai untuk melunasi atau membebaskan denda. Centang datanya, lalu tekan Tandai lunas.'); await r.klik('.tabs a|Denda'); await r.klik('[data-f]'); await r.klik('[data-cara=lunas]'); await r.wait(500); await r.klik(D + 'button[value=ok]'); await r.selesai();
    await r.kata('Menu Buku Hilang atau Rusak mencatat kewajiban peminjam.'); await r.menu('Transaksi', 'Buku Hilang/Rusak'); await r.kata('Tekan Selesaikan setelah buku diganti atau dibayar.'); await r.klik('#main [data-s]'); await r.wait(900); await r.selesai(); await r.tutupDialog();
    await r.kata('Terakhir, Bebas Pustaka untuk siswa yang lulus atau pindah.'); await r.menu('Transaksi', 'Bebas Pustaka'); await r.kata('Pilih kelas lalu tekan Periksa. Aplikasi memeriksa pinjaman dan denda setiap siswa.'); await r.pilih('#kelas', '6A'); await r.klik('#cek'); await r.wait(800); await r.selesai();
    await r.kata('Tekan Terbitkan dan cetak. Surat bernomor dibuat untuk siswa yang sudah bebas.'); await r.klik('#massal'); await r.wait(500); await r.cetak(D + 'button[value=ok]');
    await tutup(r, 'Transaksi', 'Itulah seluruh menu transaksi. Berikutnya, video Kunjungan dan Layanan.'); } },

  // ------------------------------------------------------------------ 4
  '04-kunjungan-layanan': { suara: 1, async jalan(r) {
    await buka(r, 4, 'Kunjungan & Layanan', 'Kunjungan anggota · Buku tamu · Baca di tempat', 'Di video ini Anda belajar mencatat kunjungan siswa, tamu, dan buku yang dibaca di tempat.');
    await r.kata('Buka menu Kunjungan Anggota.'); await r.menu('Kunjungan & Layanan', 'Kunjungan Anggota'); await r.kata('Pilih tujuan kunjungan, misalnya membaca.'); await r.klik('[data-t=membaca]'); await r.kata('Lalu pindai kartu anggota, atau ketik nomor induknya dan tekan Enter.'); await r.ketik('#q', '2402', true); await r.wait(500); await r.ketik('#q', '2412', true); await r.selesai();
    await r.kata('Jumlah kunjungan hari ini langsung bertambah.'); await r.tunjuk('#sum .big-num'); await r.selesai();
    await r.kata('Untuk jam literasi, tekan Kunjungan kelas. Semua siswa aktif di kelas itu tercatat sekaligus.'); await r.klik('#kelas'); await r.isi([['kelasId', '5A', 1], ['catatan', 'Gerakan literasi 15 menit']]); await r.simpan(); await r.selesai();
    await r.kata('Tombol Mode layar penuh cocok untuk laptop di pintu masuk, sehingga siswa bisa mengisi kunjungan sendiri.'); await r.klik('#kiosk'); await r.selesai(); await r.klik('#kiosk');
    await r.kata('Tombol Rekap menampilkan ringkasan kunjungan dalam rentang tanggal, dan bisa diunduh ke Excel.'); await r.klik('#main a|Rekap'); await r.wait(900); await r.jatuh(2500); await r.selesai(); await r.atas();
    await r.kata('Menu Buku Tamu untuk pengunjung dari luar, seperti orang tua siswa atau pengawas.'); await r.menu('Kunjungan & Layanan', 'Buku Tamu'); await r.klik('#add'); await r.isi([['nama', 'Bapak Hartono'], ['instansi', 'Orang tua siswa 4A'], ['keperluan', 'Menyerahkan sumbangan buku']]); await r.simpan(); await r.selesai();
    await r.kata('Menu Baca di Tempat mencatat buku yang dibaca tanpa dipinjam.'); await r.menu('Kunjungan & Layanan', 'Baca di Tempat'); await r.kata('Pindai buku dari meja baca sebelum dikembalikan ke rak. Datanya masuk ke laporan pemanfaatan koleksi.'); await r.ketik('#code', await nomor(r, 'Tata Surya'), true); await r.wait(500); await r.ketik('#code', await nomor(r, 'Nusantara'), true);
    await tutup(r, 'Kunjungan & Layanan', 'Pencatatan kunjungan selesai. Lanjutkan ke video Inventaris dan Pengadaan.'); } },

  // ------------------------------------------------------------------ 5
  '05-inventaris-pengadaan': { suara: 1, async jalan(r) {
    const rak = [await nomor(r, 'Si Kancil'), await nomor(r, 'Si Kancil', 1), await nomor(r, 'Laskar')];
    await buka(r, 5, 'Inventaris & Pengadaan', 'Usulan · Pengadaan · Penerimaan · Stock opname · Perawatan · Penghapusan', 'Video ini membahas perjalanan buku, dari usulan, pembelian, pemeriksaan rak, sampai penghapusan.');
    await r.kata('Mulai dari Usulan Buku. Catat judul yang diusulkan guru atau siswa.'); await r.menu('Inventaris dan Pengadaan', 'Usulan Buku'); await r.klik('#add'); await r.isi([['judul', 'Ensiklopedia Tumbuhan Obat'], ['pengusul', 'Ibu Sari Wulandari'], ['alasan', 'Bahan pelajaran IPA kelas 5']]); await r.simpan(); await r.selesai();
    await r.kata('Tekan Setujui pada usulan yang diterima.'); await r.klik('#main [data-act=disetujui]'); await r.wait(500); if (await r.ev?.(`return !!document.querySelector('dialog[open]')`)) await r.simpan(); await r.selesai(); await r.kata('Usulan yang disetujui bisa langsung dibuatkan pengadaan lewat tombol ini.'); await r.tunjuk('#toPgd'); await r.selesai();
    await r.kata('Menu Pengadaan Buku mencatat pembelian dan hibah.'); await r.menu('Inventaris dan Pengadaan', 'Pengadaan Buku'); await r.kata('Tekan Pengadaan, isi sumber dana dan penyedia, lalu cari judul bukunya.'); await r.klik('#add'); await r.isi([['sumberDana', 'BOSP 2026'], ['penyedia', 'Toko Buku Cerdas']]); await r.ketik(D + '#picker input', 'Laskar'); await r.klik(D + '#picker [data-id]');
    await r.kata('Isi jumlah dan harga satuannya, lalu simpan.'); await r.ketik(D + '[data-q]', '5'); await r.ketik(D + '[data-h]', '85000'); await r.simpan(); await r.wait(700); await r.selesai();
    await r.kata('Saat buku datang, buka pengadaan ini dan tekan Terima buku.'); await r.klik('#recv'); await r.kata('Periksa jumlah dan kondisinya. Eksemplar baru dan nomor induknya dibuat otomatis.'); await r.isi([['nomorReferensi', 'BAST-12/2026'], ['lokasiRak', 'Rak FIKSI']]); await r.simpan(); await r.selesai();
    await r.kata('Menu Penerimaan Buku menampilkan riwayat semua buku yang sudah diterima.'); await r.menu('Inventaris dan Pengadaan', 'Penerimaan Buku'); await r.selesai();
    await r.kata('Menu Stock Opname mencocokkan buku di rak dengan data aplikasi.'); await r.menu('Inventaris dan Pengadaan', 'Stock Opname'); await r.kata('Mulai sesi baru, lalu pindai semua buku yang ada di rak.'); await r.klik('#add'); await r.isi([['nama', 'Stock opname akhir semester'], ['pemeriksa', 'Sri Wahyuni']]); await r.simpan(); await r.wait(800); for (const x of rak) { await r.ketik('#code', x, true); await r.wait(300); }
    await r.kata('Hasil pemeriksaan bertambah setiap kali Anda memindai. Setelah semua rak selesai, tekan Selesaikan sesi. Buku yang tidak terpindai ditandai tidak ditemukan.'); await r.tunjuk('#stats'); await r.wait(1200); await r.tunjuk('#finish'); await r.selesai();
    await r.kata('Menu Kondisi dan Perawatan mencatat perbaikan buku dan jadwal perawatan.'); await r.menu('Inventaris dan Pengadaan', 'Kondisi & Perawatan'); await r.klik('#add'); await r.isi([['jenisTindakan', 'Penyampulan', 1], ['lokasi', 'Rak FIKSI'], ['uraian', 'Sampul plastik untuk buku baru']]); await r.simpan(); await r.selesai();
    await r.kata('Terakhir, Usulan Penghapusan untuk buku yang rusak berat atau hilang.'); await r.menu('Inventaris dan Pengadaan', 'Usulan Penghapusan'); await r.kata('Daftarnya bisa dicetak untuk diajukan ke kepala sekolah. Setelah ada persetujuan resmi, catat persetujuannya di sini.'); await r.cetak('#print', 4500);
    await tutup(r, 'Inventaris & Pengadaan', 'Alur koleksi sudah lengkap. Lanjutkan ke video Program dan Kegiatan.'); } },

  // ------------------------------------------------------------------ 6
  '06-program-kegiatan': { suara: 1, async jalan(r) {
    await buka(r, 6, 'Program & Kegiatan', 'Program kerja · Kegiatan literasi · Dokumentasi · Evaluasi · Peringkat pembaca', 'Di video ini Anda menyusun program kerja, mencatat kegiatan literasi, dan memilih pembaca terbaik.');
    await r.kata('Buka Program Kerja, lalu tekan tombol tambah program.'); await r.menu('Program dan Kegiatan', 'Program Kerja'); await r.klik('#add'); await r.kata('Isi nama program, periode, penanggung jawab, dan targetnya.'); await r.isi([['nama', 'Pojok Baca Setiap Kelas'], ['periodeMulai', '2027-01-04', 1], ['periodeSelesai', '2027-06-30', 1], ['penanggungJawab', 'Sri Wahyuni, S.Pd.'], ['target', 'Semua kelas memiliki pojok baca']]); await r.simpan(); await r.selesai();
    await r.kata('Daftar program bisa diunduh ke Word, diarsipkan, atau dicetak.'); await r.cetak('[data-print]');
    await r.kata('Menu Kegiatan Literasi mencatat setiap kegiatan.'); await r.menu('Program dan Kegiatan', 'Kegiatan Literasi'); await r.kata('Pilih jenisnya, isi tanggal, sasaran, dan jumlah peserta.'); await r.klik('#add'); await r.isi([['nama', 'Lomba Bercerita Akhir Semester'], ['jenis', 'Lomba literasi', 1], ['status', 'Terlaksana', 1], ['sasaran', 'Siswa kelas 4 sampai 6'], ['jumlahPeserta', '24']]); await r.simpan(); await r.selesai();
    await r.kata('Foto dan berkas kegiatan disimpan di Dokumentasi Kegiatan.'); await r.menu('Program dan Kegiatan', 'Dokumentasi Kegiatan'); await r.kata('Tekan Unggah, pilih kegiatannya, lalu pilih foto. Berkas tersimpan di Google Drive sekolah.'); await r.klik('#add'); await r.pilih(D + '[name=refId]', 'Memba'); await r.tunjuk(D + '[name=berkas]'); await r.selesai(); await r.tutupDialog();
    await r.kata('Menu Evaluasi dan Tindak Lanjut membandingkan target dengan hasil.'); await r.menu('Program dan Kegiatan', 'Evaluasi dan Tindak Lanjut'); await r.klik('#add'); await r.isi([['periode', 'Semester Ganjil 2026/2027'], ['indikator', 'Jumlah kunjungan per bulan'], ['target', '100 kunjungan'], ['realisasi', '111 kunjungan'], ['capaian', 'Tercapai']]); await r.simpan(); await r.selesai();
    await r.kata('Terakhir, Peringkat Pembaca.'); await r.menu('Program dan Kegiatan', 'Peringkat Pembaca'); await r.kata('Pilih periodenya, misalnya semester ini. Peringkat dihitung dari buku yang dipinjam atau dari kunjungan.'); await r.klik('[data-p=sem]'); await r.wait(700); await r.gulir(330); await r.selesai();
    await r.kata('Tekan Cetak sertifikat untuk memberi penghargaan kepada siswa.'); await r.klik('#cert'); await r.wait(900); await r.cetak(D + '[type=submit]', 4500);
    await tutup(r, 'Program & Kegiatan', 'Selesai. Berikutnya, video Sarana dan Tenaga.'); } },

  // ------------------------------------------------------------------ 7
  '07-sarana-tenaga': { suara: 1, async jalan(r) {
    await buka(r, 7, 'Sarana & Tenaga', 'Sarana-prasarana · Petugas · Pelatihan · Jurnal harian · Kerja sama', 'Video ini membahas pendataan ruang dan perabot, petugas, jurnal harian, serta kerja sama perpustakaan.');
    await r.kata('Buka Sarana-Prasarana untuk mendata rak, meja, komputer, dan perlengkapan lain.'); await r.menu('Sarana dan Tenaga', 'Sarana-Prasarana'); await r.klik('#add'); await r.isi([['nama', 'Karpet baca'], ['kategori', 'Meja', 1], ['jumlah', '2'], ['lokasi', 'Ruang baca']]); await r.simpan(); await r.selesai();
    await r.kata('Menu Data Petugas berisi kepala perpustakaan, pustakawan, dan petugas layanan.'); await r.menu('Sarana dan Tenaga', 'Data Petugas'); await r.klik('#add'); await r.isi([['nama', 'Bapak Rudi Hermawan'], ['jabatan', 'Layanan sirkulasi'], ['statusPenugasan', 'Guru dengan tugas', 1]]); await r.simpan(); await r.selesai();
    await r.kata('Data ini untuk laporan. Akun login petugas dibuat di menu Kelola Pengguna.'); await r.selesai();
    await r.kata('Menu Pelatihan mencatat pengembangan tenaga perpustakaan. Sertifikatnya bisa ikut diunggah.'); await r.menu('Sarana dan Tenaga', 'Pelatihan'); await r.klik('#add'); await r.isi([['tenagaId', 'Dewi', 1], ['tanggal', '2026-12-10', 1], ['namaPelatihan', 'Pengolahan Koleksi Digital'], ['penyelenggara', 'Dinas Perpustakaan Daerah']]); await r.simpan(); await r.selesai();
    await r.kata('Menu Jurnal Harian diisi setiap selesai bertugas.'); await r.menu('Sarana dan Tenaga', 'Jurnal Harian'); await r.kata('Tekan Isi otomatis dari aktivitas. Aplikasi menyusun isinya dari transaksi hari ini, dan Anda tinggal memeriksanya.'); await r.klik('#auto'); await r.wait(700); await r.simpan(); await r.wait(900); await r.selesai(); await r.kata('Hilangkan centang pada baris yang tidak perlu, lalu tekan Simpan ke jurnal.'); await r.wait(1500); await r.simpan(); await r.selesai();
    await r.kata('Tab Rekap bulanan merangkum jurnal selama satu bulan.'); await r.klik('#main [data-t=rekap]'); await r.wait(700); await r.selesai();
    await r.kata('Menu Kerja Sama mencatat mitra, misalnya perpustakaan daerah atau komite sekolah.'); await r.menu('Sarana dan Tenaga', 'Kerja Sama'); await r.klik('#add'); await r.isi([['mitra', 'Taman Baca Desa Melati'], ['bentuk', 'Pertukaran buku bacaan'], ['status', 'Aktif', 1]]); await r.simpan();
    await tutup(r, 'Sarana & Tenaga', 'Selesai. Lanjutkan ke video Akreditasi.'); } },

  // ------------------------------------------------------------------ 8
  '08-akreditasi': { suara: 1, async jalan(r) {
    await buka(r, 8, 'Akreditasi', 'Dokumen kelembagaan · Bukti akreditasi · Cek pemenuhan standar', 'Di video ini Anda menyiapkan dokumen dan bukti fisik untuk akreditasi perpustakaan.');
    await r.kata('Menu Dokumen Kelembagaan menyimpan SK, struktur organisasi, tata tertib, dan dokumen lainnya.'); await r.menu('Akreditasi', 'Dokumen Kelembagaan'); await r.kata('Tekan tambah dokumen, pilih jenisnya, isi judul dan nomornya, lalu unggah berkasnya bila ada.'); await r.klik('#add'); await r.isi([['jenis', 'Tata tertib', 1], ['judul', 'Tata Tertib Ruang Baca'], ['nomor', '421/015/2026'], ['tanggal', '2026-07-15', 1]]); await r.tunjuk(D + '[name=berkas]'); await r.simpan(); await r.selesai();
    await r.kata('Menu Bukti Akreditasi mengelompokkan bukti menurut komponen penilaian.'); await r.menu('Akreditasi', 'Bukti Akreditasi'); await r.gulir(420); await r.selesai(); await r.kata('Tekan tombol Bukti pada indikatornya, lalu pilih laporan aplikasi, berkas, foto, atau catatan.'); await r.klik('#main [data-add]'); await r.isi([['jenisBukti', 'Laporan aplikasi', 1], ['referensi', 'Laporan Inventaris 2026']]); await r.simpan(); await r.selesai();
    await r.kata('Centang pilihan ini untuk melihat indikator yang buktinya belum ada.'); await r.klik('#belum'); await r.wait(900); await r.selesai();
    await r.kata('Menu Cek Pemenuhan Standar membandingkan data perpustakaan dengan ambang standar.'); await r.menu('Akreditasi', 'Cek Pemenuhan Standar'); await r.kata('Nilainya dihitung dari data aplikasi. Ambang batasnya bisa diatur sesuai ketentuan yang berlaku untuk sekolah Anda.'); await r.jatuh(5000); await r.selesai(); await r.atas();
    await r.kata('Hasilnya bisa dicetak sebagai bahan persiapan. Penilaian akreditasi tetap dilakukan oleh lembaga yang berwenang.'); await r.cetak('[data-print]', 4500);
    await tutup(r, 'Akreditasi', 'Bahan akreditasi kini terkumpul di satu tempat. Berikutnya, video Pusat Laporan.'); } },

  // ------------------------------------------------------------------ 9
  '09-pusat-laporan': { suara: 1, async jalan(r) {
    await buka(r, 9, 'Pusat Laporan', 'Inventaris · Pelayanan · Kegiatan · Pengelolaan · Bulanan dan semester · Ekspor · Arsip', 'Video ini menunjukkan cara membuat, mencetak, dan mengarsipkan laporan perpustakaan.');
    await r.kata('Buka Laporan Inventaris.'); await r.menu('Pusat Laporan', 'Laporan Inventaris'); await r.kata('Pilih periodenya, misalnya tahun ini atau semester ini.'); await r.klik('[data-p=sem]'); await r.kata('Laporan ini berisi jumlah koleksi, kondisi buku, serta buku masuk, rusak, dan hilang.'); await r.jatuh(4500); await r.selesai(); await r.atas();
    await r.kata('Semua laporan punya tombol yang sama: unduh Word, arsipkan, dan cetak atau simpan sebagai PDF. Sebagian juga bisa diunduh ke Excel.'); await r.tunjuk('[data-word]'); await r.wait(900); await r.tunjuk('[data-archive]'); await r.wait(900); await r.cetak('[data-print]', 4500);
    await r.kata('Laporan Pelayanan merangkum peminjaman, denda, kunjungan, buku terpopuler, dan peminjam teraktif.'); await r.menu('Pusat Laporan', 'Laporan Pelayanan'); await r.jatuh(5000); await r.selesai();
    await r.kata('Laporan Kegiatan merangkum kegiatan literasi dan pemanfaatan perpustakaan.'); await r.menu('Pusat Laporan', 'Laporan Kegiatan'); await r.jatuh(3500); await r.selesai();
    await r.kata('Pada Laporan Pengelolaan, centang bagian yang ingin dicetak, misalnya profil, petugas, dan program kerja.'); await r.menu('Pusat Laporan', 'Laporan Pengelolaan'); await r.lihat('#main h2|Bagian yang dicetak'); await r.klik('[data-b=jurnal]'); await r.selesai();
    await r.kata('Laporan Bulanan dan Semester adalah laporan rutin untuk kepala sekolah.'); await r.menu('Pusat Laporan', 'Laporan Bulanan & Semester'); await r.kata('Pilih jenis dan bulannya. Angkanya terisi otomatis.'); await r.tunjuk('#jenis'); await r.wait(700); await r.tunjuk('#bulan'); await r.selesai(); await r.kata('Di bagian narasi, tulis ringkasan, kendala, evaluasi, dan rencana.'); await r.ketik('[data-n=kendala]', 'Beberapa buku terlambat dikembalikan.'); await r.ketik('[data-n=rencana]', 'Mengirim pengingat ke wali kelas setiap Jumat.'); await r.selesai();
    await r.kata('Tekan Arsipkan agar isinya tersimpan dan tidak berubah lagi, lalu cetak.'); await r.klik('[data-archive]'); await r.wait(700); if (await r.ev?.(`return !!document.querySelector('dialog[open]')`)) await r.simpan(); await r.selesai(); await r.cetak('[data-print]', 5000);
    await r.kata('Ekspor Pendataan membantu mengisi pendataan perpustakaan, termasuk IPLM.'); await r.menu('Pusat Laporan', 'Ekspor Pendataan / IPLM'); await r.kata('Pilih data yang dibutuhkan, lalu unduh. Unggahannya tetap dilakukan sendiri di situs pendataan.'); await r.jatuh(3500); await r.selesai(); await r.atas();
    await r.kata('Semua laporan yang diarsipkan bisa dibuka dan dicetak ulang di Arsip Laporan.'); await r.menu('Pusat Laporan', 'Arsip Laporan'); await r.klik('#main [data-view]'); await r.wait(1500);
    await tutup(r, 'Pusat Laporan', 'Laporan perpustakaan siap diserahkan. Video terakhir membahas Pengaturan.'); } },

  // ------------------------------------------------------------------ 10
  '10-pengaturan': { suara: 1, async jalan(r) {
    await buka(r, 10, 'Pengaturan', 'Profil dan aturan · Tahun pelajaran · Hari libur · Cetak · Backup · Akun', 'Video terakhir ini untuk admin. Isinya cara mengatur profil sekolah, aturan peminjaman, cadangan data, dan akun petugas.');
    await r.kata('Buka Profil dan Aturan. Isi data sekolah, kepala sekolah, dan perpustakaan.'); await r.menu('Pengaturan', 'Profil & Aturan'); await r.wait(700); await r.kata('Di bagian bawah, atur lama pinjam, batas jumlah buku, dan denda. Denda bisa diaktifkan atau dimatikan.'); await r.lihat('#main h2|Aturan peminjaman'); await r.tunjuk('[name=lamaPinjamHari]'); await r.wait(900); await r.tunjuk('[name=dendaAktif]'); await r.selesai(); await r.kata('Tekan Simpan pengaturan.'); await r.klik('#main button|Simpan pengaturan'); await r.selesai();
    await r.kata('Menu Tahun Pelajaran menentukan tahun dan semester yang aktif.'); await r.menu('Pengaturan', 'Tahun Pelajaran'); await r.kata('Tambahkan tahun baru setiap awal tahun pelajaran, lalu jadikan aktif.'); await r.tunjuk('#add'); await r.wait(900); await r.tunjuk('[data-active]'); await r.selesai();
    await r.kata('Menu Kalender Hari Libur dipakai untuk menghitung jatuh tempo dan denda.'); await r.menu('Pengaturan', 'Kalender Hari Libur'); await r.kata('Impor libur nasional, lalu tambahkan libur sekolah Anda.'); await r.tunjuk('#imp'); await r.klik('#add'); await r.isi([['tanggal', '2027-01-04', 1], ['sampai', '2027-01-06', 1], ['keterangan', 'Libur awal semester']]); await r.simpan(); await r.selesai();
    await r.kata('Menu Pengaturan Cetak mengatur kertas, kop surat, tanda tangan, dan nomor dokumen.'); await r.menu('Pengaturan', 'Pengaturan Cetak'); await r.kata('Hasilnya langsung terlihat di pratinjau.'); await r.lihat('#main h2|Pratinjau'); await r.selesai();
    await r.kata('Menu Backup dan Pemulihan membuat salinan data di Google Drive sekolah.'); await r.menu('Pengaturan', 'Backup dan Pemulihan'); await r.kata('Aktifkan backup mingguan, atau tekan Backup sekarang kapan saja.'); await r.tunjuk('#sched'); await r.wait(700); await r.klik('#now'); await r.wait(700); await r.selesai(); await r.kata('Tombol Pulihkan mengembalikan data ke keadaan saat backup itu dibuat. Gunakan hanya bila benar-benar diperlukan.'); await r.tunjuk('#main [data-restore]'); await r.selesai();
    await r.kata('Menu Tutup Buku Tahunan memindahkan transaksi tahun lama ke arsip, supaya aplikasi tetap cepat.'); await r.menu('Pengaturan', 'Tutup Buku Tahunan'); await r.kata('Tekan Pratinjau untuk melihat data yang akan dipindahkan. Cetak dulu laporan tahun itu sebelum menutup buku.'); await r.klik('#main [data-preview]'); await r.wait(900); await r.gulir(300); await r.selesai();
    await r.kata('Di Akun Saya, Anda bisa mengganti password dan keluar dari perangkat lain.'); await r.menu('Pengaturan', 'Akun Saya'); await r.tunjuk('#pwNew'); await r.selesai();
    await r.kata('Kelola Pengguna dipakai untuk membuat akun petugas.'); await r.menu('Pengaturan', 'Kelola Pengguna'); await r.kata('Isi nama dan username, lalu tekan Buat akun. Bila petugas lupa password, tekan Reset password.'); await r.ketik('#main [name=nama]', 'Rudi Hermawan'); await r.ketik('#main [name=username]', 'rudi'); await r.tunjuk('#main button|Buat akun'); await r.wait(700); await r.tunjuk('#main [data-act=reset]'); await r.selesai();
    await r.kata('Terakhir, Pembaruan Aplikasi. Menu ini memeriksa versi server sekolah dan menampilkan langkah memperbaruinya.'); await r.menu('Pengaturan', 'Pembaruan Aplikasi'); await r.wait(900); await r.gulir(350); await r.selesai();
    await tutup(r, 'Pengaturan', 'Semua menu sudah dibahas. Bila ada kendala, hubungi kami lewat WhatsApp di halaman panduan. Selamat mengelola perpustakaan.'); } },
};

// ------------------------------------------------------------------ Iklan: tanpa teks dan tanpa suara
async function iklan(r) {
  const P = r.hp ? 1.15 : 1, jeda = (ms) => r.wait(ms * P);
  await jeda(1500); await r.klik('form [type=submit]'); await jeda(1500); await r.muat(); await jeda(2200);
  await r.jatuh(r.hp ? 9000 : 6500); await jeda(1000); await r.atas(); await jeda(500);
  // Tambah buku
  await r.menu('Data Master', 'Data Buku'); await jeda(1500); await r.klik('#add'); await jeda(900);
  await r.isi([['judul', 'Bumi Manusia'], ['pengarang', 'Pramoedya Ananta Toer'], ['penerbit', 'Lentera Dipantara'], ['tahunTerbit', '2005'], ['kategoriId', '800', 1], ['jenisKoleksiId', 'Fiksi', 1], ['nomorKlasifikasi', '899.221'], ['jumlah', '3'], ['sumberPerolehan', 'BOSP'], ['hargaPerolehan', '95000'], ['lokasiRak', 'Rak FIKSI']]);
  await jeda(700); await r.simpan(); await jeda(2800); await r.gulir(300); await jeda(1500);
  // Label barcode
  await r.menu('Data Master', 'Cetak Label & Kartu'); await jeda(900); await r.ketik('#dari', '0001/PUS/2026'); await r.ketik('#sampai', '0015/PUS/2026'); await r.klik('[data-l=punggung]'); await r.lihat('#pv'); await jeda(2200); await r.klik('[data-l=barcode]'); await r.lihat('#pv'); await jeda(1500); await r.cetak('#go', 4000);
  // Anggota: impor dari Excel, kartu
  await r.menu('Data Master', 'Data Anggota'); await jeda(1500); await r.klik('#main a|Import'); await jeda(700); await r.pilih('#paste', 'NIS\tNama\tKelas\n2417\tPutri Maharani\t6A\n2418\tRaka Aditya\t6A\n2419\tSalsa Nabila\t6A\n2420\tTegar Wibowo\t6A\n2421\tVina Oktavia\t6A'); await jeda(1200); await r.klik('#read'); await jeda(1200); await r.klik('#pre'); await jeda(1500); await r.klik('#go'); await jeda(2000);
  await r.klik('#main a|Cetak kartu'); await jeda(800); await r.pilih('#kk', '6A'); await r.klik('#kartu'); await r.lihat('#pv'); await jeda(1200); await r.cetak('#go', 4000);
  // Pinjam
  const a = await nomor(r, 'Laskar'), c = await nomor(r, 'Tata Surya'), telat = (await r.data('overdue.list', {}))?.items || [];
  await r.menu('Transaksi', 'Peminjaman'); await jeda(1000); await r.ketik('#q', 'Raka', true); await jeda(1800); await r.klik('#next'); await jeda(700); await r.ketik('#code', a, true); await jeda(500); await r.ketik('#code', c, true); await jeda(900); await r.tunjuk('#jt'); await jeda(1200); await r.klik('#saveLoan'); await jeda(1800); await r.cetak('#print', 4000);
  // Kembali + denda
  await r.menu('Transaksi', 'Keterlambatan'); await jeda(2500); await r.menu('Transaksi', 'Pengembalian'); await jeda(700); await r.ketik('#code', telat[0]?.nomorInduk || a, true); await jeda(2000); await r.tunjuk('#out select'); await jeda(900); await r.klik('#proc'); await jeda(2500);
  await r.menu('Transaksi', 'Buku Paket per Kelas'); await jeda(900); await r.klik('#add'); await jeda(500); await r.pilih(D + '[name=kelasId]', '4B'); await r.ketik(D + '#picker input', 'Matematika untuk'); await r.klik(D + '#picker [data-id]'); await jeda(1500); await r.simpan(); await jeda(2800);
  // Kunjungan
  await r.menu('Kunjungan & Layanan', 'Kunjungan Anggota'); await jeda(900); await r.klik('[data-t=membaca]'); await r.ketik('#q', '2402', true); await jeda(900); await r.ketik('#q', '2412', true); await jeda(1000); await r.klik('#kelas'); await jeda(500); await r.isi([['kelasId', '5A', 1], ['catatan', 'Gerakan literasi 15 menit']]); await r.simpan(); await jeda(2000);
  // Stock opname
  const rak = [await nomor(r, 'Si Kancil'), await nomor(r, 'Si Kancil', 1), await nomor(r, 'Pahlawan')];
  await r.menu('Inventaris dan Pengadaan', 'Stock Opname'); await jeda(1000); await r.klik('#add'); await jeda(500); await r.isi([['nama', 'Stock opname akhir semester'], ['pemeriksa', 'Sri Wahyuni']]); await r.simpan(); await jeda(1200); for (const x of rak) { await r.ketik('#code', x, true); await jeda(700); } await r.lihat('#stats', 'center'); await jeda(1500);
  // Menu lain sekilas
  await r.menu('Program dan Kegiatan', 'Kegiatan Literasi'); await jeda(1300); await r.gulir(r.hp ? 450 : 350, 1200); await jeda(1000);
  await r.menu('Program dan Kegiatan', 'Dokumentasi Kegiatan'); await jeda(2500);
  await r.menu('Program dan Kegiatan', 'Peringkat Pembaca'); await jeda(1500); await r.klik('#cert'); await r.wait(900); await r.cetak(D + '[type=submit]', 4500);
  await r.menu('Sarana dan Tenaga', 'Sarana-Prasarana'); await jeda(2200);
  await r.menu('Akreditasi', 'Cek Pemenuhan Standar'); await jeda(1300); await r.jatuh(r.hp ? 5500 : 4000); await jeda(700);
  // Laporan
  await r.menu('Pusat Laporan', 'Laporan Pelayanan'); await jeda(1300); await r.jatuh(r.hp ? 8000 : 5500); await jeda(700); await r.atas();
  await r.menu('Pusat Laporan', 'Laporan Bulanan & Semester'); await jeda(1800); await r.ketik('[data-n=ringkasan]', 'Layanan berjalan lancar dan kunjungan siswa meningkat.'); await jeda(800); await r.atas(); await r.cetak('[data-print]', 7000);
  await r.menu('Pengaturan', 'Backup dan Pemulihan'); await jeda(1200); await r.klik('#now'); await jeda(2500);
  await r.menu('Dashboard'); await jeda(1200); await r.jatuh(r.hp ? 7000 : 4500); await jeda(800); await r.atas(); await jeda(2000);
}
SKENARIO['iklan-youtube'] = { mulai: '#/login', jalan: iklan };
SKENARIO['iklan-hp'] = { hp: 1, mulai: '#/login', jalan: iklan };
