// Server pengembangan lokal: menyajikan frontend + backend tiruan.
// Backend tiruan menjalankan kode apps-script/*.gs yang sebenarnya di atas
// tiruan SpreadsheetApp (data hanya di memori, hilang saat server berhenti).
//
//   node tools/dev-server.mjs            → http://localhost:8787
//   URL Web App untuk layar "Hubungkan":  http://localhost:8787/mock/exec
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBackend } from '../tests/gas-mock.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', 'frontend');
const PORT = Number(process.env.PORT || 8787);

const backend = createBackend();
const setup = backend.context.setupDatabase_();

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname === '/mock/exec' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      // Jeda kecil agar indikator proses di UI terlihat seperti di Apps Script sungguhan.
      setTimeout(() => {
        const out = backend.context.doPost({ postData: { contents: body } });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(out.getContent());
      }, 300);
    });
    return;
  }

  let file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }

  let content = fs.readFileSync(file);
  if (file.endsWith('index.html')) {
    // Izinkan koneksi ke backend tiruan di origin yang sama (hanya di server dev).
    content = Buffer.from(content.toString('utf8').replace('connect-src ', "connect-src 'self' "));
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(content);
});

server.listen(PORT, () => {
  console.log(`Frontend      : http://localhost:${PORT}`);
  console.log(`URL Web App   : http://localhost:${PORT}/mock/exec`);
  console.log(`Login admin   : admin / ${setup.admin.tempPassword}  (password sementara)`);
});
