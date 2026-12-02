# PRODUCT REQUIREMENTS DOCUMENT (PRD)

# Aplikasi Manajemen Perpustakaan Sekolah

**Versi:** 1.1\
**Status:** Draft spesifikasi pengembangan (revisi fitur pelengkap)\
**Target jenjang:** SD/MI, SMP/MTs, SMA/MA/SMK\
**Model penggunaan:** Multi-sekolah (multi-tenant)\
**Pengguna operasional:** Petugas perpustakaan\
**Teknologi utama:** Frontend berbasis GitHub, Cloudflare Pages,
Cloudflare Worker sebagai API proxy, Google Apps Script, dan Google
Sheets.

------------------------------------------------------------------------

## Riwayat Revisi

  -----------------------------------------------------------------------
  Versi     Perubahan
  --------- -------------------------------------------------------------
  1.0       Spesifikasi awal.

  1.1       (a) **Model distribusi** mengikuti implementasi fondasi: setiap
            sekolah memakai salinan template spreadsheet berisi
            `Code.gs` dan men-deploy Web App sendiri; penyedia mengelola
            hak pakai melalui **Pusat Lisensi** dan panel super admin
            (lihat `docs/ARSITEKTUR.md`). Ketentuan Master Spreadsheet
            dan Cloudflare Worker pada bagian 2, 7.1, dan 8 dibaca
            dengan penyesuaian tersebut.
            (b) **Fitur pelengkap** hasil kajian standar perpustakaan
            sekolah, instrumen akreditasi Perpusnas, dan aplikasi
            sejenis (SLiMS, INLISLite): bagian 5.21--5.39, tambahan
            laporan di bagian 6, sheet baru di 7.1, dan pembagian ke
            tahapan pada bagian 13.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 1. Ringkasan Produk

Aplikasi Manajemen Perpustakaan Sekolah adalah aplikasi web untuk
membantu petugas perpustakaan mengelola administrasi, koleksi buku,
anggota, peminjaman, pengembalian, kunjungan, kegiatan literasi, serta
menyiapkan laporan dan bukti administrasi untuk kebutuhan pemeriksaan
internal sekolah, pengawas/pembina perpustakaan, dan pemeriksaan terkait
inventaris atau pengadaan.

Aplikasi digunakan oleh banyak sekolah melalui satu aplikasi yang sama.
Setiap sekolah memiliki ruang data (tenant) dan database Google Sheets
sendiri. Petugas hanya dapat mengakses data sekolah tempat akun tersebut
terdaftar.

Aplikasi bukan sistem katalog publik atau aplikasi peminjaman mandiri
siswa pada versi pertama. Siswa dan guru dicatat sebagai anggota
perpustakaan, tetapi tidak memiliki akun untuk masuk ke aplikasi.
Seluruh transaksi dicatat oleh petugas.

### 1.1 Tujuan

1.  Memusatkan administrasi perpustakaan sekolah dalam satu aplikasi.
2.  Menjaga data koleksi dan eksemplar buku tetap tertata.
3.  Memudahkan pencatatan peminjaman, pengembalian, dan kunjungan.
4.  Menyediakan laporan inventaris, pelayanan, kegiatan, dan evaluasi.
5.  Memudahkan petugas menyiapkan dokumen pendukung pemeriksaan.
6.  Mengurangi pekerjaan rekapitulasi manual melalui laporan otomatis.
7.  Menyediakan aplikasi yang dapat digunakan banyak sekolah dengan
    pemisahan data.

### 1.2 Batasan klaim

Aplikasi membantu menyiapkan catatan dan laporan administrasi
perpustakaan. Aplikasi **tidak** menyatakan bahwa semua hasil cetaknya
otomatis memenuhi seluruh format pemeriksaan BPK, format aset pemerintah
daerah, SPJ BOSP, atau instrumen akreditasi tertentu. Format akhir perlu
disesuaikan dengan kebijakan sekolah, dinas, dan pemeriksa yang
berwenang.

------------------------------------------------------------------------

## 2. Keputusan Produk dan Asumsi

  -----------------------------------------------------------------------
  Aspek                               Keputusan
  ----------------------------------- -----------------------------------
  Model                               Multi-sekolah

  Jenjang                             SD, SMP, SMA/SMK dan sederajat

  Pengguna operasional                Petugas perpustakaan

  Akun siswa/guru                     Tidak tersedia pada versi pertama

  Pengelolaan anggota                 Dilakukan petugas

  Peminjaman                          Dicatat oleh petugas

  Frontend                            HTML, CSS, JavaScript (atau
                                      framework frontend yang dipilih
                                      saat implementasi)

  Source code frontend                GitHub

  Hosting frontend                    Cloudflare Pages dengan deployment
                                      otomatis dari GitHub

  API proxy                           Cloudflare Worker

  Backend                             Google Apps Script Web App

  Database                            Google Sheets, satu spreadsheet
                                      database per sekolah

  File pendukung                      Google Drive, dengan pengaturan
                                      akses privat

  Ekspor                              PDF dan Excel/CSV sesuai jenis
                                      laporan
  -----------------------------------------------------------------------

### 2.1 Prinsip desain

-   Sederhana dan mudah digunakan oleh petugas dengan kemampuan
    teknologi yang beragam.
-   Antarmuka responsif untuk desktop, tablet, dan ponsel.
-   Mengutamakan kecepatan pencatatan transaksi.
-   Istilah dan kolom dapat dikonfigurasi sesuai jenjang sekolah.
-   Data antar-sekolah harus terisolasi.
-   Semua perubahan penting memiliki jejak aktivitas.
-   Laporan harus dapat difilter menurut periode dan tahun pelajaran.

------------------------------------------------------------------------

## 3. Pengguna dan Hak Akses

### 3.1 Petugas Perpustakaan

Petugas merupakan pengguna utama aplikasi.

Hak akses: - Masuk dan keluar dari aplikasi. - Melihat dashboard
sekolahnya. - Mengelola data buku, eksemplar, kategori, dan anggota. -
Mencatat peminjaman dan pengembalian. - Mencatat kunjungan. - Mencatat
pengadaan, penerimaan, kondisi, dan stock opname koleksi. - Mengelola
program kerja dan kegiatan literasi. - Mengisi data sarana-prasarana dan
tenaga perpustakaan. - Membuat, melihat, mencetak, dan mengunduh
laporan. - Mengelola pengaturan operasional yang diizinkan. - Melihat
riwayat aktivitas yang relevan.

### 3.2 Pengelola Platform (operasional internal)

Peran ini bukan pengguna operasional perpustakaan. Jika diperlukan untuk
mengelola layanan multi-sekolah, pengelola platform dapat: -
Mendaftarkan sekolah/tenant. - Mengaktifkan atau menonaktifkan akses
sekolah. - Membuat atau menghubungkan database sekolah. - Mengatur masa
aktif atau paket layanan jika kelak diberlakukan. - Melihat status
teknis tenant tanpa membuka data transaksi secara default.

Akses pengelola platform terhadap isi data sekolah harus dibatasi,
dicatat, dan hanya dilakukan jika diperlukan untuk dukungan teknis
dengan kewenangan yang sah.

### 3.3 Ketentuan akun

-   Satu akun petugas terhubung ke satu sekolah pada versi pertama.
-   Akun dibuat atau diundang melalui proses administrasi platform.
-   Tidak ada pendaftaran publik bebas.
-   Password tidak boleh disimpan dalam bentuk teks biasa.
-   Sediakan fitur ubah password dan reset password.
-   Sediakan logout dan kedaluwarsa sesi.
-   Jika kelak satu sekolah memiliki beberapa petugas, sistem dapat
    mendukung beberapa akun dalam satu tenant.

------------------------------------------------------------------------

## 4. Struktur Navigasi dan Menu

Item bertanda (1.1) adalah tambahan revisi 1.1.

1.  Dashboard
2.  Data Master
    -   Data Buku
    -   Data Eksemplar
    -   Terbitan Berseri (1.1)
    -   Kategori, Klasifikasi, dan Jenis Koleksi (1.1: jenis koleksi)
    -   Data Anggota (1.1: import format Dapodik)
    -   Data Kelas
    -   Cetak Label dan Kartu (1.1)
3.  Transaksi
    -   Peminjaman (1.1: perpanjangan)
    -   Pengembalian
    -   Distribusi Buku Paket per Kelas (1.1)
    -   Peminjaman ke Kelas / Pojok Baca (1.1)
    -   Riwayat Transaksi
    -   Keterlambatan
    -   Buku Hilang/Rusak
    -   Surat Bebas Pustaka (1.1)
4.  Kunjungan dan Layanan
    -   Kunjungan Anggota
    -   Buku Tamu (1.1)
    -   Baca di Tempat (1.1)
5.  Inventaris dan Pengadaan
    -   Usulan Buku (1.1)
    -   Pengadaan Buku
    -   Penerimaan Buku
    -   Stock Opname
    -   Kondisi dan Perawatan Koleksi (1.1: perawatan/pelestarian)
    -   Penghapusan/Usulan Penghapusan
6.  Program dan Kegiatan
    -   Program Kerja
    -   Kegiatan Literasi
    -   Dokumentasi Kegiatan
    -   Evaluasi dan Tindak Lanjut
    -   Peringkat Pembaca dan Kelas (1.1)
7.  Sarana dan Tenaga
    -   Sarana-Prasarana
    -   Data Petugas
    -   Pelatihan/Pengembangan Kompetensi
    -   Jurnal Harian Petugas (1.1)
    -   Kerja Sama
8.  Akreditasi (1.1)
    -   Dokumen Kelembagaan
    -   Bukti Akreditasi
    -   Cek Pemenuhan Standar
9.  Pusat Laporan
    -   Laporan Inventaris
    -   Laporan Pengadaan dan Penerimaan
    -   Laporan Pelayanan
    -   Laporan Kegiatan
    -   Laporan Pengelolaan dan Evaluasi
    -   Laporan Bulanan dan Semester (1.1)
    -   Ekspor Pendataan Perpustakaan / IPLM (1.1)
    -   Arsip Laporan
10. Pengaturan
    -   Profil Sekolah
    -   Profil Perpustakaan
    -   Aturan Peminjaman
    -   Tahun Pelajaran
    -   Kalender Hari Libur (1.1)
    -   Pengaturan Cetak
    -   Backup dan Pemulihan
    -   Akun dan Keamanan

Menu dapat disederhanakan atau disembunyikan berdasarkan kebutuhan
jenjang, tetapi data inti dan struktur tenant tetap konsisten.

------------------------------------------------------------------------

## 5. Kebutuhan Fungsional

### 5.1 Login dan sesi

**FR-AUTH-01** Sistem menyediakan halaman login petugas.\
**FR-AUTH-02** Sistem memvalidasi kredensial di backend.\
**FR-AUTH-03** Backend menentukan tenant dari identitas akun, bukan dari
`schoolId` yang bebas dikirim frontend.\
**FR-AUTH-04** Sistem membuat sesi/token dengan masa berlaku terbatas.\
**FR-AUTH-05** Sistem menyediakan logout dan mengakhiri sesi.\
**FR-AUTH-06** Sistem menolak permintaan tanpa sesi valid.\
**FR-AUTH-07** Sistem mencatat waktu login dan aktivitas penting.

### 5.2 Dashboard

Dashboard menampilkan: - Total judul buku. - Total eksemplar. - Jumlah
buku tersedia. - Jumlah buku dipinjam. - Jumlah anggota aktif. - Jumlah
transaksi hari ini/bulan ini. - Jumlah peminjaman terlambat. - Jumlah
kunjungan pada periode berjalan. - Ringkasan kondisi buku. - Aktivitas
transaksi terbaru. - Grafik peminjaman dan kunjungan per bulan.

Semua angka mengikuti tenant dan filter periode yang aktif.

### 5.3 Data buku

Data minimal: - ID buku. - Nomor klasifikasi/DDC (opsional sesuai
kemampuan petugas). - ISBN (opsional). - Judul. - Pengarang. -
Editor/penerjemah (opsional). - Penerbit. - Kota terbit (opsional). -
Tahun terbit. - Edisi/cetakan (opsional). - Bahasa (opsional). -
Kategori. - Jenjang/kelas pembaca (opsional). - Deskripsi singkat
(opsional). - Foto sampul (opsional). - Status aktif/arsip.

Fitur: - Tambah, lihat, ubah, dan arsipkan data buku. - Pencarian
berdasarkan judul, ISBN, pengarang, kategori, atau klasifikasi. - Filter
kategori, tahun, dan status. - Import dari template Excel/CSV. - Ekspor
daftar buku. - Validasi duplikasi ISBN atau kombinasi judul-pengarang. -
Hapus permanen hanya jika belum memiliki riwayat transaksi; selain itu
gunakan arsip.

### 5.4 Data eksemplar

Satu judul buku dapat memiliki banyak eksemplar fisik.

Data minimal: - ID eksemplar. - ID buku. - Nomor induk/inventaris. -
Barcode/QR (opsional). - Tanggal perolehan. - Sumber perolehan. - Harga
perolehan (opsional). - Lokasi rak. - Kondisi fisik. - Status: tersedia,
dipinjam, rusak, hilang, dalam perbaikan, atau dihapus. - Catatan.

Sistem harus menghitung stok tersedia berdasarkan status eksemplar,
bukan hanya angka stok yang diubah manual.

### 5.5 Kategori dan klasifikasi

-   Tambah dan ubah kategori.
-   Kode kategori.
-   Nama kategori.
-   Deskripsi.
-   Mendukung nomor klasifikasi/DDC sebagai isian opsional.
-   Kategori dapat disesuaikan oleh petugas.

### 5.6 Data anggota

Jenis anggota: - Siswa. - Guru. - Tenaga kependidikan. - Lainnya.

Data minimal: - ID anggota. - Nomor induk (NIS/NIP/NUPTK atau nomor
internal, sesuai jenis anggota). - Nama lengkap. - Jenis anggota. -
Kelas/rombel (untuk siswa). - Tahun pelajaran/angkatan (jika relevan). -
Nomor kontak (opsional). - Tanggal bergabung. - Status aktif/nonaktif.

Fitur: - Tambah, ubah, nonaktifkan anggota. - Pencarian nama atau nomor
induk. - Filter jenis anggota dan kelas. - Import dan ekspor anggota. -
Mencegah duplikasi nomor induk dalam satu tenant. - Perpindahan kelas
dan kenaikan kelas tidak menghapus riwayat transaksi.

### 5.7 Data kelas dan tahun pelajaran

-   Mengelola tahun pelajaran.
-   Mengelola tingkat dan rombongan belajar.
-   Mengatur status tahun pelajaran aktif.
-   Mendukung perpindahan siswa ke kelas baru tanpa menghilangkan
    transaksi lama.
-   Menyimpan snapshot kelas saat transaksi dilakukan agar laporan
    historis tetap akurat.

### 5.8 Peminjaman

Alur: 1. Petugas mencari atau memilih anggota. 2. Sistem menampilkan
status anggota. 3. Petugas memilih satu atau lebih eksemplar. 4. Sistem
memeriksa ketersediaan buku dan batas pinjaman. 5. Petugas menetapkan
tanggal pinjam dan jatuh tempo. 6. Petugas menyimpan transaksi. 7.
Sistem mengubah status eksemplar menjadi dipinjam. 8. Sistem menyediakan
bukti peminjaman untuk dicetak atau disimpan.

Data transaksi: - Nomor transaksi otomatis. - Anggota. - Tanggal
pinjam. - Jatuh tempo. - Petugas pencatat. - Daftar eksemplar. - Status
transaksi. - Catatan.

Aturan: - Lama pinjam dapat dikonfigurasi. - Maksimal buku per anggota
dapat dikonfigurasi. - Buku yang tidak tersedia tidak dapat dipinjam. -
Transaksi harus atomik sejauh kemampuan platform; gunakan penguncian
saat mengubah stok. - Pembatalan transaksi harus tercatat dalam log.

### 5.9 Pengembalian

-   Petugas mencari transaksi atau memindai kode eksemplar.
-   Sistem menampilkan daftar buku yang belum kembali.
-   Petugas mengisi tanggal pengembalian.
-   Petugas mencatat kondisi saat kembali.
-   Sistem menghitung keterlambatan.
-   Sistem memperbarui status eksemplar.
-   Sistem menyediakan bukti pengembalian.
-   Pengembalian sebagian dalam satu transaksi harus didukung.

### 5.10 Keterlambatan, kehilangan, dan kerusakan

-   Daftar transaksi yang melewati tanggal jatuh tempo.
-   Perhitungan jumlah hari keterlambatan.
-   Kebijakan denda dapat diaktifkan atau dinonaktifkan.
-   Pencatatan buku hilang atau rusak.
-   Catatan tindak lanjut atau penggantian.
-   Riwayat perubahan status eksemplar.
-   Denda bukan kewajiban; sekolah dapat memilih tidak menerapkannya.

### 5.11 Kunjungan perpustakaan

-   Pencatatan kunjungan anggota.
-   Input manual berdasarkan nama/nomor anggota.
-   Dukungan scan QR/barcode sebagai pengembangan.
-   Tanggal dan waktu kunjungan otomatis.
-   Tujuan kunjungan (membaca, meminjam, belajar, kegiatan, lainnya).
-   Rekap harian, bulanan, semester, dan tahunan.
-   Mencegah pencatatan ganda yang tidak disengaja dalam rentang waktu
    yang dapat dikonfigurasi.

### 5.12 Pengadaan dan penerimaan buku

Data pengadaan: - Nomor pengadaan. - Tanggal. - Sumber dana/sumber
perolehan. - Nama penyedia atau pemberi (opsional). - Referensi dokumen
pembelian (opsional). - Daftar buku dan jumlah. - Harga satuan dan total
(jika tersedia). - Catatan.

Data penerimaan: - Nomor berita acara atau referensi dokumen
(opsional). - Tanggal penerimaan. - Pihak penyerah dan penerima
(opsional). - Daftar buku yang diterima. - Jumlah dipesan dan jumlah
diterima. - Kondisi saat diterima. - Lampiran dokumen/foto (opsional). -
Petugas pencatat.

Ketentuan: - Data pengadaan dan penerimaan tidak boleh dianggap sebagai
pengganti faktur, kuitansi, kontrak, atau dokumen resmi pengadaan. -
Lampiran harus disimpan secara privat dan hanya dapat diakses oleh
pengguna berwenang. - Data harga dan sumber dana hanya diisi jika
petugas memiliki dokumen pendukung.

### 5.13 Stock opname

-   Membuat sesi stock opname berdasarkan tanggal/periode.
-   Menghasilkan daftar buku/eksemplar menurut catatan sistem.
-   Petugas mengisi hasil pemeriksaan fisik.
-   Status hasil: sesuai, tidak ditemukan, rusak, jumlah berbeda, atau
    perlu verifikasi.
-   Menyimpan petugas pemeriksa dan tanggal pemeriksaan.
-   Menghasilkan laporan selisih.
-   Penyesuaian inventaris memerlukan konfirmasi dan alasan.
-   Perubahan setelah stock opname masuk ke log aktivitas.

### 5.14 Kondisi dan penghapusan koleksi

-   Mencatat buku rusak, hilang, tidak layak, atau perlu perbaikan.
-   Mencatat tanggal dan alasan perubahan kondisi.
-   Menyimpan foto/catatan pendukung jika ada.
-   Menyediakan daftar usulan penghapusan.
-   Penghapusan final hanya dilakukan setelah persetujuan dan prosedur
    resmi sekolah/instansi.
-   Aplikasi tidak menetapkan sendiri bahwa suatu aset sah untuk
    dihapus.

### 5.15 Program kerja perpustakaan

Data: - Nama program. - Tujuan. - Sasaran. - Periode. - Penanggung
jawab. - Indikator keberhasilan. - Target. - Rencana waktu. - Anggaran
(opsional dan bukan pembukuan resmi). - Status.

Program dapat berupa rencana jangka pendek dan jangka panjang.

### 5.16 Kegiatan literasi dan dokumentasi

Data kegiatan: - Nama kegiatan. - Jenis kegiatan. - Tanggal. - Lokasi. -
Sasaran/peserta. - Jumlah peserta. - Deskripsi. - Hasil kegiatan. -
Kendala. - Tindak lanjut. - Foto atau dokumen pendukung.

Jenis kegiatan dapat dikonfigurasi, misalnya membaca bersama, kunjungan
perpustakaan, pojok baca, lomba literasi, atau kegiatan lainnya.

### 5.17 Evaluasi dan tindak lanjut

-   Periode evaluasi.
-   Program/indikator yang dievaluasi.
-   Target dan realisasi.
-   Capaian.
-   Kendala.
-   Rekomendasi.
-   Tindak lanjut.
-   Penanggung jawab dan tenggat tindak lanjut.

### 5.18 Sarana-prasarana

Data: - Nama fasilitas. - Kategori. - Jumlah. - Kondisi. - Lokasi. -
Tahun perolehan (opsional). - Catatan. - Foto (opsional).

Data ini merupakan catatan pendukung perpustakaan dan tidak menggantikan
sistem inventaris aset resmi sekolah/daerah.

### 5.19 Tenaga perpustakaan dan pengembangan kompetensi

-   Nama petugas.
-   Jabatan/tugas.
-   Status penugasan.
-   Kualifikasi pendidikan (opsional).
-   Pelatihan yang pernah diikuti.
-   Tanggal pelatihan.
-   Penyelenggara.
-   Bukti sertifikat (opsional).

### 5.20 Kerja sama

-   Nama mitra.
-   Bentuk kerja sama.
-   Tujuan.
-   Periode.
-   Dokumen pendukung (opsional).
-   Hasil kerja sama.

### Fitur pelengkap revisi 1.1

Fitur pada bagian 5.21--5.39 dikelompokkan menurut prioritas:
**P1** operasional harian (Tahap 1), **P2** inventaris dan pengembangan
koleksi (Tahap 2), **P3** akreditasi dan pelaporan (Tahap 3--4).

### 5.21 Distribusi buku paket per kelas (P1)

Buku pelajaran dibagikan ke satu kelas sekaligus pada awal tahun atau
semester dan dikembalikan pada akhir periode.

-   Petugas memilih kelas, tahun pelajaran, dan satu atau lebih judul
    buku paket.
-   Sistem menyiapkan daftar siswa aktif di kelas tersebut; petugas
    memindai atau memilih eksemplar untuk setiap siswa, atau
    menggunakan pembagian otomatis dari eksemplar tersedia.
-   Jatuh tempo mengikuti akhir semester/tahun pelajaran, bukan lama
    pinjam harian.
-   Setiap siswa tetap memiliki catatan pinjaman pribadi, sehingga
    keterlambatan, kehilangan, dan bebas pustaka tetap terlacak per
    siswa.
-   Pengembalian massal per kelas dengan daftar centang dan pemindaian.
-   Pinjaman buku paket tidak dihitung dalam batas maksimal buku
    pinjaman harian (dapat dikonfigurasi).
-   Mencetak daftar serah terima per kelas untuk ditandatangani wali
    kelas.

### 5.22 Peminjaman ke kelas / pojok baca (P1)

-   Koleksi dipinjamkan atas nama kelas dengan penanggung jawab wali
    kelas atau guru.
-   Masa pinjam panjang (mis. satu semester) dan jumlah eksemplar
    banyak.
-   Status eksemplar menjadi "Di kelas" sehingga tidak tersedia untuk
    peminjaman perorangan, tetapi tercatat sebagai koleksi yang
    dimanfaatkan.
-   Rotasi koleksi pojok baca dicatat sebagai pengembalian dan
    peminjaman baru.

### 5.23 Perpanjangan pinjaman (P1)

-   Petugas dapat memperpanjang jatuh tempo per buku.
-   Jumlah maksimal perpanjangan dan lama perpanjangan dapat
    dikonfigurasi.
-   Perpanjangan ditolak bila pinjaman sudah terlambat (dapat
    dikonfigurasi) atau buku sedang dibutuhkan untuk distribusi.
-   Riwayat perpanjangan tersimpan pada detail pinjaman.

### 5.24 Kalender hari libur dan perhitungan keterlambatan (P1)

-   Petugas mengatur hari tutup mingguan (mis. Minggu) dan tanggal
    libur (libur nasional, libur semester, kegiatan sekolah).
-   Jatuh tempo yang jatuh pada hari libur digeser ke hari layanan
    berikutnya.
-   Jumlah hari terlambat dan denda hanya menghitung hari layanan.
-   Tersedia impor daftar libur nasional sebagai titik awal yang dapat
    disunting.

### 5.25 Surat keterangan bebas pustaka (P1)

-   Dipakai untuk siswa lulus, pindah, atau guru/tendik yang mutasi.
-   Sistem memeriksa: tidak ada pinjaman aktif (termasuk buku paket),
    tidak ada denda belum lunas (jika denda aktif), dan tidak ada
    kewajiban penggantian buku hilang/rusak.
-   Jika ada kewajiban, sistem menampilkan rinciannya dan surat tidak
    dapat diterbitkan.
-   Surat memiliki nomor otomatis, tanda tangan kepala perpustakaan,
    dan tercatat dalam arsip.
-   Mendukung penerbitan massal untuk satu angkatan kelulusan dengan
    daftar siswa yang belum memenuhi syarat.

### 5.26 Cetak label buku, barcode, dan kartu anggota (P1)

-   Label punggung buku berisi nomor panggil: nomor klasifikasi, tiga
    huruf pertama nama pengarang, dan satu huruf pertama judul.
-   Label barcode/QR nomor induk eksemplar.
-   Kartu anggota dengan foto (opsional), identitas, dan barcode/QR
    nomor anggota.
-   Ukuran label dan tata letak lembar dapat dipilih (mis. label
    siap-tempel A4/Letter, kartu ukuran KTP).
-   Pencetakan dapat dipilih per eksemplar, per penerimaan, per rak,
    atau per kelas.

### 5.27 Buku tamu dan baca di tempat (P1)

-   Buku tamu untuk pengunjung bukan anggota (orang tua, tamu dinas,
    siswa sekolah lain): nama, instansi, keperluan, waktu.
-   Pencatatan buku yang dibaca di tempat (tidak dipinjam) dengan
    memindai eksemplar sebelum dikembalikan ke rak.
-   Kedua data masuk ke statistik pemanfaatan perpustakaan.

### 5.28 Import anggota dari Dapodik (P1)

-   Template import yang menerima kolom hasil ekspor data peserta
    didik dan PTK dari Dapodik/EMIS.
-   Pemetaan rombel Dapodik ke data kelas aplikasi.
-   Pembaruan data yang sudah ada berdasarkan NISN/NIS/NIP tanpa
    membuat duplikat.
-   Hanya kolom yang dibutuhkan perpustakaan yang disimpan (PRD 9.15).

### 5.29 Jenis koleksi dan komposisi (P2)

-   Setiap judul memiliki jenis koleksi yang terpisah dari kategori DDC:
    buku teks pelajaran, buku pengayaan/nonteks, referensi, fiksi,
    terbitan berseri, audio-visual, digital, muatan lokal, dan jenis
    lain yang dapat ditambahkan sekolah.
-   Dashboard dan laporan menampilkan komposisi koleksi per jenis,
    jenjang pembaca, dan bahasa.

### 5.30 Terbitan berseri (P2)

-   Data judul majalah, koran, buletin, atau jurnal dengan frekuensi
    terbit.
-   Pencatatan kedatangan per edisi/nomor, termasuk edisi yang belum
    datang.
-   Edisi dapat dijadikan eksemplar yang bisa dipinjam atau hanya baca
    di tempat.

### 5.31 Perawatan dan pelestarian koleksi (P2)

-   Pencatatan tindakan perawatan: perbaikan, penjilidan ulang,
    penyampulan, pembersihan, fumigasi, pengendalian kelembapan
    (kapur barus/silica gel), dan alih media.
-   Data: tanggal, eksemplar atau rak/ruang terkait, tindakan, petugas,
    biaya (opsional), dan foto sebelum/sesudah (opsional).
-   Eksemplar yang sedang diperbaiki berstatus "Dalam perbaikan".
-   Jadwal perawatan berkala (mis. fumigasi tahunan) dengan pengingat
    di dashboard.

### 5.32 Usulan buku (P2)

-   Petugas mencatat usulan judul dari guru, siswa, atau hasil analisis
    koleksi: judul, pengarang, alasan, pengusul, mata pelajaran,
    prioritas.
-   Status usulan: diusulkan, disetujui, dibeli (terhubung ke
    pengadaan), ditolak dengan alasan.
-   Usulan yang disetujui dapat ditarik langsung ke formulir pengadaan.

### 5.33 Dokumen kelembagaan (P3)

-   Penyimpanan metadata dan file privat untuk: SK pendirian
    perpustakaan, SK kepala/tenaga perpustakaan, struktur organisasi,
    visi dan misi, tata tertib, kebijakan pengembangan koleksi,
    rencana anggaran perpustakaan, dan dokumen lain.
-   Masa berlaku dokumen dan pengingat bila perlu diperbarui.

### 5.34 Pusat bukti akreditasi (P3)

-   Daftar komponen dan indikator akreditasi perpustakaan sekolah yang
    dapat dikonfigurasi (komponen Koleksi, Sarana dan Prasarana,
    Pelayanan, Tenaga, Penyelenggaraan, Pengelolaan, serta komponen
    pendukung bila berlaku untuk jenjang tersebut).
-   Setiap indikator dapat ditautkan ke bukti: laporan aplikasi, file
    dokumen, foto, atau catatan.
-   Menampilkan indikator yang belum memiliki bukti.
-   Daftar indikator disediakan sebagai template yang dapat disunting,
    karena instrumen akreditasi dapat berubah; aplikasi tidak menjamin
    hasil akreditasi.

### 5.35 Cek pemenuhan standar (P3)

-   Indikator hitung otomatis, misalnya rasio judul atau eksemplar per
    peserta didik, pertumbuhan koleksi per tahun, komposisi jenis
    koleksi, jumlah tenaga, dan luas ruang (diisi manual).
-   Nilai ambang setiap indikator dapat dikonfigurasi dan diberi
    keterangan sumber aturan. Nilai bawaan harus diverifikasi terhadap
    Standar Nasional Perpustakaan Sekolah/Madrasah yang berlaku
    (Peraturan Perpusnas Nomor 4 Tahun 2024) sebelum dirilis.
-   Status per indikator: memenuhi, belum memenuhi, atau data belum
    lengkap.

### 5.36 Ekspor pendataan perpustakaan / IPLM (P3)

-   Rekap data yang umum diminta dinas perpustakaan daerah untuk
    pendataan perpustakaan dan pengukuran IPLM: jumlah koleksi
    (judul/eksemplar), anggota, kunjungan harian rata-rata, tenaga
    perpustakaan, kegiatan, dan sarana.
-   Ekspor Excel/CSV dengan periode yang dipilih.
-   Format kolom dapat disesuaikan karena format pendataan dapat
    berbeda per daerah dan per tahun.

### 5.37 Laporan bulanan dan semester (P3)

-   Laporan rutin kepada kepala sekolah berisi ringkasan koleksi,
    pengadaan, peminjaman, kunjungan, kegiatan, kendala, dan rencana
    bulan/semester berikutnya.
-   Angka ditarik otomatis; narasi diisi petugas (aturan PRD 6.5
    berlaku).

### 5.38 Jurnal harian petugas (P3)

-   Catatan kegiatan harian tenaga perpustakaan: tanggal, uraian
    kegiatan, volume/hasil, kategori tugas (pengolahan, layanan,
    pembinaan, administrasi).
-   Sebagian entri dapat diisi otomatis dari aktivitas aplikasi
    (mis. jumlah buku diolah, transaksi dilayani) lalu disunting.
-   Rekap bulanan untuk laporan kinerja.

### 5.39 Peringkat pembaca dan kelas (P3)

-   Peringkat anggota dan kelas berdasarkan jumlah peminjaman,
    kunjungan, atau buku dibaca pada periode tertentu.
-   Dapat dicetak sebagai sertifikat/apresiasi untuk program literasi.
-   Tampilan data pribadi mengikuti kebijakan sekolah; peringkat dapat
    disembunyikan atau hanya menampilkan inisial.

------------------------------------------------------------------------

## 6. Pusat Laporan dan Dokumen Pemeriksaan

Laporan dikelompokkan berdasarkan kebutuhan. Semua laporan harus
mendukung filter periode, tahun pelajaran, dan ekspor sesuai karakter
datanya.

### 6.1 Laporan inventaris dan koleksi

1.  Buku Induk Perpustakaan.
2.  Daftar Inventaris Buku/Eksemplar.
3.  Rekapitulasi Koleksi berdasarkan kategori/klasifikasi.
4.  Daftar Buku berdasarkan Tahun Perolehan.
5.  Laporan Pengadaan Buku.
6.  Laporan Penerimaan Buku.
7.  Laporan Kondisi Koleksi.
8.  Laporan Stock Opname.
9.  Laporan Selisih Stock Opname.
10. Daftar Buku Rusak/Hilang.
11. Daftar Usulan Penghapusan.
12. Riwayat perubahan data inventaris.
13. Komposisi Koleksi per Jenis, Jenjang Pembaca, dan Bahasa (1.1).
14. Laporan Perawatan dan Pelestarian Koleksi (1.1).
15. Rekap Usulan Buku dan Realisasinya (1.1).
16. Rekap Terbitan Berseri per Edisi (1.1).

### 6.2 Laporan pelayanan

1.  Laporan Peminjaman.
2.  Laporan Pengembalian.
3.  Laporan Peminjaman Belum Kembali.
4.  Laporan Keterlambatan.
5.  Laporan Buku Hilang/Rusak akibat transaksi.
6.  Rekap Peminjaman per Kelas.
7.  Rekap Peminjaman per Jenis Anggota.
8.  Buku Paling Sering Dipinjam.
9.  Statistik Kunjungan.
10. Daftar Serah Terima dan Rekap Distribusi Buku Paket per Kelas (1.1).
11. Rekap Peminjaman ke Kelas / Pojok Baca (1.1).
12. Statistik Buku Tamu dan Baca di Tempat (1.1).
13. Rekap Surat Bebas Pustaka (1.1).
14. Peringkat Pembaca dan Kelas Teraktif (1.1).

### 6.3 Laporan administrasi dan pengelolaan

1.  Profil Perpustakaan.
2.  Data Petugas dan Pembagian Tugas.
3.  Program Kerja Perpustakaan.
4.  Laporan Pelaksanaan Program.
5.  Laporan Tahunan Perpustakaan.
6.  Evaluasi Program dan Tindak Lanjut.
7.  Data Sarana-Prasarana.
8.  Data Pelatihan Petugas.
9.  Data Kerja Sama.
10. Laporan Bulanan dan Laporan Semester (1.1).
11. Rekap Jurnal Harian Petugas (1.1).
12. Daftar Dokumen Kelembagaan (1.1).
13. Rekap Bukti Akreditasi per Komponen dan Hasil Cek Pemenuhan
    Standar (1.1).
14. Ekspor Data Pendataan Perpustakaan / IPLM (1.1).

### 6.4 Laporan kegiatan

1.  Rekap Kegiatan Literasi.
2.  Laporan Per Kegiatan.
3.  Rekap Peserta Kegiatan.
4.  Dokumentasi Kegiatan.
5.  Laporan Pemanfaatan Perpustakaan.

### 6.5 Laporan tahunan otomatis

Sistem menyediakan ringkasan tahunan yang dapat menggabungkan: - Jumlah
koleksi awal dan akhir periode. - Jumlah pengadaan/penerimaan. - Jumlah
buku rusak/hilang/diusulkan dihapus. - Jumlah anggota. - Jumlah
peminjaman dan pengembalian. - Jumlah kunjungan. - Kegiatan yang
terlaksana. - Evaluasi, kendala, dan tindak lanjut yang diisi petugas.

Bagian angka ditarik otomatis dari database. Bagian narasi diisi atau
disunting petugas. Sistem tidak boleh membuat narasi capaian yang tidak
didukung data.

### 6.6 Format cetak

Setiap laporan yang relevan menyediakan: - Nama dan identitas sekolah. -
Nama perpustakaan. - Judul laporan. - Periode laporan. - Tanggal
cetak. - Nomor dokumen (jika dikonfigurasi). - Tabel data. - Jumlah
total. - Kolom nama dan tanda tangan petugas/kepala sekolah jika
diperlukan. - Catatan sumber data.

Format: - PDF untuk dokumen siap cetak. - Excel/CSV untuk pengolahan
lebih lanjut. - Tampilan pratinjau sebelum cetak.

Sistem harus memberi label bahwa dokumen adalah hasil rekap aplikasi dan
bukan pengganti dokumen sumber resmi seperti faktur, kuitansi, berita
acara resmi, atau dokumen pengadaan.

### 6.7 Arsip laporan

-   Simpan metadata laporan yang pernah dibuat.
-   Simpan jenis dan periode laporan.
-   Simpan waktu pembuatan dan pembuat.
-   Jika file PDF disimpan, simpan pada folder Drive privat tenant.
-   Pengguna dapat membuka atau mengunduh arsip sesuai hak akses.
-   Laporan yang diarsipkan tidak berubah ketika data transaksi
    berikutnya berubah; laporan harus menyimpan snapshot atau file hasil
    cetak.

### 6.8 Dokumen layanan yang diterbitkan (1.1)

Selain laporan, aplikasi menerbitkan dokumen layanan dengan nomor
otomatis dan format cetak bagian 6.6:

-   Bukti peminjaman, pengembalian, dan perpanjangan.
-   Daftar serah terima buku paket per kelas.
-   Surat keterangan bebas pustaka.
-   Label buku, label barcode, dan kartu anggota.
-   Sertifikat apresiasi pembaca.

------------------------------------------------------------------------

## 7. Rancangan Database Google Sheets

### 7.1 Strategi multi-tenant

Gunakan satu spreadsheet master milik pemilik platform untuk registrasi
tenant dan konfigurasi teknis. Setiap sekolah memiliki satu spreadsheet
database tersendiri.

**Master Spreadsheet (khusus platform):** - `TENANTS`: schoolId, nama
sekolah, jenjang, status, spreadsheetId, driveFolderId, createdAt. -
`ACCOUNTS`: accountId, username/email, passwordHash, salt, schoolId,
status, createdAt. - `SESSIONS` (jika sesi disimpan di Sheets):
tokenHash, accountId, expiresAt, revokedAt. - `PLATFORM_LOG`: aktivitas
pengelolaan tenant.

**Spreadsheet masing-masing sekolah:**

  Sheet                 Kegunaan
  --------------------- -------------------------------------
  SETTINGS              Identitas dan konfigurasi sekolah
  USERS                 Petugas yang terdaftar pada sekolah
  TAHUN_PELAJARAN       Tahun pelajaran
  KELAS                 Tingkat dan rombongan belajar
  KATEGORI              Kategori/klasifikasi buku
  BUKU                  Data bibliografi judul buku
  EKSEMPLAR             Salinan fisik dan nomor inventaris
  ANGGOTA               Data anggota
  PEMINJAMAN            Header transaksi
  DETAIL_PINJAM         Daftar eksemplar per transaksi
  PENGEMBALIAN          Data pengembalian
  KUNJUNGAN             Data kunjungan
  PENGADAAN             Header pengadaan/perolehan
  DETAIL_PENGADAAN      Daftar buku dalam pengadaan
  PENERIMAAN            Data penerimaan
  STOCK_OPNAME          Sesi pemeriksaan fisik
  DETAIL_STOCK_OPNAME   Hasil pemeriksaan setiap eksemplar
  KONDISI_BUKU          Riwayat kondisi buku
  PENGHAPUSAN           Usulan dan status penghapusan
  PROGRAM_KERJA         Rencana program
  KEGIATAN              Kegiatan literasi
  DOKUMENTASI           Metadata file dokumentasi
  EVALUASI              Evaluasi dan tindak lanjut
  SARPRAS               Data sarana-prasarana
  PELATIHAN             Data pelatihan petugas
  KERJA_SAMA            Data kerja sama
  LOG_AKTIVITAS         Jejak aktivitas
  HARI_LIBUR            Kalender hari libur (1.1)
  DISTRIBUSI_PAKET      Header distribusi buku paket per kelas (1.1)
  PINJAM_KELAS          Peminjaman ke kelas / pojok baca (1.1)
  DETAIL_PINJAM_KELAS   Eksemplar per peminjaman kelas (1.1)
  PERPANJANGAN          Riwayat perpanjangan pinjaman (1.1)
  BEBAS_PUSTAKA         Surat keterangan bebas pustaka (1.1)
  BUKU_TAMU             Pengunjung bukan anggota (1.1)
  BACA_DI_TEMPAT        Buku yang dibaca di tempat (1.1)
  JENIS_KOLEKSI         Daftar jenis koleksi (1.1)
  BERSERI               Judul terbitan berseri (1.1)
  EDISI_BERSERI         Kedatangan edisi terbitan berseri (1.1)
  PERAWATAN             Tindakan perawatan dan pelestarian (1.1)
  USULAN_BUKU           Usulan judul dari guru/siswa (1.1)
  DOKUMEN_LEMBAGA       Dokumen kelembagaan (1.1)
  INDIKATOR_AKREDITASI  Komponen/indikator akreditasi (template) (1.1)
  BUKTI_AKREDITASI      Tautan bukti ke indikator (1.1)
  STANDAR               Indikator & ambang cek pemenuhan standar (1.1)
  JURNAL_HARIAN         Jurnal harian petugas (1.1)

### 7.2 Aturan desain data

-   Setiap tabel memiliki ID unik yang tidak bergantung pada nomor
    baris.
-   Simpan timestamp `createdAt` dan `updatedAt`.
-   Simpan `createdBy` dan `updatedBy` untuk data penting.
-   Gunakan format tanggal ISO (`YYYY-MM-DD`) pada logika aplikasi.
-   Jangan menjadikan nomor baris Sheets sebagai ID permanen.
-   Gunakan relasi ID, bukan nama sebagai kunci relasi.
-   Jangan menghapus transaksi historis secara permanen; gunakan status
    batal/arsip dengan alasan.
-   Simpan snapshot nama anggota/kelas atau informasi historis yang
    dibutuhkan agar laporan lama tetap benar setelah data master
    berubah.

### 7.3 Contoh relasi utama

-   `BUKU` satu-ke-banyak `EKSEMPLAR`.
-   `ANGGOTA` satu-ke-banyak `PEMINJAMAN`.
-   `PEMINJAMAN` satu-ke-banyak `DETAIL_PINJAM`.
-   `EKSEMPLAR` dapat muncul pada banyak detail transaksi sepanjang
    riwayatnya, tetapi hanya boleh memiliki satu status pinjaman aktif.
-   `PENGADAAN` satu-ke-banyak `DETAIL_PENGADAAN`.
-   `STOCK_OPNAME` satu-ke-banyak `DETAIL_STOCK_OPNAME`.

------------------------------------------------------------------------

## 8. Arsitektur Teknologi

### 8.1 Komponen

  -----------------------------------------------------------------------
  Lapisan                 Teknologi               Tanggung jawab
  ----------------------- ----------------------- -----------------------
  Source control          GitHub                  Menyimpan kode frontend

  Frontend hosting        Cloudflare Pages        Menyajikan aplikasi web
                                                  dan deployment otomatis

  API proxy               Cloudflare Worker       Meneruskan permintaan
                                                  ke Apps Script dan
                                                  menangani CORS

  Backend                 Google Apps Script Web  Autentikasi, validasi,
                          App                     aturan bisnis, akses
                                                  database

  Database                Google Sheets           Menyimpan data tenant

  File storage            Google Drive            Menyimpan lampiran
                                                  secara privat
  -----------------------------------------------------------------------

### 8.2 Alur permintaan

1.  Petugas membuka aplikasi yang di-host di Cloudflare Pages.
2.  Frontend mengirim permintaan HTTPS ke endpoint Cloudflare Worker.
3.  Worker meneruskan permintaan ke endpoint Google Apps Script.
4.  Apps Script memvalidasi sesi dan menentukan tenant dari akun.
5.  Apps Script mengambil atau memperbarui spreadsheet tenant yang
    sesuai.
6.  Backend mengembalikan respons JSON melalui Worker ke frontend.

### 8.3 Ketentuan teknis integrasi

-   Jangan mengirim `spreadsheetId` rahasia dari frontend.
-   Jangan menaruh password, token rahasia, atau kredensial Google di
    source code frontend.
-   Worker hanya menjadi proxy dan lapisan CORS, bukan pengganti
    validasi otorisasi backend.
-   Backend harus memvalidasi setiap operasi.
-   Uji perilaku redirect dan respons `ContentService` Apps Script
    melalui Worker sebelum menetapkan kontrak API final.
-   Gunakan format JSON konsisten untuk request dan response.
-   Semua endpoint perubahan data menggunakan metode POST.
-   Batasi ukuran request dan lampiran.

### 8.4 Kontrak API konseptual

Contoh operasi: - `auth.login` - `auth.logout` - `auth.me` -
`dashboard.summary` - `books.list`, `books.create`, `books.update`,
`books.archive` - `copies.list`, `copies.create`, `copies.update` -
`members.list`, `members.create`, `members.update`, `members.import` -
`loans.create`, `loans.list` - `returns.process` - `visits.create`,
`visits.list` - `inventory.stocktake.create`,
`inventory.stocktake.submit` - `reports.generate` -
`reports.archive.list` - (1.1) `loans.renew`, `holidays.list`,
`holidays.update`, `textbooks.distribute`, `textbooks.collect`,
`classLoans.create`, `classLoans.return`, `clearance.check`,
`clearance.issue`, `labels.generate`, `guests.create`,
`inLibraryUse.create`, `members.importDapodik`, `serials.*`,
`maintenance.*`, `suggestions.*`, `institutionDocs.*`,
`accreditation.evidence.*`, `standards.check`, `reports.export.iplm`,
`dailyLog.*`, `rankings.list`

Setiap operasi memiliki validasi input, pemeriksaan sesi, pemeriksaan
tenant, dan respons error yang terstandar.

------------------------------------------------------------------------

## 9. Keamanan dan Privasi

1.  Spreadsheet database tidak boleh dibagikan secara publik.
2.  Frontend tidak boleh mengakses Google Sheets secara langsung.
3.  Semua operasi data dilakukan melalui backend.
4.  Backend menentukan tenant berdasarkan sesi akun.
5.  Setiap permintaan harus memeriksa status akun dan status tenant.
6.  Password disimpan sebagai hash dengan salt, bukan plaintext. Gunakan
    mekanisme hash yang sesuai dan jangan mengandalkan hash cepat tanpa
    perlindungan tambahan jika tersedia pilihan yang lebih kuat.
7.  Token sesi harus acak, tidak mudah ditebak, disimpan secara aman,
    memiliki masa berlaku, dan dapat dicabut.
8.  Jangan menyimpan token mentah di log.
9.  Validasi semua input di backend.
10. Cegah akses lintas tenant dengan pengujian khusus.
11. Batasi tipe dan ukuran file upload.
12. File Drive bersifat privat; akses file diberikan melalui backend
    yang memeriksa otorisasi.
13. Catat perubahan inventaris, transaksi, penghapusan, dan pengaturan
    penting.
14. Sediakan backup dan prosedur pemulihan.
15. Hindari menyimpan data pribadi anggota yang tidak dibutuhkan.

**Catatan implementasi keamanan:** Apps Script dan Sheets memiliki
keterbatasan dibanding backend/database khusus. Sebelum aplikasi dijual
secara luas, lakukan pengujian autentikasi, isolasi tenant, beban,
kuota, dan pemulihan data. Untuk kebutuhan keamanan lebih tinggi atau
trafik besar, evaluasi migrasi ke database dan backend khusus.

------------------------------------------------------------------------

## 10. Kebutuhan Non-Fungsional

### 10.1 Kemudahan penggunaan

-   Navigasi konsisten.
-   Formulir memiliki label yang jelas.
-   Validasi kesalahan menggunakan bahasa yang mudah dipahami.
-   Tabel mendukung pencarian, filter, dan pagination.
-   Aksi berisiko seperti penghapusan/penyesuaian stok memerlukan
    konfirmasi.

### 10.2 Kinerja

-   Hindari membaca seluruh sheet untuk setiap permintaan.
-   Ambil kolom dan baris yang diperlukan saja.
-   Gunakan operasi batch untuk pembacaan/penulisan.
-   Gunakan cache untuk data referensi yang jarang berubah.
-   Terapkan pagination pada tabel besar.
-   Gunakan `LockService` pada proses yang mengubah stok atau status
    transaksi.

### 10.3 Keandalan

-   Setiap transaksi harus divalidasi sebelum disimpan.
-   Jika satu proses gagal, sistem harus menghindari perubahan parsial
    yang menyebabkan stok tidak konsisten.
-   Sediakan ID transaksi unik dan mekanisme pencegahan pengiriman
    ganda.
-   Sediakan backup berkala dan uji pemulihan.

### 10.4 Kompatibilitas

-   Browser modern pada desktop dan ponsel.
-   Desain responsif.
-   Mendukung koneksi internet sekolah yang tidak selalu cepat.
-   Tampilkan indikator proses saat menyimpan data.

### 10.5 Skalabilitas

-   Tenant terpisah per sekolah.
-   Konfigurasi tenant terpusat.
-   Monitoring kuota dan error.
-   Batas penggunaan yang jelas.
-   Rencana migrasi jika volume data melampaui kemampuan Sheets/Apps
    Script.

------------------------------------------------------------------------

## 11. Backup, Pemulihan, dan Retensi

-   Sediakan backup spreadsheet per sekolah secara berkala.
-   Backup harus disimpan di folder Drive yang aksesnya dibatasi.
-   Catat waktu backup dan status keberhasilan.
-   Sediakan proses pemulihan yang hanya dapat dilakukan oleh pihak
    berwenang.
-   Jangan menghapus data historis transaksi secara otomatis.
-   Kebijakan retensi data anggota dan transaksi harus ditetapkan oleh
    sekolah sesuai kebutuhan dan ketentuan yang berlaku.
-   Uji pemulihan backup, bukan hanya membuat file salinan.

------------------------------------------------------------------------

## 12. Kriteria Penerimaan (Acceptance Criteria)

Aplikasi dianggap memenuhi versi awal apabila:

1.  Petugas dapat login dan logout.
2.  Petugas hanya dapat mengakses data sekolahnya.
3.  Petugas dapat mengelola buku dan eksemplar.
4.  Petugas dapat mengelola anggota dan kelas.
5.  Petugas dapat mencatat peminjaman dan pengembalian.
6.  Stok tersedia berubah secara konsisten ketika transaksi diproses.
7.  Sistem dapat menampilkan keterlambatan.
8.  Petugas dapat mencatat kunjungan.
9.  Petugas dapat mencatat pengadaan dan penerimaan.
10. Petugas dapat melakukan stock opname dan menghasilkan laporan
    selisih.
11. Petugas dapat mengelola program kerja dan kegiatan literasi.
12. Petugas dapat membuat laporan inventaris dan pelayanan.
13. Petugas dapat mengisi laporan kegiatan dan evaluasi.
14. Laporan dapat difilter menurut periode.
15. Laporan dapat dicetak atau diunduh.
16. Data antar-tenant tidak dapat diakses silang.
17. Perubahan data penting tercatat dalam log.
18. Backup dapat dibuat dan dipulihkan melalui prosedur yang diuji.

Tambahan revisi 1.1 (berlaku sesuai tahap fiturnya):

19. Petugas dapat mendistribusikan dan menarik kembali buku paket satu
    kelas, dan setiap siswa tetap memiliki catatan pinjaman pribadi.
20. Keterlambatan dan denda tidak menghitung hari libur yang diatur.
21. Petugas dapat memperpanjang pinjaman sesuai aturan.
22. Surat bebas pustaka hanya terbit bila tidak ada pinjaman, denda,
    atau kewajiban penggantian yang tersisa.
23. Petugas dapat mencetak label nomor panggil, label barcode, dan
    kartu anggota.
24. Buku tamu dan baca di tempat masuk ke statistik pemanfaatan.
25. Data anggota dapat diimpor dari format ekspor Dapodik tanpa
    duplikasi.
26. Bukti akreditasi dapat dikumpulkan per indikator dan indikator
    tanpa bukti terlihat.
27. Data pendataan perpustakaan dapat diekspor ke Excel/CSV.

------------------------------------------------------------------------

## 13. Tahapan Pengembangan

### Tahap 0 --- Fondasi

-   Struktur repository GitHub.
-   Setup Cloudflare Pages dan Worker.
-   Setup Apps Script.
-   Master tenant dan provisioning spreadsheet.
-   Login, sesi, dan isolasi tenant.
-   Desain sistem UI dasar.

### Tahap 1 --- Operasional inti

-   Dashboard.
-   Profil sekolah/perpustakaan.
-   Kategori.
-   Data buku dan eksemplar.
-   Data anggota dan kelas.
-   Peminjaman dan pengembalian.
-   Kunjungan.
-   (1.1, P1) Kalender hari libur dan perpanjangan pinjaman.
-   (1.1, P1) Distribusi buku paket per kelas dan peminjaman ke kelas.
-   (1.1, P1) Surat bebas pustaka.
-   (1.1, P1) Cetak label buku, barcode, dan kartu anggota.
-   (1.1, P1) Buku tamu dan baca di tempat.
-   (1.1, P1) Import anggota format Dapodik.

### Tahap 2 --- Inventaris dan pemeriksaan

-   Pengadaan dan penerimaan.
-   Stock opname.
-   Kondisi buku.
-   Buku rusak/hilang.
-   Usulan penghapusan.
-   Laporan inventaris dan pelayanan.
-   (1.1, P2) Jenis koleksi dan komposisi koleksi.
-   (1.1, P2) Terbitan berseri.
-   (1.1, P2) Perawatan dan pelestarian koleksi.
-   (1.1, P2) Usulan buku.

### Tahap 3 --- Administrasi perpustakaan

-   Program kerja.
-   Kegiatan literasi.
-   Dokumentasi.
-   Evaluasi dan tindak lanjut.
-   Sarana-prasarana.
-   Tenaga perpustakaan dan pelatihan.
-   Kerja sama.
-   (1.1, P3) Dokumen kelembagaan.
-   (1.1, P3) Jurnal harian petugas.
-   (1.1, P3) Peringkat pembaca dan kelas.

### Tahap 4 --- Laporan dan penyempurnaan

-   (1.1, P3) Laporan bulanan dan semester.
-   (1.1, P3) Pusat bukti akreditasi dan cek pemenuhan standar.
-   (1.1, P3) Ekspor pendataan perpustakaan / IPLM.
-   Laporan tahunan.
-   Template PDF/Excel.
-   Arsip laporan.
-   Backup dan pemulihan.
-   Pengujian keamanan, beban, dan lintas tenant.
-   Uji coba dengan beberapa sekolah.

------------------------------------------------------------------------

## 14. Di Luar Ruang Lingkup Versi Pertama

Fitur berikut tidak dibangun pada versi pertama: - Akun login siswa dan
guru. - Katalog publik yang dapat diakses tanpa login. - Peminjaman
mandiri oleh siswa. - Reservasi buku secara online. - Notifikasi
WhatsApp otomatis. - Integrasi barcode scanner khusus. - Integrasi
sistem aset pemerintah daerah. - Pembukuan dan SPJ BOSP lengkap. -
Integrasi otomatis dengan sistem akreditasi. - Aplikasi Android/iOS
native.

Fitur tersebut dapat dipertimbangkan setelah versi operasional inti
stabil. Kandidat pertama setelah versi 1 (1.1):

-   **Katalog publik baca-saja (OPAC)** untuk siswa dan guru: pencarian
    judul dan ketersediaan tanpa data anggota, melalui endpoint publik
    terpisah yang hanya membaca data katalog.
-   **Pesan pengingat siap-salin** untuk WhatsApp: aplikasi menyusun
    teks pengingat jatuh tempo, petugas menyalin dan mengirim sendiri
    (bukan notifikasi otomatis).

Pengisian otomatis ke aplikasi akreditasi atau pendataan Perpusnas
tetap di luar ruang lingkup; aplikasi hanya menyediakan rekap dan
ekspor (5.34--5.36).

------------------------------------------------------------------------

## 15. Risiko dan Mitigasi

  -----------------------------------------------------------------------
  Risiko                  Dampak                  Mitigasi
  ----------------------- ----------------------- -----------------------
  Kuota Apps Script       Operasi tertunda/gagal  Monitoring, optimasi,
  terlampaui                                      batas penggunaan

  Sheets menjadi lambat   Pengalaman pengguna     Batch, pagination,
                          menurun                 cache, pemisahan tenant

  Transaksi bersamaan     Stok tidak konsisten    LockService, validasi
                                                  status, idempotency

  Akses lintas sekolah    Kebocoran data          Tenant ditentukan
                                                  backend, pengujian
                                                  isolasi

  File lampiran terbuka   Kebocoran dokumen       Folder privat dan
                                                  pemeriksaan otorisasi

  Data tidak sengaja      Kehilangan riwayat      Soft delete, log,
  terhapus                                        backup

  Laporan dianggap        Kesalahpahaman          Label sumber data dan
  dokumen resmi pengadaan pemeriksaan             disclaimer

  Format pemeriksaan      Laporan perlu           Template fleksibel dan
  berbeda                 penyesuaian             konfigurasi
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 16. Prinsip Produk yang Tidak Boleh Dilanggar

1.  Satu sekolah tidak boleh melihat data sekolah lain.
2.  Semua validasi penting dilakukan di backend.
3.  Riwayat transaksi tidak dihapus hanya untuk memperbaiki tampilan
    stok.
4.  Jumlah eksemplar tersedia dihitung dari status eksemplar.
5.  Setiap perubahan inventaris penting memiliki jejak aktivitas.
6.  Laporan harus dapat ditelusuri kembali ke data sumber.
7.  Dokumen aplikasi tidak boleh diklaim menggantikan bukti resmi yang
    diterbitkan pihak berwenang.
8.  Fitur baru tidak boleh menambah kompleksitas bagi petugas tanpa
    manfaat operasional yang jelas.

------------------------------------------------------------------------

## 17. Catatan untuk Implementasi oleh Claude

Gunakan PRD ini sebagai spesifikasi produk. Sebelum menulis seluruh
kode:

1.  Buat rancangan arsitektur dan diagram alur.
2.  Tetapkan struktur folder frontend, Worker, dan Apps Script.
3.  Tetapkan skema setiap sheet beserta nama kolom dan tipe data.
4.  Tetapkan kontrak API request/response.
5.  Rancang autentikasi dan isolasi tenant.
6.  Buat setup/provisioning tenant yang aman.
7.  Implementasikan modul secara bertahap sesuai tahapan pengembangan.
8.  Buat data dummy untuk pengujian.
9.  Buat pengujian untuk transaksi ganda, stok, akses lintas tenant, dan
    laporan.
10. Dokumentasikan cara deploy, konfigurasi, backup, dan pemulihan.

Jangan membuat semua modul sekaligus dalam satu implementasi besar.
Selesaikan fondasi multi-tenant dan keamanan terlebih dahulu, kemudian
lanjutkan ke operasional inti.

------------------------------------------------------------------------

**Akhir dokumen PRD --- Aplikasi Manajemen Perpustakaan Sekolah**
