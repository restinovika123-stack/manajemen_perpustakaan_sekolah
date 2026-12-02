import { CONFIG } from '../config.js';
import { store } from '../store.js';
import { api, ApiError } from '../api.js';
import { html, mount, $, withBusy, showFormError, toast } from '../ui.js';

/** Form ganti password (dipakai di layar wajib ganti & halaman Akun Saya). */
export function passwordForm({ forced }) {
  return html`
    <form id="pwForm" novalidate>
      <div class="form-alert alert alert-error" hidden></div>
      <label class="field">
        <span>${forced ? 'Password sementara' : 'Password lama'}</span>
        <input name="oldPassword" type="password" autocomplete="current-password" required>
      </label>
      <label class="field">
        <span>Password baru</span>
        <input name="newPassword" type="password" autocomplete="new-password" minlength="8" required>
        <small class="hint">Minimal 8 karakter, mengandung huruf dan angka.</small>
      </label>
      <label class="field">
        <span>Ulangi password baru</span>
        <input name="confirmPassword" type="password" autocomplete="new-password" required>
      </label>
      <button class="btn btn-primary ${forced ? 'btn-block' : ''}" type="submit">Simpan password</button>
    </form>`;
}

export function bindPasswordForm(root, onDone) {
  const form = $('#pwForm', root);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    const oldPassword = form.elements.oldPassword.value;
    const newPassword = form.elements.newPassword.value;
    showFormError(form, null);
    if (newPassword !== form.elements.confirmPassword.value) {
      showFormError(form, new ApiError('VALIDATION', 'Ulangan password baru tidak sama.', { field: 'confirmPassword' }));
      return;
    }
    await withBusy(btn, async () => {
      try {
        const res = await api('auth.changePassword', { oldPassword, newPassword });
        store.updateUser(res.user);
        form.reset();
        toast('Password berhasil diganti. Sesi di perangkat lain telah diakhiri.', 'success');
        onDone?.();
      } catch (err) {
        showFormError(form, err);
      }
    });
  });
}

export function renderForcedPasswordChange(root, { navigate }) {
  const session = store.getSession();
  mount(root, html`
    <div class="auth">
      <div class="auth-card">
        <div class="auth-brand">
          <img src="assets/img/icon.svg" alt="" width="40" height="40">
          <h1>${CONFIG.APP_NAME}</h1>
        </div>
        <h2>Buat password baru</h2>
        <p class="muted">Halo, ${session?.user?.nama || ''}. Anda masuk dengan password sementara.
          Demi keamanan, buat password baru sebelum melanjutkan.</p>
        ${passwordForm({ forced: true })}
        <div class="auth-footer"><button class="link" id="cancel" type="button">Keluar</button></div>
      </div>
    </div>`);
  bindPasswordForm(root, () => navigate('/dashboard'));
  $('#cancel', root).addEventListener('click', async () => {
    try { await api('auth.logout'); } catch { /* abaikan */ }
    store.clearSession();
    navigate('/login');
  });
}
