// Salin video panduan ke frontend/panduan/video dan tulis daftarnya di halaman panduan (di antara penanda VIDEO).
//   node video/alat/pasang.mjs
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const D = path.dirname(fileURLToPath(import.meta.url)), K = path.join(D, '../keluaran'), P = path.join(D, '../../frontend/panduan'), V = path.join(P, 'video');
const J = [['01-mengenal-aplikasi', 'Mengenal aplikasi', 'Login, dashboard, menu, dan instal ke perangkat'], ['02-data-master', 'Data Master', 'Kategori, buku, kelas, anggota, label, dan kartu'], ['03-transaksi', 'Transaksi', 'Pinjam, kembali, buku paket, denda, bebas pustaka'],
  ['04-kunjungan-layanan', 'Kunjungan & Layanan', 'Kunjungan anggota, buku tamu, baca di tempat'], ['05-inventaris-pengadaan', 'Inventaris & Pengadaan', 'Usulan, pengadaan, stock opname, penghapusan'], ['06-program-kegiatan', 'Program & Kegiatan', 'Program kerja, kegiatan literasi, peringkat pembaca'],
  ['07-sarana-tenaga', 'Sarana & Tenaga', 'Sarana, petugas, pelatihan, jurnal harian'], ['08-akreditasi', 'Akreditasi', 'Dokumen, bukti fisik, cek standar'], ['09-pusat-laporan', 'Pusat Laporan', 'Membuat, mencetak, dan mengarsipkan laporan'], ['10-pengaturan', 'Pengaturan (admin)', 'Profil, hari libur, cetak, backup, akun petugas']];
const e = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), m = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
fs.mkdirSync(V, { recursive: true });
const li = J.map(([n, t, d], i) => { const x = JSON.parse(fs.readFileSync(`${K}/${n}.json`, 'utf8')); fs.copyFileSync(`${K}/${n}.mp4`, `${V}/${n}.mp4`);
  const f = spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', '6', '-i', `${V}/${n}.mp4`, '-frames:v', '1', '-vf', 'crop=1920:960:0:0,pad=1920:1080:0:60:color=0x14254a,scale=960:-2', '-q:v', '5', `${V}/${n}.jpg`]); if (f.status) throw Error(String(f.stderr));
  return `          <li><a class="vd" href="video/${n}.mp4" data-bab="${e(JSON.stringify(x.bab))}"><img src="video/${n}.jpg" alt="" width="144" height="81" loading="lazy"><span><b>${i + 1}. ${e(t)}</b><small>${e(d)}</small></span><time>${m(x.detik)}</time></a></li>`; });
const f = `${P}/index.html`; const s = fs.readFileSync(f, 'utf8'), a = s.indexOf('<!-- VIDEO -->'), z = s.indexOf('<!-- /VIDEO -->'); if (a < 0 || z < 0) throw Error('penanda VIDEO tidak ada');
fs.writeFileSync(f, s.slice(0, a) + '<!-- VIDEO -->\n' + li.join('\n') + '\n          ' + s.slice(z));
console.log(J.length, 'video dipasang,', (fs.readdirSync(V).reduce((n, x) => n + fs.statSync(`${V}/${x}`).size, 0) / 1e6).toFixed(1), 'MB');
