// Deteksi URL Web App saat pemasangan: URL "HEAD" dari getService() tidak boleh dipakai bila tidak bisa dibuka publik.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackend } from './gas-mock.mjs';

const HEAD = 'https://script.google.com/macros/s/AKfycbHEADuji_coba_123/exec';
const GOOD = 'https://script.google.com/macros/s/AKfycbDEPLOY_benar_456/exec';

/** Hanya GOOD yang bisa dibuka anonim; HEAD membalas halaman login Google (HTML). */
function backend(serviceUrl) {
  const seen = [];
  let s;
  s = createBackend({
    serviceUrl,
    urlFetch: (url) => {
      seen.push(url);
      if (url === GOOD) return { code: 200, body: s.context.doGet({}).getContent() };
      return { code: 200, body: '<!doctype html><title>Masuk - Akun Google</title>' };
    },
  });
  s.context.APP.APP_URL = 'https://pustaka.contoh.app';
  s.context.setupDatabase_();
  return { s, seen };
}

test('URL HEAD dari getService() yang tidak bisa diakses publik tidak dipakai', () => {
  const { s } = backend(HEAD);
  const st = s.context.installerStatus();
  assert.equal(st.webAppUrl, '');
  assert.equal(st.appLink, '');
});

test('URL dari getService() dipakai bila terbukti bisa diakses, lalu disimpan', () => {
  const { s } = backend(GOOD);
  const st = s.context.installerStatus();
  assert.equal(st.webAppUrl, GOOD);
  assert.match(st.appLink, /#\/hubungkan\?api=.*auto=1$/);
  assert.equal(s.context.PropertiesService.getScriptProperties().getProperty('WEBAPP_URL'), GOOD);
});

test('URL tempelan diperiksa dulu; yang benar disimpan dan dipakai berikutnya', () => {
  const { s } = backend(HEAD);
  assert.throws(() => s.context.installerSaveUrl('https://contoh.com/bukan'), /tidak valid/);
  assert.throws(() => s.context.installerSaveUrl(HEAD), /belum bisa dibuka/);
  const r = s.context.installerSaveUrl(GOOD);
  assert.equal(r.webAppUrl, GOOD);
  assert.equal(s.context.installerStatus().webAppUrl, GOOD);
});

test('Pasang Otomatis: dialog langsung terbuka dan menjalankan installRun (eksekusi terpisah)', () => {
  const s = createBackend();
  s.context.APP.APP_URL = 'https://pustaka.contoh.app';
  const html = s.context.installDialogHtml_(null, 'SCRIPT_ID', true);
  assert.match(html, /Menyiapkan database/);
  assert.match(html, /jalan\(\);/);
  assert.match(html, /\.installRun\(\)/);
  assert.doesNotMatch(s.context.installDialogHtml_(null, 'SCRIPT_ID', false), /jalan\(\);var/);
});

test('installRun: admin pertama dibuat sekali; pemanggilan ulang tidak membuat admin baru', () => {
  const s = createBackend();
  s.context.APP.LICENSE_SERVER_URL = '';
  const first = s.context.installRun();
  assert.equal(first.admin.username, 'admin');
  assert.ok(first.admin.tempPassword.length >= 8);
  assert.deepEqual(Object.keys(first.admin).sort(), ['tempPassword', 'username']);
  const again = s.context.installRun();
  assert.equal(again.admin, null);
  const login = s.call('auth.login', { username: 'admin', password: first.admin.tempPassword });
  assert.equal(login.ok, true);
});

test('installRun menolak bila lisensi wajib tetapi belum aktif', () => {
  const s = createBackend();
  s.context.APP.LICENSE_SERVER_URL = 'https://script.google.com/macros/s/PUSAT_TES_1234567890abcdef/exec';
  assert.throws(() => s.context.installRun(), /Lisensi belum aktif/);
});

test('skrip dialog pemasangan valid dan menampilkan password dari installRun', () => {
  const s = createBackend();
  s.context.APP.APP_URL = 'https://pustaka.contoh.app';
  for (const run of [false, true]) {
    const html = s.context.installDialogHtml_(run ? null : { username: 'admin', tempPassword: 'x' }, 'SID', run);
    const js = html.split('<script>')[1].split('</script>')[0];
    const els = {};
    const document = { getElementById: (id) => (els[id] ||= { style: {}, innerHTML: '', textContent: '', className: '', value: '' }) };
    let onOk = null;
    const runner = { withSuccessHandler(f) { onOk = f; return runner; }, withFailureHandler() { return runner; }, installRun() {}, installerStatus() {}, installerSaveUrl() {} };
    new Function('document', 'google', js)(document, { script: { run: runner } });
    if (run) {
      assert.ok(onOk, 'installRun dipanggil otomatis');
      onOk({ admin: { username: 'admin', tempPassword: 'P<a>ss"1' } });
      assert.match(els.adm.innerHTML, /P&lt;a&gt;ss&quot;1/);
      assert.equal(els.next.style.display, 'block');
    }
  }
});
