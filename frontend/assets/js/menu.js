// Struktur navigasi sesuai PRD bagian 4 (revisi 1.1).
// ready: true  → halaman sudah dibangun.
// tahap: N     → modul direncanakan pada tahap pengembangan N (PRD bagian 13).
export const MENU = [
  { label: 'Dashboard', route: '/dashboard', icon: 'home', ready: true },
  {
    label: 'Data Master', icon: 'database', children: [
      { label: 'Data Buku', route: '/modul/buku', ready: true },
      { label: 'Data Eksemplar', route: '/modul/eksemplar', ready: true },
      { label: 'Terbitan Berseri', route: '/modul/berseri', ready: true },
      { label: 'Kategori & Jenis Koleksi', route: '/modul/kategori', ready: true },
      { label: 'Data Anggota', route: '/modul/anggota', ready: true },
      { label: 'Data Kelas', route: '/modul/kelas', ready: true },
      { label: 'Cetak Label & Kartu', route: '/modul/cetak-label', ready: true },
    ],
  },
  {
    label: 'Transaksi', icon: 'swap', children: [
      { label: 'Peminjaman', route: '/modul/peminjaman', ready: true },
      { label: 'Pengembalian', route: '/modul/pengembalian', ready: true },
      { label: 'Buku Paket per Kelas', route: '/modul/buku-paket', ready: true },
      { label: 'Pinjam ke Kelas', route: '/modul/pinjam-kelas', ready: true },
      { label: 'Riwayat Transaksi', route: '/modul/riwayat', ready: true },
      { label: 'Keterlambatan', route: '/modul/keterlambatan', ready: true },
      { label: 'Buku Hilang/Rusak', route: '/modul/hilang-rusak', ready: true },
      { label: 'Bebas Pustaka', route: '/modul/bebas-pustaka', ready: true },
    ],
  },
  {
    label: 'Kunjungan & Layanan', icon: 'door', children: [
      { label: 'Kunjungan Anggota', route: '/modul/kunjungan', ready: true },
      { label: 'Buku Tamu', route: '/modul/buku-tamu', ready: true },
      { label: 'Baca di Tempat', route: '/modul/baca-di-tempat', ready: true },
    ],
  },
  {
    label: 'Inventaris dan Pengadaan', icon: 'box', children: [
      { label: 'Usulan Buku', route: '/modul/usulan-buku', ready: true },
      { label: 'Pengadaan Buku', route: '/modul/pengadaan', ready: true },
      { label: 'Penerimaan Buku', route: '/modul/penerimaan', ready: true },
      { label: 'Stock Opname', route: '/modul/stock-opname', ready: true },
      { label: 'Kondisi & Perawatan', route: '/modul/kondisi', ready: true },
      { label: 'Usulan Penghapusan', route: '/modul/penghapusan', ready: true },
    ],
  },
  {
    label: 'Program dan Kegiatan', icon: 'calendar', children: [
      { label: 'Program Kerja', route: '/modul/program-kerja', tahap: 3 },
      { label: 'Kegiatan Literasi', route: '/modul/kegiatan', tahap: 3 },
      { label: 'Dokumentasi Kegiatan', route: '/modul/dokumentasi', tahap: 3 },
      { label: 'Evaluasi dan Tindak Lanjut', route: '/modul/evaluasi', tahap: 3 },
      { label: 'Peringkat Pembaca', route: '/modul/peringkat', tahap: 3 },
    ],
  },
  {
    label: 'Sarana dan Tenaga', icon: 'users', children: [
      { label: 'Sarana-Prasarana', route: '/modul/sarpras', tahap: 3 },
      { label: 'Data Petugas', route: '/modul/tenaga', tahap: 3 },
      { label: 'Pelatihan', route: '/modul/pelatihan', tahap: 3 },
      { label: 'Jurnal Harian', route: '/modul/jurnal-harian', tahap: 3 },
      { label: 'Kerja Sama', route: '/modul/kerja-sama', tahap: 3 },
    ],
  },
  {
    label: 'Akreditasi', icon: 'badge', children: [
      { label: 'Dokumen Kelembagaan', route: '/modul/dokumen-lembaga', tahap: 3 },
      { label: 'Bukti Akreditasi', route: '/modul/bukti-akreditasi', tahap: 4 },
      { label: 'Cek Pemenuhan Standar', route: '/modul/cek-standar', tahap: 4 },
    ],
  },
  {
    label: 'Pusat Laporan', icon: 'report', children: [
      { label: 'Laporan Inventaris', route: '/modul/laporan-inventaris', ready: true },
      { label: 'Laporan Pelayanan', route: '/modul/laporan-pelayanan', ready: true },
      { label: 'Laporan Kegiatan', route: '/modul/laporan-kegiatan', tahap: 4 },
      { label: 'Laporan Pengelolaan', route: '/modul/laporan-pengelolaan', tahap: 4 },
      { label: 'Laporan Bulanan & Semester', route: '/modul/laporan-bulanan', tahap: 4 },
      { label: 'Ekspor Pendataan / IPLM', route: '/modul/ekspor-pendataan', tahap: 4 },
      { label: 'Arsip Laporan', route: '/modul/arsip-laporan', tahap: 4 },
    ],
  },
  {
    label: 'Pengaturan', icon: 'gear', children: [
      { label: 'Profil & Aturan', route: '/pengaturan/profil', ready: true },
      { label: 'Tahun Pelajaran', route: '/modul/tahun-pelajaran', ready: true },
      { label: 'Kalender Hari Libur', route: '/modul/hari-libur', ready: true },
      { label: 'Pengaturan Cetak', route: '/modul/cetak', tahap: 4 },
      { label: 'Backup dan Pemulihan', route: '/modul/backup', tahap: 4 },
      { label: 'Akun Saya', route: '/pengaturan/akun', ready: true },
      { label: 'Kelola Pengguna', route: '/pengaturan/pengguna', ready: true, adminOnly: true },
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
