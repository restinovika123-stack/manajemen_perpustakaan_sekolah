// Server pengembangan lokal: frontend + backend sekolah tiruan + Pusat Lisensi tiruan.
// Backend tiruan menjalankan kode Apps Script yang sebenarnya di atas tiruan
// SpreadsheetApp (data hanya di memori, hilang saat server berhenti).
//
//   node tools/dev-server.mjs
//   Aplikasi sekolah : http://localhost:8787            URL Web App: http://localhost:8787/mock/exec
//   Panel super admin: http://localhost:8787/pusat/     URL Pusat  : http://localhost:8787/mock-pusat/exec
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createBackend } from '../tests/gas-mock.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', 'frontend');
const PORT = Number(process.env.PORT || 8787);

execFileSync(process.execPath, [path.join(__dirname, 'build-gs.mjs')], { stdio: 'ignore' });

// Pusat Lisensi
const pusat = createBackend({ bundle: path.join(__dirname, '..', 'dist', 'Pusat.gs') });
const pusatSetup = pusat.context.setupPusat_();

// Sekolah, terhubung ke pusat tiruan
const LICENSE_URL = 'https://script.google.com/macros/s/DEV_PUSAT_LOKAL_0000000000/exec';
const sekolah = createBackend({
  urlFetch: (url, opt) => ({ code: 200, body: pusat.context.doPost({ postData: { contents: opt.payload } }).getContent() }),
});
sekolah.context.APP.LICENSE_SERVER_URL = LICENSE_URL;
const sekolahSetup = sekolah.context.setupDatabase_();

// Buat satu lisensi demo lewat jalur yang sama dengan panel, lalu aktifkan di sekolah.
const devAdmin = pusat.context.Table_('USERS').all()[0];
const demo = pusat.context.licensesCreate_({ namaPemegang: 'Sekolah Demo', kontak: '-', namaSekolah: 'SMP Negeri 2 Contoh' },
  { user: devAdmin });
sekolah.context.activateLicense_(demo.license.kodeLisensi);
if (process.env.SEED !== '0') seedDemo(sekolah.context);

/** Data contoh agar dashboard tidak kosong saat pengembangan (matikan dengan SEED=0). */
function seedDemo(g) {
  const ctx = { user: g.Table_('USERS').all()[0], requestId: '' };
  const today = g.todayLocal_();
  const tp = g.tahunCreate_({ nama: '2026/2027', tanggalMulai: '2026-07-13', tanggalSelesai: '2027-06-30', aktif: true }, ctx).item;
  const kelas = g.kelasCreate_({ tahunId: tp.tahunId, tingkat: '4', namaRombel: '4A', waliKelas: 'Ibu Sari' }, ctx).item;
  const kat = g.kategoriCreate_({ kode: '800', nama: 'Fiksi' }, ctx).item;
  const jenis = g.masterOptions_().jenisKoleksi.find((j) => j.label === 'Fiksi') || g.masterOptions_().jenisKoleksi[0];
  const judul = [['Petualangan Si Kancil', 'Tim Kancil'], ['IPA untuk SD', 'Budi Santoso'], ['Matematika Dasar', 'Rina Wati'],
    ['Cerita Anak Nusantara', 'Ani Lestari'], ['Laskar Pelangi', 'Andrea Hirata'], ['Bahasa Indonesia Kelas 4', 'Kemdikbud']];
  const copies = judul.map(([j, p]) => g.booksCreate_({ judul: j, pengarang: p, penerbit: 'Penerbit Contoh', tahunTerbit: 2022, kategoriId: kat.kategoriId, jenisKoleksiId: jenis.value,
    eksemplar: { jumlah: 6, tanggalPerolehan: '2026-01-12', sumberPerolehan: 'BOSP', hargaPerolehan: 50000, lokasiRak: 'A-01' } }, ctx).eksemplar);
  const nama = ['Andi Pratama', 'Siti Aminah', 'Budi Hartono', 'Citra Dewi', 'Dimas Saputra', 'Eka Putri', 'Fajar Nugroho', 'Gita Ayu'];
  const members = nama.map((n, i) => g.membersCreate_({ nomorInduk: String(2201 + i), nama: n, jenisAnggota: 'siswa', kelasId: kelas.kelasId }, ctx).item);
  // Peminjaman 7 hari terakhir; sebagian dikembalikan.
  const plan = [[6, [0, 1]], [5, [0, 2]], [4, [1]], [3, [0, 1, 2]], [2, [0, 3]], [1, [2, 4]], [0, [0, 5]]];
  const used = copies.map(() => 0);
  let m = 0;
  plan.forEach(([ago, books]) => {
    const tgl = g.addDays_(today, -ago);
    const codes = books.map((b) => copies[b][used[b]++].nomorInduk);
    const r = g.loansCreate_({ anggotaId: members[m++ % members.length].anggotaId, eksemplar: codes, tanggalPinjam: tgl }, ctx);
    if (ago >= 4) g.returnsProcess_({ pinjamId: r.pinjaman.pinjamId, tanggalKembali: g.addDays_(tgl, 2), items: r.detail.map((d) => ({ detailId: d.detailId })) }, ctx);
  });
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
};

function api(backend, req, res) {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    setTimeout(() => {
      const out = backend.context.doPost({ postData: { contents: body } });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(out.getContent());
    }, 300);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (req.method === 'POST' && url.pathname === '/mock/exec') return api(sekolah, req, res);
  if (req.method === 'POST' && url.pathname === '/mock-pusat/exec') return api(pusat, req, res);

  // /demo/... memakai berkas yang sama dengan aplikasi (sama seperti rewrite di vercel.json).
  const pathname = url.pathname.replace(/^\/demo(?=\/|$)/, '') || '/';
  let file = path.normalize(path.join(ROOT, decodeURIComponent(pathname)));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }

  let content = fs.readFileSync(file);
  if (file.endsWith('.html')) {
    // Izinkan koneksi ke backend tiruan di origin yang sama (hanya di server dev).
    content = Buffer.from(content.toString('utf8').replace('connect-src ', "connect-src 'self' "));
  }
  if (file.endsWith(path.join('js', 'config.js'))) {
    // Panel super admin lokal memakai Pusat tiruan, bukan Pusat Lisensi produksi.
    content = Buffer.from(content.toString('utf8').replace(/CENTRAL_API_URL: '[^']*'/, `CENTRAL_API_URL: 'http://localhost:${PORT}/mock-pusat/exec'`));
  }
  // Video perlu permintaan sebagian (Range) agar bisa digeser.
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (range && file.endsWith('.mp4')) {
    const a = +range[1], z = range[2] ? +range[2] : content.length - 1;
    res.writeHead(206, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${a}-${z}/${content.length}` });
    res.end(content.subarray(a, z + 1));
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(content);
});

server.listen(PORT, () => {
  console.log(`Aplikasi sekolah : http://localhost:${PORT}   (URL Web App: http://localhost:${PORT}/mock/exec)`);
  console.log(`  login admin    : admin / ${sekolahSetup.admin.tempPassword}  (password sementara)`);
  console.log(`Panel super admin: http://localhost:${PORT}/pusat/   (URL Pusat: http://localhost:${PORT}/mock-pusat/exec)`);
  console.log(`  login          : superadmin / ${pusatSetup.admin.tempPassword}  (password sementara)`);
  console.log(`Demo (tanpa server): http://localhost:${PORT}/demo/   (admin / demo1234)`);
  console.log(`Lisensi demo     : ${demo.license.kodeLisensi} (sudah aktif di sekolah tiruan)`);
});
