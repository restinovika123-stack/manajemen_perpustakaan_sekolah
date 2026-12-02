// Struktur navigasi sesuai PRD bagian 4.
// ready: true  → halaman sudah dibangun.
// tahap: N     → modul direncanakan pada tahap pengembangan N (PRD bagian 13).
export const MENU = [
  { label: 'Dashboard', route: '/dashboard', icon: 'home', ready: true },
  {
    label: 'Data Master', icon: 'database', children: [
      { label: 'Data Buku', route: '/modul/buku', tahap: 1 },
      { label: 'Data Eksemplar', route: '/modul/eksemplar', tahap: 1 },
      { label: 'Kategori dan Klasifikasi', route: '/modul/kategori', tahap: 1 },
      { label: 'Data Anggota', route: '/modul/anggota', tahap: 1 },
      { label: 'Data Kelas', route: '/modul/kelas', tahap: 1 },
    ],
  },
  {
    label: 'Transaksi', icon: 'swap', children: [
      { label: 'Peminjaman', route: '/modul/peminjaman', tahap: 1 },
      { label: 'Pengembalian', route: '/modul/pengembalian', tahap: 1 },
      { label: 'Riwayat Transaksi', route: '/modul/riwayat', tahap: 1 },
      { label: 'Keterlambatan', route: '/modul/keterlambatan', tahap: 1 },
      { label: 'Buku Hilang/Rusak', route: '/modul/hilang-rusak', tahap: 2 },
    ],
  },
  { label: 'Kunjungan', route: '/modul/kunjungan', icon: 'door', tahap: 1 },
  {
    label: 'Inventaris dan Pengadaan', icon: 'box', children: [
      { label: 'Pengadaan Buku', route: '/modul/pengadaan', tahap: 2 },
      { label: 'Penerimaan Buku', route: '/modul/penerimaan', tahap: 2 },
      { label: 'Stock Opname', route: '/modul/stock-opname', tahap: 2 },
      { label: 'Kondisi Koleksi', route: '/modul/kondisi', tahap: 2 },
      { label: 'Usulan Penghapusan', route: '/modul/penghapusan', tahap: 2 },
    ],
  },
  {
    label: 'Program dan Kegiatan', icon: 'calendar', children: [
      { label: 'Program Kerja', route: '/modul/program-kerja', tahap: 3 },
      { label: 'Kegiatan Literasi', route: '/modul/kegiatan', tahap: 3 },
      { label: 'Dokumentasi Kegiatan', route: '/modul/dokumentasi', tahap: 3 },
      { label: 'Evaluasi dan Tindak Lanjut', route: '/modul/evaluasi', tahap: 3 },
    ],
  },
  {
    label: 'Sarana dan Tenaga', icon: 'users', children: [
      { label: 'Sarana-Prasarana', route: '/modul/sarpras', tahap: 3 },
      { label: 'Data Petugas', route: '/modul/tenaga', tahap: 3 },
      { label: 'Pelatihan', route: '/modul/pelatihan', tahap: 3 },
      { label: 'Kerja Sama', route: '/modul/kerja-sama', tahap: 3 },
    ],
  },
  {
    label: 'Pusat Laporan', icon: 'report', children: [
      { label: 'Laporan Inventaris', route: '/modul/laporan-inventaris', tahap: 2 },
      { label: 'Laporan Pelayanan', route: '/modul/laporan-pelayanan', tahap: 2 },
      { label: 'Laporan Kegiatan', route: '/modul/laporan-kegiatan', tahap: 4 },
      { label: 'Laporan Pengelolaan', route: '/modul/laporan-pengelolaan', tahap: 4 },
      { label: 'Arsip Laporan', route: '/modul/arsip-laporan', tahap: 4 },
    ],
  },
  {
    label: 'Pengaturan', icon: 'gear', children: [
      { label: 'Profil & Aturan', route: '/pengaturan/profil', ready: true },
      { label: 'Tahun Pelajaran', route: '/modul/tahun-pelajaran', tahap: 1 },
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
