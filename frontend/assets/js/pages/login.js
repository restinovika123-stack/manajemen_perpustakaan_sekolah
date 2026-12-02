import { CONFIG } from '../config.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { html, mount, $, withBusy, showFormError, formValues, dialog } from '../ui.js';

export function renderLogin(root, { navigate }) {
  const school = store.getSchool() || {};

  mount(root, html`
    <div class="auth">
      <div class="auth-card">
        <div class="auth-brand">
          <img src="assets/img/icon.svg" alt="" width="40" height="40">
          <h1>${CONFIG.APP_NAME}</h1>
        </div>
        <p class="school-chip">${school.namaSekolah || 'Sekolah (profil belum diisi)'}</p>
        <h2>Masuk petugas</h2>
        <form id="loginForm" novalidate>
          <div class="form-alert alert alert-error" hidden></div>
          <label class="field">
            <span>Username</span>
            <input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required>
          </label>
          <label class="field">
            <span>Password</span>
            <input name="password" type="password" autocomplete="current-password" required>
          </label>
          <label class="check">
            <input type="checkbox" name="remember"> Ingat saya di perangkat ini (jangan dipakai di komputer bersama)
          </label>
          <button class="btn btn-primary btn-block" type="submit">Masuk</button>
        </form>
        <div class="auth-footer">
          <button class="link" id="changeSchool" type="button">Ganti sekolah</button>
          <span class="muted">Lupa password? Hubungi admin perpustakaan sekolah.</span>
        </div>
      </div>
    </div>`);

  const form = $('#loginForm', root);
  form.elements.username.focus();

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

  $('#changeSchool', root).addEventListener('click', async () => {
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
