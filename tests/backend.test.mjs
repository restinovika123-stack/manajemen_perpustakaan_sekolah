// Jalankan: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createBackend } from './gas-mock.mjs';

const NEW_PW = 'Perpus2026baru';

/** Sekolah baru yang sudah di-setup, admin sudah ganti password dan login. */
function setupSchool() {
  const b = createBackend();
  const setup = b.context.setupDatabase_();
  const login = b.call('auth.login', { username: 'admin', password: setup.admin.tempPassword });
  assert.equal(login.ok, true, JSON.stringify(login));
  const changed = b.call('auth.changePassword', { oldPassword: setup.admin.tempPassword, newPassword: NEW_PW }, login.data.token);
  assert.equal(changed.ok, true, JSON.stringify(changed));
  return { b, token: login.data.token, setup };
}

test('PBKDF2 backend identik dengan crypto.pbkdf2Sync Node', () => {
  const b = createBackend();
  const got = b.context.pbkdf2Sha256Hex_('rahasia123', 'garam+merica', 50);
  const expected = crypto.pbkdf2Sync('rahasia123', 'garam+merica', 50, 32, 'sha256').toString('hex');
  assert.equal(got, expected);
});

test('sebelum setup: system.info memberi tahu, aksi lain ditolak NOT_SETUP', () => {
  const b = createBackend();
  const info = b.call('system.info');
  assert.equal(info.ok, true);
  assert.equal(info.data.setupComplete, false);
  const login = b.call('auth.login', { username: 'admin', password: 'x' });
  assert.equal(login.error.code, 'NOT_SETUP');
});

test('setup membuat semua sheet + admin, dan idempoten', () => {
  const b = createBackend();
  const r1 = b.context.setupDatabase_();
  const schemaNames = Object.keys(b.context.getSchema_());
  assert.equal(r1.sheetsCreated, schemaNames.length);
  assert.ok(r1.admin && r1.admin.tempPassword.length === 10);
  for (const n of schemaNames) assert.ok(b.ss.getSheetByName(n), `sheet ${n} ada`);

  const r2 = b.context.setupDatabase_();
  assert.equal(r2.sheetsCreated, 0);
  assert.equal(r2.columnsAdded, 0);
  assert.equal(r2.admin, null, 'admin tidak dibuat dua kali');
  assert.equal(b.ss.getSheetByName('USERS').rowsAsObjects().length, 1);
  const keys = b.ss.getSheetByName('SETTINGS').rowsAsObjects().map((r) => r.key);
  assert.equal(new Set(keys).size, keys.length, 'SETTINGS tidak duplikat');
  assert.equal(b.ss.getSheetByName('JENIS_KOLEKSI').rowsAsObjects().length, 8, 'jenis koleksi bawaan sekali saja');
  for (const n of ['HARI_LIBUR', 'DISTRIBUSI_PAKET', 'BEBAS_PUSTAKA', 'BUKTI_AKREDITASI', 'JURNAL_HARIAN']) {
    assert.ok(b.ss.getSheetByName(n), `sheet revisi 1.1 ${n} ada`);
  }
  assert.equal(b.context.checkSchema_().problems.length, 0);
});

test('setup menambah kolom yang hilang tanpa menghapus data', () => {
  const b = createBackend();
  b.context.setupDatabase_();
  const sheet = b.ss.getSheetByName('KATEGORI');
  sheet.data.push(['KAT-1', '000', 'Umum']); // isi 3 kolom pertama
  // Simulasikan template lama: hapus header kolom terakhir.
  const header = sheet.data[0];
  header.pop();
  assert.ok(b.context.checkSchema_().problems.length > 0);
  const r = b.context.setupDatabase_();
  assert.equal(r.columnsAdded, 1);
  assert.equal(sheet.data[1][2], 'Umum');
});

test('upgrade skema v1 → v2: sheet & kolom baru ditambahkan, data lama utuh', () => {
  const b = createBackend();
  b.context.setupDatabase_();
  // Simulasikan database versi 1: hapus sheet baru dan kolom tambahan BUKU.
  b.ss.sheets.delete('HARI_LIBUR');
  b.ss.sheets.delete('JURNAL_HARIAN');
  const buku = b.ss.getSheetByName('BUKU');
  const header = buku.data[0];
  const cut = header.indexOf('jenisKoleksiId');
  buku.data[0] = header.slice(0, cut);
  buku.data.push(['BK-1', '899', '978-1', 'Laskar Pelangi']);
  const r = b.context.setupDatabase_();
  assert.equal(r.sheetsCreated, 2);
  const s = b.context.getSchema_();
  const removed = header.length - cut; // kolom 1.1 + kolom audit yang ada setelahnya
  assert.equal(r.columnsAdded, removed + s.HARI_LIBUR.length + s.JURNAL_HARIAN.length, 'kolom BUKU + header 2 sheet baru');
  assert.equal(buku.data[1][3], 'Laskar Pelangi');
  assert.equal(b.context.checkSchema_().problems.length, 0);
});

test('password tidak disimpan sebagai teks; token tidak disimpan mentah', () => {
  const { b, token } = setupSchool();
  const users = b.ss.getSheetByName('USERS').rowsAsObjects();
  assert.ok(!JSON.stringify(b.ss.getSheetByName('USERS').data).includes(NEW_PW));
  assert.match(users[0].passwordHash, /^[0-9a-f]{64}$/);
  const sessionsJson = JSON.stringify(b.ss.getSheetByName('SESSIONS').data);
  assert.ok(!sessionsJson.includes(token));
  assert.ok(sessionsJson.includes(crypto.createHash('sha256').update(token).digest('hex')));
  const logJson = JSON.stringify(b.ss.getSheetByName('LOG_AKTIVITAS').data);
  assert.ok(!logJson.includes(token) && !logJson.includes(NEW_PW));
});

test('akun dengan password sementara hanya boleh ganti password', () => {
  const b = createBackend();
  const { admin } = b.context.setupDatabase_();
  const login = b.call('auth.login', { username: 'ADMIN ', password: admin.tempPassword });
  assert.equal(login.ok, true);
  assert.equal(login.data.mustChangePassword, true);
  const t = login.data.token;
  assert.equal(b.call('settings.get', {}, t).error.code, 'PASSWORD_CHANGE_REQUIRED');
  assert.equal(b.call('auth.me', {}, t).ok, true);
  const weak = b.call('auth.changePassword', { oldPassword: admin.tempPassword, newPassword: 'pendek' }, t);
  assert.equal(weak.error.code, 'VALIDATION');
  const ok = b.call('auth.changePassword', { oldPassword: admin.tempPassword, newPassword: NEW_PW }, t);
  assert.equal(ok.ok, true);
  assert.equal(b.call('settings.get', {}, t).ok, true);
});

test('login salah: pesan generik, akun terkunci setelah 5 kali, terbuka setelah 15 menit', () => {
  const { b } = setupSchool();
  const unknown = b.call('auth.login', { username: 'tidakada', password: 'x' });
  const wrong = b.call('auth.login', { username: 'admin', password: 'salah' });
  assert.equal(unknown.error.message, wrong.error.message, 'tidak membocorkan username valid');
  for (let i = 0; i < 4; i++) b.call('auth.login', { username: 'admin', password: 'salah' });
  const locked = b.call('auth.login', { username: 'admin', password: NEW_PW });
  assert.equal(locked.error.code, 'LOCKED');
  b.clock.offsetMs += 16 * 60 * 1000;
  assert.equal(b.call('auth.login', { username: 'admin', password: NEW_PW }).ok, true);
});

test('sesi: tanpa token / token palsu ditolak, logout mencabut sesi, kedaluwarsa setelah 8 jam', () => {
  const { b, token } = setupSchool();
  assert.equal(b.call('settings.get', {}).error.code, 'UNAUTHENTICATED');
  assert.equal(b.call('settings.get', {}, 'a'.repeat(64)).error.code, 'UNAUTHENTICATED');
  assert.equal(b.call('settings.get', {}, token).ok, true);

  const login2 = b.call('auth.login', { username: 'admin', password: NEW_PW });
  const t2 = login2.data.token;
  assert.equal(b.call('auth.logout', {}, t2).ok, true);
  assert.equal(b.call('auth.me', {}, t2).error.code, 'UNAUTHENTICATED');
  b.cache.store.clear(); // pastikan pencabutan juga berlaku dari sheet, bukan hanya cache
  assert.equal(b.call('auth.me', {}, t2).error.code, 'UNAUTHENTICATED');

  b.clock.offsetMs += 8 * 3600 * 1000 + 1000;
  assert.equal(b.call('auth.me', {}, token).error.code, 'UNAUTHENTICATED');
});

test('ganti password mencabut sesi lain', () => {
  const { b, token } = setupSchool();
  const other = b.call('auth.login', { username: 'admin', password: NEW_PW }).data.token;
  assert.equal(b.call('auth.changePassword', { oldPassword: NEW_PW, newPassword: 'LebihBaru99' }, token).ok, true);
  assert.equal(b.call('auth.me', {}, other).error.code, 'UNAUTHENTICATED');
  assert.equal(b.call('auth.me', {}, token).ok, true);
});

test('isolasi sekolah: token sekolah A tidak berlaku di sekolah B', () => {
  const A = setupSchool();
  const B = setupSchool();
  A.b.call('settings.update', { values: { namaSekolah: 'SD Negeri A' } }, A.token);
  B.b.call('settings.update', { values: { namaSekolah: 'SMP Negeri B' } }, B.token);
  assert.equal(B.b.call('settings.get', {}, A.token).error.code, 'UNAUTHENTICATED');
  assert.equal(A.b.call('settings.get', {}, B.token).error.code, 'UNAUTHENTICATED');
  assert.equal(A.b.call('settings.get', {}, A.token).data.settings.namaSekolah, 'SD Negeri A');
  assert.equal(B.b.call('system.info').data.namaSekolah, 'SMP Negeri B');
  assert.notEqual(A.b.props.get('PASSWORD_PEPPER'), B.b.props.get('PASSWORD_PEPPER'));
});

test('settings.update: validasi, kunci sistem ditolak, teks rumus tetap teks', () => {
  const { b, token } = setupSchool();
  assert.equal(b.call('settings.update', { values: { npsn: '123' } }, token).error.code, 'VALIDATION');
  assert.equal(b.call('settings.update', { values: { lamaPinjamHari: 0 } }, token).error.code, 'VALIDATION');
  assert.equal(b.call('settings.update', { values: { schemaVersion: '9' } }, token).error.code, 'VALIDATION');
  const ok = b.call('settings.update', { values: { npsn: '20212345', lamaPinjamHari: 14, namaSekolah: '=HYPERLINK("x")' } }, token);
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.data.settings.lamaPinjamHari, '14');
  assert.equal(ok.data.settings.namaSekolah, '=HYPERLINK("x")');
  const logs = b.ss.getSheetByName('LOG_AKTIVITAS').rowsAsObjects().map((r) => r.aksi);
  assert.ok(logs.includes('settings.update'));
});

test('users: admin membuat petugas; petugas tidak bisa mengelola akun; admin terakhir dilindungi', () => {
  const { b, token } = setupSchool();
  const created = b.call('users.create', { username: 'Budi.S', nama: 'Budi', role: 'petugas' }, token);
  assert.equal(created.error.code, 'VALIDATION', 'username huruf besar ditolak oleh pola');
  const c2 = b.call('users.create', { username: 'budi.s', nama: 'Budi', role: 'petugas' }, token);
  assert.equal(c2.ok, true, JSON.stringify(c2));
  assert.equal(b.call('users.create', { username: 'budi.s', nama: 'Lain', role: 'petugas' }, token).error.code, 'CONFLICT');

  const pLogin = b.call('auth.login', { username: 'budi.s', password: c2.data.tempPassword }).data.token;
  b.call('auth.changePassword', { oldPassword: c2.data.tempPassword, newPassword: 'Petugas123' }, pLogin);
  assert.equal(b.call('users.list', {}, pLogin).error.code, 'FORBIDDEN');
  assert.equal(b.call('settings.get', {}, pLogin).ok, true);

  const adminId = b.call('auth.me', {}, token).data.user.userId;
  assert.equal(b.call('users.update', { userId: adminId, status: 'nonaktif' }, token).error.code, 'CONFLICT');

  const list = b.call('users.list', {}, token).data.items;
  assert.equal(list.length, 2);
  assert.ok(list.every((u) => !('passwordHash' in u) && !('salt' in u)));

  // Nonaktifkan petugas → sesinya langsung tidak berlaku.
  assert.equal(b.call('users.update', { userId: c2.data.user.userId, status: 'nonaktif' }, token).ok, true);
  assert.equal(b.call('auth.me', {}, pLogin).error.code, 'UNAUTHENTICATED');
});

test('idempotensi: requestId yang sama tidak membuat akun dua kali', () => {
  const { b, token } = setupSchool();
  const p = { username: 'sari', nama: 'Sari', role: 'petugas' };
  const r1 = b.call('users.create', p, token, 'req-12345678');
  const r2 = b.call('users.create', p, token, 'req-12345678');
  assert.equal(r1.ok, true);
  assert.deepEqual(r2, r1);
  assert.equal(b.ss.getSheetByName('USERS').rowsAsObjects().filter((u) => u.username === 'sari').length, 1);
});

test('operasi tulis berjalan di dalam lock dan lock selalu dilepas', () => {
  const { b, token } = setupSchool();
  const before = b.lockState.acquired;
  b.call('settings.update', { values: { lamaPinjamHari: 'abc' } }, token); // gagal validasi
  assert.equal(b.lockState.acquired, before + 1);
  assert.equal(b.lockState.held, 0);
});

test('reset password oleh pemilik spreadsheet membuka kunci dan mencabut sesi', () => {
  const { b, token } = setupSchool();
  const temp = b.context.resetPasswordByOwner_('admin');
  assert.equal(b.call('auth.me', {}, token).error.code, 'UNAUTHENTICATED');
  const l = b.call('auth.login', { username: 'admin', password: temp });
  assert.equal(l.data.mustChangePassword, true);
});

test('permintaan rusak dan aksi tak dikenal ditangani rapi', () => {
  const b = createBackend();
  const out = (raw) => JSON.parse(b.context.doPost({ postData: { contents: raw } }).getContent());
  assert.equal(out('').error.code, 'BAD_REQUEST');
  assert.equal(out('{bukan json').error.code, 'BAD_REQUEST');
  assert.equal(out(JSON.stringify({ action: '__proto__' })).error.code, 'NOT_FOUND');
  assert.equal(out(JSON.stringify({ action: 'constructor' })).error.code, 'NOT_FOUND');
  assert.equal(out('x'.repeat(1024 * 1024 + 1)).error.code, 'BAD_REQUEST');
});

test('bundel dist/Code.gs (satu file untuk sekolah) berfungsi utuh', async () => {
  const { execFileSync } = await import('node:child_process');
  const path = await import('node:path');
  const root = path.resolve(import.meta.dirname, '..');
  execFileSync(process.execPath, [path.join(root, 'tools', 'build-gs.mjs')], { cwd: root });
  const fs = await import('node:fs');
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'build.config.json'), 'utf8'));
  const b = createBackend({ bundle: path.join(root, 'dist', 'Code.gs') });
  // Nilai dari build.config.json tertanam di bundel.
  assert.equal(b.context.APP.LICENSE_SERVER_URL, cfg.licenseServerUrl || '');
  assert.equal(b.context.APP.APP_URL, (cfg.frontendUrl || '').replace(/\/+$/, ''));
  const { admin } = b.context.setupDatabase_();
  if (b.context.APP.LICENSE_SERVER_URL) {
    // Bundel produksi mewajibkan lisensi; tanpa aktivasi, login ditolak.
    assert.equal(b.call('auth.login', { username: 'admin', password: admin.tempPassword }).error.code, 'LICENSE_REQUIRED');
    b.context.APP.LICENSE_SERVER_URL = ''; // uji sisa alur tanpa jaringan
  }
  const login = b.call('auth.login', { username: 'admin', password: admin.tempPassword });
  assert.equal(login.ok, true);
  assert.equal(b.call('auth.changePassword', { oldPassword: admin.tempPassword, newPassword: NEW_PW }, login.data.token).ok, true);
  assert.equal(b.call('settings.get', {}, login.data.token).ok, true);
});

test('cleanupSessions menghapus sesi lama saja', () => {
  const { b, token } = setupSchool();
  b.clock.offsetMs += 9 * 24 * 3600 * 1000;
  const fresh = b.call('auth.login', { username: 'admin', password: NEW_PW }).data.token;
  b.context.cleanupSessions();
  const rows = b.ss.getSheetByName('SESSIONS').rowsAsObjects();
  assert.equal(rows.length, 1);
  assert.equal(b.call('auth.me', {}, fresh).ok, true);
  assert.equal(b.call('auth.me', {}, token).ok, false);
});
