import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { html, mount, $, withBusy, toast, dialog, formatDateTime } from '../ui.js';
import { passwordForm, bindPasswordForm } from './change-password.js';
import { icon } from '../icons.js';

export async function renderAccount(main) {
  document.title = `Akun Saya — ${CONFIG.APP_NAME}`;
  const { user, expiresAt } = await api('auth.me');

  const initials = String(user.nama || user.username || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  const role = user.role === 'admin' ? 'Administrator' : 'Petugas';

  mount(main, html`
    <div class="page">
      <header class="page-head"><div class="page-head-row"><div class="page-head-text">
        <p class="eyebrow">Pengaturan</p>
        <h1>Akun Saya</h1>
        <p class="muted">Lihat informasi akun, ganti password, dan kelola sesi login Anda.</p>
      </div></div></header>
      <div class="account-grid">
        <section class="card profile-card">
          <div class="profile-top">
            <div class="avatar-lg" aria-hidden="true">${initials}</div>
            <div>
              <h2>${user.nama}</h2>
              <p class="muted">@${user.username}</p>
              <span class="pill ${user.role === 'admin' ? 'pill-info' : 'pill-ok'}">${role}</span>
            </div>
          </div>
          <ul class="info-list">
            <li>${icon('user')}<span>Username</span><b>${user.username}</b></li>
            <li>${icon('badge')}<span>Peran</span><b>${role}</b></li>
            <li>${icon('clock')}<span>Login terakhir</span><b>${formatDateTime(user.lastLoginAt)}</b></li>
            <li>${icon('history')}<span>Sesi berakhir</span><b>${formatDateTime(expiresAt)}</b></li>
          </ul>
          <div class="security-box">
            <div class="security-ico">${icon('shield')}</div>
            <div>
              <b>Keamanan sesi</b>
              <p class="muted small">Akhiri sesi di perangkat lain jika Anda pernah login di komputer bersama.</p>
              <button class="btn" id="logoutAll">${icon('logout')}<span>Keluar dari perangkat lain</span></button>
            </div>
          </div>
        </section>
        <section class="card password-card">
          <div class="card-title-ico">
            <span>${icon('key')}</span>
            <div><h2>Ganti Password</h2><p class="muted small">Password baru berlaku untuk login berikutnya di semua perangkat.</p></div>
          </div>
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
