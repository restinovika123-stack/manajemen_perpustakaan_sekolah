import { store } from '../store.js';
import { api, ApiError } from '../api.js';
import { html, mount, authLayout, $, withBusy, showFormError, toast, bindPasswordToggles } from '../ui.js';
import { icon } from '../icons.js';

const MIN_LEN = 8;

function pwField(id, name, label, autocomplete, placeholder) {
  return html`
      <div class="field field-lg">
        <label for="${id}">${icon('lock')} ${label}</label>
        <div class="input-pw">
          <input id="${id}" name="${name}" type="password" autocomplete="${autocomplete}" required placeholder="${placeholder}">
          <button type="button" class="pw-toggle" data-pw-toggle aria-label="Tampilkan password" aria-pressed="false">${icon('eyeOff')}</button>
        </div>
      </div>`;
}

/** Form ganti password (dipakai di layar wajib ganti & halaman Akun Saya). */
export function passwordForm({ forced }) {
  return html`
    <form id="pwForm" novalidate>
      <div class="form-alert alert alert-error" hidden></div>
      ${pwField('pwOld', 'oldPassword', forced ? 'Password sementara' : 'Password lama', 'current-password', forced ? 'Masukkan password sementara' : 'Masukkan password lama')}
      ${pwField('pwNew', 'newPassword', 'Password baru', 'new-password', 'Buat password baru')}
      ${pwField('pwConfirm', 'confirmPassword', 'Ulangi password baru', 'new-password', 'Ketik ulang password baru')}
      <ul class="pw-rules" aria-live="polite">
        <li data-rule="len">${icon('check')}Minimal ${MIN_LEN} karakter</li>
        <li data-rule="alpha">${icon('check')}Mengandung huruf</li>
        <li data-rule="digit">${icon('check')}Mengandung angka</li>
        <li data-rule="same">${icon('check')}Ulangan password sama</li>
      </ul>
      <button class="btn btn-primary btn-xl ${forced ? 'btn-block' : 'btn-wide'}" type="submit">${icon('check')}<span>Simpan password</span></button>
    </form>`;
}

export function bindPasswordForm(root, onDone) {
  const form = $('#pwForm', root);
  bindPasswordToggles(form);
  const rules = {
    len: (v) => v.length >= MIN_LEN,
    alpha: (v) => /[A-Za-z]/.test(v),
    digit: (v) => /[0-9]/.test(v),
    same: (v, c) => v !== '' && v === c,
  };
  const refresh = () => {
    const v = form.elements.newPassword.value;
    const c = form.elements.confirmPassword.value;
    form.querySelectorAll('[data-rule]').forEach((li) => li.classList.toggle('is-ok', rules[li.dataset.rule](v, c)));
  };
  form.elements.newPassword.addEventListener('input', refresh);
  form.elements.confirmPassword.addEventListener('input', refresh);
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
        refresh();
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
  mount(root, authLayout(html`
        <div class="auth-badge auth-badge-lock">${icon('key')}</div>
        <h2 class="auth-title">Buat Password Baru</h2>
        <p class="auth-sub">Halo, <b>${session?.user?.nama || 'Petugas'}</b>. Anda masuk dengan password sementara.
          Demi keamanan, buat password baru sebelum melanjutkan.</p>
        ${passwordForm({ forced: true })}
        <div class="auth-or"><span>atau</span></div>
        <button class="auth-back" id="cancel" type="button"><span>${icon('logout')}</span>Keluar</button>
`, {
    headline: html`Amankan <em>Akun</em> Perpustakaan Anda`,
    lead: 'Password sementara hanya untuk masuk pertama kali. Buat password pribadi yang mudah Anda ingat namun sulit ditebak orang lain.',
    pill: 'Jangan bagikan password kepada siapa pun',
    features: [['key', 'Password Pribadi'], ['shield', 'Sesi Aman'], ['users', 'Akun per Petugas']],
  }));
  bindPasswordForm(root, () => navigate('/dashboard'));
  $('#cancel', root).addEventListener('click', async () => {
    try { await api('auth.logout'); } catch { /* abaikan */ }
    store.clearSession();
    navigate('/login');
  });
}
