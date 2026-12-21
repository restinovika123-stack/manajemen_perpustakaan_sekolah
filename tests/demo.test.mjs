// Halaman /demo: backend sekolah berjalan di browser (gas-env.js + gas-bundle.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('gas-bundle.js sinkron dengan dist/Code.gs (jalankan node tools/build-gs.mjs)', () => {
  const code = fs.readFileSync(path.join(root, 'dist', 'Code.gs'), 'utf8');
  const bundle = fs.readFileSync(path.join(root, 'frontend', 'assets', 'js', 'demo', 'gas-bundle.js'), 'utf8');
  assert.ok(bundle.includes(code), 'gas-bundle.js usang — build ulang');
});

test('demo: data contoh, login admin/demo1234, transaksi tersimpan dan bertahan setelah muat ulang', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const b = await import('../frontend/assets/js/demo/backend.js');
  const call = (action, payload = {}, token, requestId) => b.demoCall(JSON.stringify({ action, payload, token, requestId }));

  const login = await call('auth.login', { username: 'admin', password: 'demo1234' });
  assert.equal(login.ok, true, JSON.stringify(login.error));
  assert.equal(login.data.user.mustChangePassword, false);
  const tok = login.data.token;

  const dash = (await call('dashboard.summary', {}, tok)).data;
  assert.ok(dash.judul >= 10 && dash.anggotaAktif >= 10 && dash.terlambat >= 1);
  assert.equal(dash.grafikPinjam.length, 30);

  const k = await call('kategori.create', { kode: '700', nama: 'Kesenian' }, tok, 'req-demo-0001');
  assert.equal(k.ok, true);
  assert.equal(k.meta.saved, true);

  // Simulasi muat ulang halaman: modul baru, data dari localStorage.
  const b2 = await import('../frontend/assets/js/demo/backend.js?reload=1');
  const again = JSON.parse(JSON.stringify(await b2.demoCall(JSON.stringify({ action: 'kategori.list', payload: {}, token: tok }))));
  assert.equal(again.ok, true, JSON.stringify(again.error));
  assert.ok(again.data.items.some((x) => x.nama === 'Kesenian'));

  b2.resetDemo();
  assert.equal(mem.has('psdemo.db'), false);
});
