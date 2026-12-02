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

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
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

  let file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }

  let content = fs.readFileSync(file);
  if (file.endsWith('.html')) {
    // Izinkan koneksi ke backend tiruan di origin yang sama (hanya di server dev).
    content = Buffer.from(content.toString('utf8').replace('connect-src ', "connect-src 'self' "));
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(content);
});

server.listen(PORT, () => {
  console.log(`Aplikasi sekolah : http://localhost:${PORT}   (URL Web App: http://localhost:${PORT}/mock/exec)`);
  console.log(`  login admin    : admin / ${sekolahSetup.admin.tempPassword}  (password sementara)`);
  console.log(`Panel super admin: http://localhost:${PORT}/pusat/   (URL Pusat: http://localhost:${PORT}/mock-pusat/exec)`);
  console.log(`  login          : superadmin / ${pusatSetup.admin.tempPassword}  (password sementara)`);
  console.log(`Lisensi demo     : ${demo.license.kodeLisensi} (sudah aktif di sekolah tiruan)`);
});
