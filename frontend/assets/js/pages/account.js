import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { html, mount, $, withBusy, toast, dialog, formatDateTime } from '../ui.js';
import { passwordForm, bindPasswordForm } from './change-password.js';

export async function renderAccount(main) {
  document.title = `Akun Saya — ${CONFIG.APP_NAME}`;
  const { user, expiresAt } = await api('auth.me');

  mount(main, html`
    <div class="page">
      <header class="page-head"><h1>Akun Saya</h1></header>
      <div class="grid-2 align-start">
        <section class="card">
          <h2>Informasi akun</h2>
          <dl class="kv">
            <dt>Nama</dt><dd>${user.nama}</dd>
            <dt>Username</dt><dd>${user.username}</dd>
            <dt>Peran</dt><dd>${user.role === 'admin' ? 'Admin' : 'Petugas'}</dd>
            <dt>Login terakhir</dt><dd>${formatDateTime(user.lastLoginAt)}</dd>
            <dt>Sesi berakhir</dt><dd>${formatDateTime(expiresAt)}</dd>
          </dl>
          <h3>Keamanan</h3>
          <p class="muted small">Akhiri sesi di perangkat lain jika Anda pernah login di komputer bersama.</p>
          <button class="btn" id="logoutAll">Keluar dari perangkat lain</button>
        </section>
        <section class="card">
          <h2>Ganti password</h2>
          ${passwordForm({ forced: false })}
        </section>
      </div>
    </div>`);

  bindPasswordForm(main);
  const btn = $('#logoutAll', main);
  btn.addEventListener('click', async () => {
    const ok = await dialog({
      title: 'Keluar dari perangkat lain?',
      body: 'Semua sesi akun ini selain di perangkat ini akan diakhiri.',
      confirmText: 'Akhiri sesi lain',
    });
    if (!ok) return;
    await withBusy(btn, async () => {
      try {
        await api('auth.logoutAll');
        toast('Sesi di perangkat lain telah diakhiri.', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });
}
