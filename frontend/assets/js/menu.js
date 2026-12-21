// Struktur navigasi sesuai PRD bagian 4 (revisi 1.1).
// ready: true  → halaman sudah dibangun.
// tahap: N     → modul direncanakan pada tahap pengembangan N (PRD bagian 13).
export const MENU = [
  { label: 'Dashboard', route: '/dashboard', icon: 'home', ready: true },
  {
    label: 'Data Master', icon: 'database', children: [
      { label: 'Data Buku', route: '/modul/buku', icon: 'book', desc: 'Kelola koleksi buku perpustakaan sekolah dengan mudah', ready: true },
      { label: 'Data Eksemplar', route: '/modul/eksemplar', icon: 'copy', desc: 'Pantau setiap eksemplar buku, lokasi rak, dan kondisinya', ready: true },
      { label: 'Terbitan Berseri', route: '/modul/berseri', icon: 'layers', desc: 'Catat majalah, jurnal, dan terbitan berseri yang diterima', ready: true },
      { label: 'Kategori & Jenis Koleksi', route: '/modul/kategori', icon: 'stack', desc: 'Atur kategori DDC dan jenis koleksi perpustakaan', ready: true },
      { label: 'Data Anggota', route: '/modul/anggota', icon: 'users', desc: 'Kelola data siswa, guru, dan anggota perpustakaan', ready: true },
      { label: 'Data Kelas', route: '/modul/kelas', icon: 'school', desc: 'Atur daftar kelas dan rombongan belajar', ready: true },
      { label: 'Cetak Label & Kartu', route: '/modul/cetak-label', icon: 'printer', desc: 'Cetak label punggung buku dan kartu anggota', ready: true },
    ],
  },
  {
    label: 'Transaksi', icon: 'swap', children: [
      { label: 'Peminjaman', route: '/modul/peminjaman', icon: 'book', desc: 'Catat peminjaman buku dengan cepat lewat pindai kartu', ready: true },
      { label: 'Pengembalian', route: '/modul/pengembalian', icon: 'undo', desc: 'Proses pengembalian buku dan hitung denda otomatis', ready: true },
      { label: 'Buku Paket per Kelas', route: '/modul/buku-paket', icon: 'package', desc: 'Bagikan buku paket pelajaran untuk satu kelas sekaligus', ready: true },
      { label: 'Pinjam ke Kelas', route: '/modul/pinjam-kelas', icon: 'school', desc: 'Pinjamkan koleksi ke kelas untuk kegiatan belajar', ready: true },
      { label: 'Riwayat Transaksi', route: '/modul/riwayat', icon: 'history', desc: 'Telusuri seluruh riwayat transaksi peminjaman', ready: true },
      { label: 'Keterlambatan', route: '/modul/keterlambatan', icon: 'hourglass', desc: 'Pantau anggota yang terlambat mengembalikan buku', ready: true },
      { label: 'Buku Hilang/Rusak', route: '/modul/hilang-rusak', icon: 'alert', desc: 'Catat buku yang hilang atau rusak beserta penggantiannya', ready: true },
      { label: 'Bebas Pustaka', route: '/modul/bebas-pustaka', icon: 'check', desc: 'Terbitkan surat keterangan bebas pustaka', ready: true },
    ],
  },
  {
    label: 'Kunjungan & Layanan', icon: 'door', children: [
      { label: 'Kunjungan Anggota', route: '/modul/kunjungan', icon: 'door', desc: 'Catat kunjungan anggota ke perpustakaan setiap hari', ready: true },
      { label: 'Buku Tamu', route: '/modul/buku-tamu', icon: 'clipboard', desc: 'Catat tamu dari luar sekolah yang berkunjung', ready: true },
      { label: 'Baca di Tempat', route: '/modul/baca-di-tempat', icon: 'coffee', desc: 'Catat buku yang dibaca di tempat tanpa dipinjam', ready: true },
    ],
  },
  {
    label: 'Inventaris dan Pengadaan', icon: 'box', children: [
      { label: 'Usulan Buku', route: '/modul/usulan-buku', icon: 'star', desc: 'Tampung usulan judul buku dari guru dan siswa', ready: true },
      { label: 'Pengadaan Buku', route: '/modul/pengadaan', icon: 'package', desc: 'Rencanakan dan pantau pengadaan buku baru', ready: true },
      { label: 'Penerimaan Buku', route: '/modul/penerimaan', icon: 'download', desc: 'Catat penerimaan buku dari pengadaan atau hibah', ready: true },
      { label: 'Stock Opname', route: '/modul/stock-opname', icon: 'list', desc: 'Cocokkan koleksi di rak dengan data perpustakaan', ready: true },
      { label: 'Kondisi & Perawatan', route: '/modul/kondisi', icon: 'wrench', desc: 'Pantau kondisi buku dan jadwal perawatan', ready: true },
      { label: 'Usulan Penghapusan', route: '/modul/penghapusan', icon: 'archive', desc: 'Ajukan penghapusan koleksi yang rusak atau usang', ready: true },
    ],
  },
  {
    label: 'Program dan Kegiatan', icon: 'calendar', children: [
      { label: 'Program Kerja', route: '/modul/program-kerja', icon: 'clipboard', desc: 'Susun program kerja perpustakaan setiap tahun', ready: true },
      { label: 'Kegiatan Literasi', route: '/modul/kegiatan', icon: 'sun', desc: 'Kelola kegiatan literasi dan gerakan membaca', ready: true },
      { label: 'Dokumentasi Kegiatan', route: '/modul/dokumentasi', icon: 'folder', desc: 'Simpan foto dan dokumen bukti kegiatan', ready: true },
      { label: 'Evaluasi dan Tindak Lanjut', route: '/modul/evaluasi', icon: 'pie', desc: 'Evaluasi program dan catat tindak lanjutnya', ready: true },
      { label: 'Peringkat Pembaca', route: '/modul/peringkat', icon: 'trophy', desc: 'Apresiasi anggota dengan peringkat pembaca terbaik', ready: true },
    ],
  },
  {
    label: 'Sarana dan Tenaga', icon: 'users', children: [
      { label: 'Sarana-Prasarana', route: '/modul/sarpras', icon: 'box', desc: 'Data sarana dan prasarana ruang perpustakaan', ready: true },
      { label: 'Data Petugas', route: '/modul/tenaga', icon: 'idcard', desc: 'Data kepala, pustakawan, dan petugas perpustakaan', ready: true },
      { label: 'Pelatihan', route: '/modul/pelatihan', icon: 'cap', desc: 'Catat pelatihan dan pengembangan tenaga perpustakaan', ready: true },
      { label: 'Jurnal Harian', route: '/modul/jurnal-harian', icon: 'calendar', desc: 'Tulis jurnal kegiatan harian petugas', ready: true },
      { label: 'Kerja Sama', route: '/modul/kerja-sama', icon: 'link', desc: 'Catat kerja sama dengan perpustakaan dan lembaga lain', ready: true },
    ],
  },
  {
    label: 'Akreditasi', icon: 'badge', children: [
      { label: 'Dokumen Kelembagaan', route: '/modul/dokumen-lembaga', icon: 'folder', desc: 'Simpan dokumen kelembagaan perpustakaan', ready: true },
      { label: 'Bukti Akreditasi', route: '/modul/bukti-akreditasi', icon: 'badge', desc: 'Kumpulkan bukti fisik untuk akreditasi perpustakaan', ready: true },
      { label: 'Cek Pemenuhan Standar', route: '/modul/cek-standar', icon: 'check', desc: 'Cek pemenuhan Standar Nasional Perpustakaan sekolah', ready: true },
    ],
  },
  {
    label: 'Pusat Laporan', icon: 'report', children: [
      { label: 'Laporan Inventaris', route: '/modul/laporan-inventaris', icon: 'book', desc: 'Laporan koleksi, eksemplar, dan inventaris buku', ready: true },
      { label: 'Laporan Pelayanan', route: '/modul/laporan-pelayanan', icon: 'activity', desc: 'Laporan peminjaman, kunjungan, dan layanan', ready: true },
      { label: 'Laporan Kegiatan', route: '/modul/laporan-kegiatan', icon: 'sun', desc: 'Laporan kegiatan literasi dan program kerja', ready: true },
      { label: 'Laporan Pengelolaan', route: '/modul/laporan-pengelolaan', icon: 'clipboard', desc: 'Laporan pengelolaan perpustakaan', ready: true },
      { label: 'Laporan Bulanan & Semester', route: '/modul/laporan-bulanan', icon: 'calendar', desc: 'Rekap laporan bulanan dan semester siap cetak', ready: true },
      { label: 'Ekspor Pendataan / IPLM', route: '/modul/ekspor-pendataan', icon: 'upload', desc: 'Ekspor data untuk pendataan dan IPLM', ready: true },
      { label: 'Arsip Laporan', route: '/modul/arsip-laporan', icon: 'archive', desc: 'Arsip laporan yang sudah diterbitkan', ready: true },
    ],
  },
  {
    label: 'Pengaturan', icon: 'gear', children: [
      { label: 'Profil & Aturan', route: '/pengaturan/profil', icon: 'school', desc: 'Data sekolah, perpustakaan, dan aturan peminjaman', ready: true },
      { label: 'Tahun Pelajaran', route: '/modul/tahun-pelajaran', icon: 'calendar', desc: 'Atur tahun pelajaran dan semester aktif', ready: true },
      { label: 'Kalender Hari Libur', route: '/modul/hari-libur', icon: 'sun', desc: 'Hari libur tidak dihitung dalam jatuh tempo dan denda', ready: true },
      { label: 'Pengaturan Cetak', route: '/modul/cetak', icon: 'printer', desc: 'Atur kop surat, tanda tangan, dan format cetak', ready: true },
      { label: 'Backup dan Pemulihan', route: '/modul/backup', icon: 'save', desc: 'Cadangkan dan pulihkan data perpustakaan', ready: true, adminOnly: true },
      { label: 'Tutup Buku Tahunan', route: '/modul/tutup-buku', icon: 'archive', desc: 'Pindahkan transaksi tahun lama ke arsip agar aplikasi tetap cepat', ready: true, adminOnly: true },
      { label: 'Pasang ke Perangkat', route: '/pengaturan/pasang-perangkat', icon: 'download', desc: 'Pasang aplikasi di laptop, HP, MacBook, iPad, dan tablet', ready: true },
      { label: 'Akun Saya', route: '/pengaturan/akun', icon: 'user', desc: 'Lihat informasi akun, ganti password, dan kelola sesi login Anda', ready: true },
      { label: 'Kelola Pengguna', route: '/pengaturan/pengguna', icon: 'users', desc: 'Kelola akun petugas yang dapat masuk ke aplikasi', ready: true, adminOnly: true },
      { label: 'Pembaruan Aplikasi', route: '/pengaturan/pembaruan', icon: 'download', desc: 'Periksa versi server sekolah dan perbarui ke versi terbaru', ready: true, adminOnly: true },
    ],
  },
];

export function findMenuItem(route) {
  for (const item of MENU) {
    if (item.route === route) return item;
    for (const child of item.children || []) {
      if (child.route === route) return { ...child, parent: item.label };
    }
  }
  return null;
}
