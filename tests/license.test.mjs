// Tes integrasi Pusat Lisensi (dist/Pusat.gs) ↔ backend sekolah (apps-script/).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createBackend } from './gas-mock.mjs';

const root = path.resolve(import.meta.dirname, '..');
execFileSync(process.execPath, [path.join(root, 'tools', 'build-gs.mjs')], { cwd: root });
const PUSAT = path.join(root, 'dist', 'Pusat.gs');
const PW = 'SuperAman2026';
const CENTRAL_URL = 'https://script.google.com/macros/s/PUSAT_TES_1234567890abcdef/exec';

function setupCentral() {
  const c = createBackend({ bundle: PUSAT });
  const { admin } = c.context.setupPusat_();
  const t = c.call('auth.login', { username: 'superadmin', password: admin.tempPassword }).data.token;
  assert.equal(c.call('auth.changePassword', { oldPassword: admin.tempPassword, newPassword: PW }, t).ok, true);
  return { c, token: t };
}

/** Sekolah yang terhubung ke pusat; network.up = false mensimulasikan pusat tidak terjangkau. */
function newSchool(central, network = { up: true }) {
  const s = createBackend({
    urlFetch: (url, opt) => {
      assert.equal(url, CENTRAL_URL);
      if (!network.up) throw new Error('DNS error');
      const out = central.context.doPost({ postData: { contents: opt.payload } });
      return { code: 200, body: out.getContent() };
    },
  });
  s.context.APP.LICENSE_SERVER_URL = CENTRAL_URL;
  const { admin } = s.context.setupDatabase_();
  return { s, admin, network };
}

function loginSchool({ s, admin }) {
  return s.call('auth.login', { username: 'admin', password: admin.tempPassword });
}

function createLicense(c, token, extra = {}) {
  const r = c.call('licenses.create', { namaPemegang: 'Bu Rina', kontak: '08xx', namaSekolah: 'SMPN 2 Contoh', ...extra }, token);
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.data.license;
}

test('pusat: setup membuat superadmin; aksi pengelolaan butuh login', () => {
  const { c, token } = setupCentral();
  assert.equal(c.call('system.info').data.kind, 'pusat');
  assert.equal(c.call('licenses.list').error.code, 'UNAUTHENTICATED');
  const list = c.call('licenses.list', {}, token);
  assert.equal(list.ok, true);
  assert.equal(list.data.summary.total, 0);
});

test('pusat: siapkanPusat dari editor mencetak kredensial ke log, idempoten', () => {
  const c = createBackend({ bundle: PUSAT });
  c.context.siapkanPusat();
  const log1 = c.logs.map((l) => l[1]).join('\n');
  assert.match(log1, /username: superadmin \| password sementara: \w{10}/);
  c.logs.length = 0;
  c.context.siapkanPusat();
  assert.match(c.logs.map((l) => l[1]).join('\n'), /sudah ada/);
  assert.equal(c.ss.getSheetByName('USERS').rowsAsObjects().length, 1);
  c.context.resetPasswordSuperadmin();
  assert.match(c.logs.at(-1)[1], /Password sementara superadmin: \w{10}/);
});

test('kode lisensi berformat PSTK-XXXX-XXXX-XXXX-XXXX dan unik', () => {
  const { c, token } = setupCentral();
  const codes = new Set();
  for (let i = 0; i < 20; i++) {
    const l = createLicense(c, token);
    assert.match(l.kodeLisensi, /^PSTK(-[A-HJ-NP-Z2-9]{4}){4}$/);
    codes.add(l.kodeLisensi);
  }
  assert.equal(codes.size, 20);
});

test('sekolah tanpa lisensi tidak bisa login, tetapi system.info tetap jalan', () => {
  const { c } = setupCentral();
  const school = newSchool(c);
  assert.equal(school.s.call('system.info').data.license.status, 'belum_aktif');
  assert.equal(loginSchool(school).error.code, 'LICENSE_REQUIRED');
});

test('aktivasi: format salah, kode tak dikenal, lalu kode benar', () => {
  const { c, token } = setupCentral();
  const lic = createLicense(c, token);
  const school = newSchool(c);
  assert.throws(() => school.s.context.activateLicense_('ABC'), /Format kode lisensi/);
  assert.throws(() => school.s.context.activateLicense_('PSTK-AAAA-AAAA-AAAA-AAAA'), /tidak dikenal/);
  school.s.context.activateLicense_(lic.kodeLisensi.toLowerCase());
  assert.equal(loginSchool(school).ok, true);

  const view = c.call('licenses.list', {}, token).data.items[0];
  assert.equal(view.terikat, true);
  assert.equal(view.lastVersion, school.s.context.APP.VERSION);
  assert.ok(!('instanceId' in view), 'instanceId tidak dikirim ke panel');
});

test('satu kode tidak bisa dipakai di dua spreadsheet; resetBinding memindahkan lisensi', () => {
  const { c, token } = setupCentral();
  const lic = createLicense(c, token);
  const a = newSchool(c);
  const b = newSchool(c);
  a.s.context.activateLicense_(lic.kodeLisensi);
  assert.throws(() => b.s.context.activateLicense_(lic.kodeLisensi), /sudah terpasang di spreadsheet lain/);

  assert.equal(c.call('licenses.resetBinding', { lisensiId: lic.lisensiId }, token).ok, true);
  b.s.context.activateLicense_(lic.kodeLisensi);
  assert.equal(loginSchool(b).ok, true);
  // Spreadsheet lama kini ditolak saat pengecekan berikutnya.
  a.s.clock.offsetMs += 13 * 3600 * 1000;
  assert.equal(loginSchool(a).error.code, 'LICENSE_INACTIVE');
});

test('nonaktifkan lisensi berlaku pada pengecekan berikutnya; aktifkan kembali memulihkan', () => {
  const { c, token } = setupCentral();
  const lic = createLicense(c, token);
  const school = newSchool(c);
  school.s.context.activateLicense_(lic.kodeLisensi);
  assert.equal(c.call('licenses.update', { lisensiId: lic.lisensiId, status: 'nonaktif' }, token).ok, true);

  assert.equal(loginSchool(school).ok, true, 'masih memakai status cache sebelum 12 jam');
  school.s.clock.offsetMs += 13 * 3600 * 1000;
  const blocked = loginSchool(school);
  assert.equal(blocked.error.code, 'LICENSE_INACTIVE');
  assert.match(blocked.error.message, /dinonaktifkan/);

  c.call('licenses.update', { lisensiId: lic.lisensiId, status: 'aktif' }, token);
  school.s.clock.offsetMs += 13 * 3600 * 1000;
  assert.equal(loginSchool(school).ok, true);
});

test('lisensi kedaluwarsa ditolak; perpanjangan memulihkan', () => {
  const { c, token } = setupCentral();
  const lic = createLicense(c, token, { berlakuSampai: '2000-01-01' });
  const school = newSchool(c);
  assert.throws(() => school.s.context.activateLicense_(lic.kodeLisensi), /berakhir pada 2000-01-01/);
  c.call('licenses.update', { lisensiId: lic.lisensiId, berlakuSampai: '2999-12-31' }, token);
  school.s.context.activateLicense_(lic.kodeLisensi);
  assert.equal(loginSchool(school).ok, true);
  assert.equal(c.call('licenses.list', {}, token).data.summary.aktif, 1);
});

test('pusat tidak terjangkau: tetap jalan selama masa toleransi 7 hari, lalu ditolak', () => {
  const { c, token } = setupCentral();
  const lic = createLicense(c, token);
  const school = newSchool(c);
  school.s.context.activateLicense_(lic.kodeLisensi);
  school.network.up = false;
  school.s.clock.offsetMs += 3 * 86400 * 1000;
  assert.equal(loginSchool(school).ok, true, 'hari ke-3 tanpa pusat masih boleh');
  school.s.clock.offsetMs += 5 * 86400 * 1000;
  assert.equal(loginSchool(school).error.code, 'LICENSE_INACTIVE', 'hari ke-8 ditolak');
  school.network.up = true;
  school.s.clock.offsetMs += 3600 * 1000;
  assert.equal(loginSchool(school).ok, true, 'pulih setelah pusat terjangkau lagi');
});

test('peran operator: kelola lisensi, tetapi tidak bisa kelola akun atau melepas ikatan', () => {
  const { c, token } = setupCentral();
  const op = c.call('users.create', { username: 'operator1', nama: 'Operator', role: 'operator' }, token);
  assert.equal(op.ok, true, JSON.stringify(op));
  const ot = c.call('auth.login', { username: 'operator1', password: op.data.tempPassword }).data.token;
  c.call('auth.changePassword', { oldPassword: op.data.tempPassword, newPassword: 'OperatorAman1' }, ot);
  const lic = createLicense(c, ot);
  assert.equal(c.call('users.list', {}, ot).error.code, 'FORBIDDEN');
  assert.equal(c.call('licenses.resetBinding', { lisensiId: lic.lisensiId }, ot).error.code, 'FORBIDDEN');
  assert.equal(c.call('activity.list', {}, token).ok, true);
});

test('license.peek (installer): cek kode tanpa mengikat dan tanpa membocorkan data pemegang', () => {
  const { c, token } = setupCentral();
  const lic = createLicense(c, token);
  const before = JSON.stringify(c.ss.getSheetByName('LISENSI').data);
  const peek = c.call('license.peek', { kodeLisensi: ' ' + lic.kodeLisensi.toLowerCase() + ' ' });
  assert.equal(peek.ok, true);
  assert.equal(peek.data.status, 'aktif');
  assert.equal(peek.data.terpakai, false);
  assert.ok(!('namaPemegang' in peek.data) && !('kontak' in peek.data));
  assert.equal(JSON.stringify(c.ss.getSheetByName('LISENSI').data), before, 'peek tidak mengubah data');
  assert.equal(c.call('license.peek', { kodeLisensi: 'PSTK-AAAA-AAAA-AAAA-AAAA' }).data.status, 'tidak_dikenal');
  assert.equal(c.call('license.peek', { kodeLisensi: 'asal' }).data.status, 'tidak_dikenal');

  const school = newSchool(c);
  school.s.context.activateLicense_(lic.kodeLisensi);
  assert.equal(c.call('license.peek', { kodeLisensi: lic.kodeLisensi }).data.terpakai, true);
});

test('installer sekolah: tautan "Buka aplikasi" dan status pemasangan', () => {
  const { c } = setupCentral();
  const school = newSchool(c);
  const ctx = school.s.context;
  ctx.APP.APP_URL = 'https://pustaka-sekolah.pages.dev/';
  const url = 'https://script.google.com/macros/s/AKfycbTes1234567890abcdef/exec';
  assert.equal(ctx.buildAppLink_(url), 'https://pustaka-sekolah.pages.dev/#/hubungkan?api=' + encodeURIComponent(url) + '&auto=1');
  assert.equal(ctx.buildAppLink_('https://script.google.com/macros/s/AKfycbTes1234567890abcdef/dev'), '', 'URL /dev ditolak');
  assert.equal(ctx.buildAppLink_('https://evil.example/exec'), '');
  const st = ctx.installerStatus();
  assert.equal(st.setupComplete, true);
  assert.equal(st.webAppUrl, '', 'belum di-deploy di mock');
  const html = ctx.installDialogHtml_({ username: 'admin', tempPassword: 'Ab3<x>' }, 'SCRIPT_ID');
  assert.ok(html.includes('Ab3&lt;x&gt;'), 'password di-escape');
  assert.ok(html.includes('/home/projects/SCRIPT_ID/edit'));
});

test('data yang dikirim sekolah ke pusat terbatas (tanpa data perpustakaan)', () => {
  const { c, token } = setupCentral();
  const lic = createLicense(c, token);
  const sent = [];
  const s = createBackend({
    urlFetch: (url, opt) => {
      sent.push(JSON.parse(opt.payload));
      return { code: 200, body: c.context.doPost({ postData: { contents: opt.payload } }).getContent() };
    },
  });
  s.context.APP.LICENSE_SERVER_URL = CENTRAL_URL;
  s.context.setupDatabase_();
  s.context.activateLicense_(lic.kodeLisensi);
  assert.deepEqual(Object.keys(sent[0].payload).sort(),
    ['instanceId', 'jumlahAkun', 'kodeLisensi', 'namaSekolah', 'npsn', 'version'].sort());
});

// ---------- Penjualan ----------
function pusat({ lama = false } = {}) {
  const c = createBackend({ bundle: PUSAT });
  const g = c.context;
  if (lama) { // Pusat versi lama: sheet PENJUALAN belum pernah ada.
    const asli = g.getSchema_;
    g.getSchema_ = () => { const s = { ...asli() }; delete s.PENJUALAN; return s; };
    g.__asli = asli;
  }
  const { admin } = g.setupPusat_();
  if (lama) g.getSchema_ = g.__asli;
  const t = c.call('auth.login', { username: 'superadmin', password: admin.tempPassword }).data.token;
  assert.equal(c.call('auth.changePassword', { oldPassword: admin.tempPassword, newPassword: 'SuperAman2026' }, t).ok, true);
  return { c, call: (a, p) => c.call(a, p, t) };
}
const beli = { namaPemegang: 'Bu Rina', kontak: '081234567890', harga: '99000', tanggalBayar: '2026-12-20', nomorPesanan: 'LYNK-1' };

test('penjualan: tercatat saat lisensi dibuat, bisa diubah dan ditandai refund', () => {
  const { call } = pusat();
  const lic = call('licenses.create', beli).data.license;
  assert.deepEqual({ ...lic.penjualan }, { harga: 99000, tanggalBayar: '2026-12-20', nomorPesanan: 'LYNK-1', statusBayar: 'lunas' });
  const r = call('licenses.update', { lisensiId: lic.lisensiId, harga: 99000, tanggalBayar: '2026-12-20', nomorPesanan: 'LYNK-1', statusBayar: 'refund' });
  assert.equal(r.data.license.penjualan.statusBayar, 'refund');
  // Mengubah data lain tidak menghapus penjualan.
  assert.equal(call('licenses.update', { lisensiId: lic.lisensiId, status: 'nonaktif' }).data.license.penjualan.harga, 99000);
  const list = call('licenses.list', {}).data;
  assert.ok(list.fitur.includes('penjualan'));
  assert.equal(list.items[0].penjualan.nomorPesanan, 'LYNK-1');
  assert.equal(call('licenses.update', { lisensiId: lic.lisensiId, harga: '', tanggalBayar: '', nomorPesanan: '' }).data.license.penjualan, null);
  assert.equal(call('licenses.list', {}).data.items[0].penjualan, null);
});

test('penjualan: isian keliru ditolak tanpa membuat lisensi', () => {
  const { call } = pusat();
  for (const x of [{ harga: '99.000' }, { harga: '-1' }, { harga: '', nomorPesanan: 'A' }, { statusBayar: 'utang' }, { tanggalBayar: '20/12/2026' }]) {
    assert.equal(call('licenses.create', { ...beli, ...x }).error.code, 'VALIDATION', JSON.stringify(x));
  }
  assert.equal(call('licenses.list', {}).data.items.length, 0);
});

test('pusat lama yang baru diperbarui: daftar & cek lisensi tetap jalan, sheet dibuat saat pertama mencatat', () => {
  const { c, call } = pusat({ lama: true });
  const ada = () => !!c.context.getSpreadsheet_().getSheetByName('PENJUALAN');
  const { kodeLisensi, lisensiId } = call('licenses.create', { namaPemegang: 'Pak Budi', kontak: '081234567890' }).data.license;
  assert.equal(ada(), false);
  assert.equal(call('licenses.list', {}).data.items[0].penjualan, null);
  assert.equal(c.call('license.check', { kodeLisensi, instanceId: '0f8fad5b-d9cb-469f-a165-70867728950e' }).data.status, 'aktif');
  const r = call('licenses.update', { lisensiId, harga: 99000 });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(ada(), true);
  assert.equal(call('licenses.list', {}).data.items[0].penjualan.harga, 99000);
  assert.equal(call('licenses.list', {}).data.items[0].terikat, true);
});
