// Kelola akun petugas (khusus admin).
import { CONFIG } from '../config.js';
import { api, newRequestId } from '../api.js';
import { html, mount, $, $all, withBusy, showFormError, formValues, toast, dialog, showTempPassword, formatDateTime } from '../ui.js';

export async function renderUsers(main, ctx) {
  document.title = `Kelola Pengguna — ${CONFIG.APP_NAME}`;
  if (ctx.session.user.role !== 'admin') {
    mount(main, html`<div class="page"><div class="alert alert-error">Halaman ini khusus admin.</div></div>`);
    return;
  }
  const { items } = await api('users.list');
  const me = ctx.session.user.userId;

  mount(main, html`
    <div class="page">
      <header class="page-head"><div class="page-head-row"><div class="page-head-text"><h1>Kelola Pengguna</h1>
        <p class="muted">Akun petugas yang dapat masuk ke aplikasi perpustakaan sekolah ini.</p></div></div></header>

      <section class="card">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Nama</th><th>Username</th><th>Peran</th><th>Status</th><th>Login terakhir</th><th><span class="sr-only">Aksi</span></th></tr></thead>
            <tbody>
              ${items.map((u) => html`
                <tr>
                  <td data-label="Nama">${u.nama}${u.userId === me ? html` <span class="badge">Anda</span>` : ''}</td>
                  <td data-label="Username"><code>${u.username}</code></td>
                  <td data-label="Peran">${u.role === 'admin' ? 'Admin' : 'Petugas'}</td>
                  <td data-label="Status"><span class="pill ${u.status === 'aktif' ? 'pill-ok' : 'pill-muted'}">${u.status}</span>
                    ${u.mustChangePassword ? html`<span class="pill pill-warn">password sementara</span>` : ''}</td>
                  <td data-label="Login terakhir">${formatDateTime(u.lastLoginAt)}</td>
                  <td class="row-actions">
                    ${u.userId === me ? '' : html`
                      <button class="btn btn-small" data-act="reset" data-id="${u.userId}" data-username="${u.username}">Reset password</button>
                      <button class="btn btn-small ${u.status === 'aktif' ? 'btn-danger-ghost' : ''}" data-act="toggle" data-id="${u.userId}"
                        data-status="${u.status}" data-username="${u.username}">${u.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}</button>`}
                  </td>
                </tr>`)}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2>Tambah akun petugas</h2>
        <form id="createForm" novalidate>
          <div class="form-alert alert alert-error" hidden></div>
          <div class="grid-3">
            <label class="field"><span>Nama lengkap</span><input name="nama" required maxlength="100"></label>
            <label class="field"><span>Username</span>
              <input name="username" required autocapitalize="none" spellcheck="false" maxlength="32" pattern="[a-z0-9._\\-]{3,32}">
              <small class="hint">Huruf kecil, angka, titik, garis bawah, atau strip.</small></label>
            <label class="field"><span>Peran</span>
              <select name="role"><option value="petugas">Petugas</option><option value="admin">Admin</option></select></label>
          </div>
          <button class="btn btn-primary" type="submit">Buat akun</button>
        </form>
      </section>
    </div>`);

  const reload = () => renderUsers(main, ctx);

  const form = $('#createForm', main);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(form, null);
    const btn = form.querySelector('button[type=submit]');
    await withBusy(btn, async () => {
      try {
        const v = formValues(form);
        v.username = v.username.toLowerCase();
        const res = await api('users.create', v, { requestId: newRequestId() });
        await showTempPassword(res.user.username, res.tempPassword);
        reload();
      } catch (err) {
        showFormError(form, err);
      }
    });
  });

  $all('[data-act]', main).forEach((btn) => btn.addEventListener('click', async () => {
    const { act, id, username, status } = btn.dataset;
    if (act === 'reset') {
      const ok = await dialog({
        title: 'Reset password?',
        body: html`Password akun <strong>${username}</strong> akan diganti dengan password sementara dan semua sesinya diakhiri.`,
        confirmText: 'Reset password',
      });
      if (!ok) return;
      await withBusy(btn, async () => {
        try {
          const res = await api('users.resetPassword', { userId: id }, { requestId: newRequestId() });
          await showTempPassword(username, res.tempPassword);
          reload();
        } catch (err) { toast(err.message, 'error'); }
      });
    }
    if (act === 'toggle') {
      const next = status === 'aktif' ? 'nonaktif' : 'aktif';
      const ok = await dialog({
        title: next === 'nonaktif' ? 'Nonaktifkan akun?' : 'Aktifkan akun?',
        body: next === 'nonaktif'
          ? html`Akun <strong>${username}</strong> tidak dapat login dan sesinya langsung diakhiri. Riwayat aktivitasnya tetap tersimpan.`
          : html`Akun <strong>${username}</strong> dapat login kembali.`,
        confirmText: next === 'nonaktif' ? 'Nonaktifkan' : 'Aktifkan',
        danger: next === 'nonaktif',
      });
      if (!ok) return;
      await withBusy(btn, async () => {
        try {
          await api('users.update', { userId: id, status: next }, { requestId: newRequestId() });
          toast('Status akun diperbarui.', 'success');
          reload();
        } catch (err) { toast(err.message, 'error'); }
      });
    }
  }));
}
