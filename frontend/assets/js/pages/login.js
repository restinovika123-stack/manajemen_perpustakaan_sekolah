import { CONFIG } from '../config.js';
import { store, IS_DEMO } from '../store.js';
import { api } from '../api.js';
import { html, mount, authLayout, $, withBusy, showFormError, formValues, dialog, bindPasswordToggles } from '../ui.js';
import { icon } from '../icons.js';
import { canPrompt, promptInstall, isInstalled, detectDevice, onInstallChange } from '../pwa.js';

export function renderLogin(root, { navigate }) {
  const school = store.getSchool() || {};

  mount(root, authLayout(html`
        <div class="auth-badge"><img src="assets/img/logo.svg" alt="" width="84" height="70"></div>
        <h2 class="auth-title">Masuk ke Akun Admin</h2>
        <p class="auth-sub">Akses aplikasi ${CONFIG.APP_NAME}</p>
        ${school.namaSekolah ? html`<p class="auth-school"><span class="school-chip">${school.namaSekolah}</span></p>` : ''}
        ${IS_DEMO ? html`<div class="alert alert-info demo-hint"><b>Mode demo.</b> Username <code>admin</code>, password <code>demo1234</code> (sudah terisi). Semua data adalah contoh dan hanya tersimpan di browser ini.</div>` : ''}
        <form id="loginForm" novalidate>
          <div class="form-alert alert alert-error" hidden></div>
          <div class="field field-lg">
            <label for="lgUser">${icon('user')} Username</label>
            <input id="lgUser" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="Masukkan username Anda">
          </div>
          <div class="field field-lg">
            <label for="lgPass">${icon('lock')} Password</label>
            <div class="input-pw">
              <input id="lgPass" name="password" type="password" autocomplete="current-password" required placeholder="Masukkan password Anda">
              <button type="button" class="pw-toggle" data-pw-toggle aria-label="Tampilkan password" aria-pressed="false">${icon('eyeOff')}</button>
            </div>
          </div>
          <label class="check check-lg">
            <input type="checkbox" name="remember"> Ingat saya di perangkat ini
          </label>
          <button class="btn btn-primary btn-block btn-xl" type="submit">${icon('login')}<span>Masuk</span></button>
        </form>
        <div class="auth-or"><span>atau</span></div>
        ${IS_DEMO
          ? html`<a class="auth-back" href="../pasang/"><span>${icon('arrowLeft')}</span>Pasang aplikasi untuk sekolah saya</a>`
          : html`<button class="auth-back" id="changeSchool" type="button"><span>${icon('arrowLeft')}</span>Ganti sekolah</button>`}
        <p class="auth-help">Lupa password? Hubungi admin perpustakaan sekolah. Tidak memakai komputer bersama? Centang “Ingat saya”.</p>
        <div id="authInstall"></div>
        <p class="auth-links"><a href="panduan/index.html" target="_blank" rel="noopener">Panduan</a><span aria-hidden="true">·</span><a href="info/privasi.html" target="_blank" rel="noopener">Kebijakan Privasi</a><span aria-hidden="true">·</span><a href="info/syarat.html" target="_blank" rel="noopener">Syarat Penggunaan</a></p>
`));

  const form = $('#loginForm', root);
  bindPasswordToggles(root);

  // Tawaran pasang aplikasi (PWA): tombol satu klik bila browser mendukung, petunjuk singkat di iPhone/iPad.
  const showInstall = () => {
    const box = $('#authInstall', root);
    if (!box) return false;
    if (isInstalled()) { mount(box, ''); return true; }
    if (canPrompt()) {
      mount(box, html`<button type="button" class="btn btn-ghost auth-install" id="installBtn">${icon('download')} Pasang ke laptop / HP ini</button>`);
      $('#installBtn', box).addEventListener('click', async () => { await promptInstall(); showInstall(); });
    } else if (detectDevice().os === 'ios') {
      mount(box, html`<p class="auth-help">Pasang di iPhone/iPad: ketuk <b>Bagikan</b> → <b>Tambah ke Layar Utama</b>.</p>`);
    } else mount(box, '');
    return true;
  };
  showInstall();
  const offInstall = onInstallChange(() => { if (!showInstall()) offInstall(); });
  if (IS_DEMO) {
    form.elements.username.value = 'admin';
    form.elements.password.value = 'demo1234';
    form.querySelector('button[type=submit]').focus({ preventScroll: true });
  } else {
    form.elements.username.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    const v = formValues(form);
    showFormError(form, null);
    await withBusy(btn, async () => {
      try {
        const res = await api('auth.login', {
          username: v.username,
          password: form.elements.password.value,
          userAgent: navigator.userAgent,
        }, { token: null });
        store.setSession({ token: res.token, expiresAt: res.expiresAt, user: res.user }, !!v.remember);
        navigate(res.mustChangePassword ? '/ganti-password' : '/dashboard');
      } catch (err) {
        form.elements.password.value = '';
        showFormError(form, err);
      }
    });
  });

  $('#changeSchool', root)?.addEventListener('click', async () => {
    const ok = await dialog({
      title: 'Ganti sekolah?',
      body: 'Perangkat ini akan diputus dari database sekolah saat ini. Data di spreadsheet tidak terpengaruh.',
      confirmText: 'Ganti sekolah',
    });
    if (ok) {
      store.disconnect();
      navigate('/hubungkan');
    }
  });
}
