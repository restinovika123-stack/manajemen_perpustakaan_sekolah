// Hasilkan docs/SKEMA_DATABASE.md dari apps-script/Schema.gs.
//   node tools/schema-doc.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
function loadSchema(dir) {
  const c = {};
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(root, 'apps-script', 'SchemaCommon.gs'), 'utf8'), c);
  vm.runInContext(fs.readFileSync(path.join(root, dir, 'Schema.gs'), 'utf8'), c);
  return c;
}
const ctx = loadSchema('apps-script');
ctx.SCHEMA = ctx.getSchema_();
const central = loadSchema('central-script').getSchema_();

const PURPOSE = {
  SETTINGS: 'Identitas sekolah/perpustakaan dan aturan (key-value)',
  USERS: 'Akun petugas yang dapat login',
  SESSIONS: 'Sesi login (hanya hash token yang disimpan)',
  TAHUN_PELAJARAN: 'Tahun pelajaran',
  KELAS: 'Tingkat dan rombongan belajar',
  KATEGORI: 'Kategori/klasifikasi buku',
  BUKU: 'Data bibliografi judul buku',
  EKSEMPLAR: 'Salinan fisik dan nomor inventaris',
  ANGGOTA: 'Data anggota (siswa, guru, tendik, lainnya)',
  PEMINJAMAN: 'Header transaksi peminjaman',
  DETAIL_PINJAM: 'Eksemplar per transaksi peminjaman',
  PENGEMBALIAN: 'Data pengembalian',
  KUNJUNGAN: 'Kunjungan perpustakaan',
  PENGADAAN: 'Header pengadaan/perolehan',
  DETAIL_PENGADAAN: 'Daftar buku dalam pengadaan',
  PENERIMAAN: 'Penerimaan buku',
  STOCK_OPNAME: 'Sesi pemeriksaan fisik',
  DETAIL_STOCK_OPNAME: 'Hasil pemeriksaan per eksemplar',
  KONDISI_BUKU: 'Riwayat perubahan kondisi/status eksemplar',
  PENGHAPUSAN: 'Usulan dan status penghapusan',
  PROGRAM_KERJA: 'Program kerja perpustakaan',
  KEGIATAN: 'Kegiatan literasi',
  DOKUMENTASI: 'Metadata file dokumentasi',
  EVALUASI: 'Evaluasi dan tindak lanjut',
  SARPRAS: 'Sarana-prasarana',
  TENAGA: 'Data tenaga perpustakaan',
  PELATIHAN: 'Pelatihan/pengembangan kompetensi',
  KERJA_SAMA: 'Kerja sama',
  ARSIP_LAPORAN: 'Metadata laporan yang diarsipkan',
  BACKUP_LOG: 'Catatan backup',
  LOG_AKTIVITAS: 'Jejak aktivitas',
  HARI_LIBUR: 'Kalender hari libur (1.1)',
  DISTRIBUSI_PAKET: 'Distribusi buku paket per kelas (1.1)',
  PINJAM_KELAS: 'Peminjaman ke kelas / pojok baca (1.1)',
  DETAIL_PINJAM_KELAS: 'Eksemplar per peminjaman kelas (1.1)',
  PERPANJANGAN: 'Riwayat perpanjangan pinjaman (1.1)',
  BEBAS_PUSTAKA: 'Surat keterangan bebas pustaka (1.1)',
  BUKU_TAMU: 'Pengunjung bukan anggota (1.1)',
  BACA_DI_TEMPAT: 'Buku yang dibaca di tempat (1.1)',
  JENIS_KOLEKSI: 'Jenis koleksi (1.1)',
  BERSERI: 'Judul terbitan berseri (1.1)',
  EDISI_BERSERI: 'Kedatangan edisi terbitan berseri (1.1)',
  PERAWATAN: 'Perawatan & pelestarian koleksi (1.1)',
  USULAN_BUKU: 'Usulan judul buku (1.1)',
  DOKUMEN_LEMBAGA: 'Dokumen kelembagaan (1.1)',
  INDIKATOR_AKREDITASI: 'Komponen/indikator akreditasi (1.1)',
  BUKTI_AKREDITASI: 'Bukti per indikator akreditasi (1.1)',
  STANDAR: 'Indikator cek pemenuhan standar (1.1)',
  JURNAL_HARIAN: 'Jurnal harian petugas (1.1)',
};

let md = `# Skema Database (Google Sheets)

> Dihasilkan otomatis dari \`apps-script/Schema.gs\` dengan \`node tools/schema-doc.mjs\`. Jangan diedit manual.

Satu spreadsheet = satu sekolah. Baris 1 setiap sheet adalah header; kolom diakses berdasarkan nama header.
Kolom \`createdAt/createdBy/updatedAt/updatedBy\` adalah kolom audit.

| Tipe | Penyimpanan di sel |
|---|---|
| string | teks biasa (format \`@\`) |
| number | angka |
| bool | TRUE/FALSE |
| date | teks \`YYYY-MM-DD\` (zona waktu Asia/Jakarta) |
| datetime | teks ISO 8601 UTC, mis. \`2026-12-02T03:15:00.000Z\` |
| json | teks JSON |

## Daftar sheet

| Sheet | Kegunaan | Jumlah kolom |
|---|---|---|
`;
const names = Object.keys(ctx.SCHEMA);
for (const n of names) md += `| [${n}](#${n.toLowerCase()}) | ${PURPOSE[n] || ''} | ${ctx.SCHEMA[n].length} |\n`;
for (const n of names) {
  md += `\n## ${n}\n\n${PURPOSE[n] || ''}\n\n| Kolom | Tipe |\n|---|---|\n`;
  for (const spec of ctx.SCHEMA[n]) {
    const [name, type = 'string'] = spec.split(':');
    md += `| \`${name}\` | ${type} |\n`;
  }
}
md += `\n## Nilai awal SETTINGS\n\n| Key | Default |\n|---|---|\n`;
for (const [k, v] of Object.entries(ctx.DEFAULT_SETTINGS)) md += `| \`${k}\` | ${v === '' ? '_(kosong)_' : `\`${v}\``} |\n`;

md += `\n---\n\n# Spreadsheet Pusat Lisensi (milik penyedia aplikasi)\n\nBerisi sheet USERS, SESSIONS, dan LOG_AKTIVITAS dengan kolom yang sama seperti di atas, ditambah:\n`;
md += `\n## LISENSI\n\nDaftar lisensi sekolah. Kolom \`instanceId\` sampai \`jumlahAkun\` diisi otomatis saat sekolah melakukan aktivasi/pengecekan.\n\n| Kolom | Tipe |\n|---|---|\n`;
for (const spec of central.LISENSI) {
  const [name, type = 'string'] = spec.split(':');
  md += `| \`${name}\` | ${type} |\n`;
}
md += `\n## PENJUALAN\n\nData pembelian, satu baris per lisensi. Dibuat otomatis saat pembelian pertama dicatat.\n\n| Kolom | Tipe |\n|---|---|\n`;
for (const spec of central.PENJUALAN) {
  const [name, type = 'string'] = spec.split(':');
  md += `| \`${name}\` | ${type} |\n`;
}

fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs', 'SKEMA_DATABASE.md'), md);
console.log(`docs/SKEMA_DATABASE.md ditulis (${names.length} sheet).`);
