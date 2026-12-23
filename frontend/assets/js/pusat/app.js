// Panel Super Admin — Pusat Lisensi. Terpisah dari aplikasi sekolah:
// sesi & URL disimpan dengan kunci berbeda, dan hanya berbicara dengan Web App Pusat.
import { CONFIG } from '../config.js';
import { api, isValidApiUrl, normalizeApiUrl, ApiError, newRequestId, onAuthProblem } from '../api.js';
import { icon } from '../icons.js';
import { initSaveStatus } from '../save-status.js';
import { html, mount, authLayout, $, $all, toast, withBusy, showFormError, formValues, dialog, formatDateTime, bindPasswordToggles, watchTables } from '../ui.js';
import { nomorWa, rapikanNomor, tautanWa } from './wa.js';

const app = document.getElementById('app');
const APP_BASE = new URL('../', location.href.split('#')[0]).href; // …/pusat/ → alamat aplikasi

// ---------- Penyimpanan ----------
const K = { url: 'ps.pusat.url', session: 'ps.pusat.session' };
const safe = (fn, fallback = null) => { try { return fn(); } catch { return fallback; } };
const store = {
  url: () => CONFIG.CENTRAL_API_URL || safe(() => JSON.parse(localStorage.getItem(K.url))),
  setUrl: (u) => safe(() => localStorage.setItem(K.url, JSON.stringify(u))),
  clearUrl: () => safe(() => localStorage.removeItem(K.url)),
  session: () => {
    const s = safe(() => JSON.parse(sessionStorage.getItem(K.session)));
    if (s && new Date(s.expiresAt) <= new Date()) { store.clearSession(); return null; }
    return s;
  },
  setSession: (s) => safe(() => sessionStorage.setItem(K.session, JSON.stringify(s))),
  clearSession: () => safe(() => sessionStorage.removeItem(K.session)),
};

/** Panggil API Pusat (URL & token pusat, bukan milik sekolah). */
function call(action, payload = {}, opts = {}) {
  const s = store.session();
  return api(action, payload, { url: store.url(), token: opts.noAuth ? null : (s ? s.token : null), requestId: opts.requestId });
}

// ---------- Router ----------
function go(path) {
  if (location.hash !== '#' + path) location.hash = '#' + path; else route();
}

async function route() {
  const path = location.hash.replace(/^#/, '') || '/';
  if (!store.url()) return renderConnect();
  const s = store.session();
  if (!s) return renderLogin();
  if (s.user.mustChangePassword) return renderForceChange(s);
  const pages = { '/': pageLicenses, '/akun': pageAccounts, '/aktivitas': pageActivity, '/saya': pageMe };
  const page = pages[path] || pageLicenses;
  if ((path === '/akun' || path === '/aktivitas') && s.user.role !== 'superadmin') return go('/');
  shell(path, s);
  try {
    await page($('#main'), s);
  } catch (err) {
    if (err.code === 'UNAUTHENTICATED' || err.code === 'PASSWORD_CHANGE_REQUIRED') return;
    mount($('#main'), html`<div class="page"><div class="alert alert-error">${err.message}</div></div>`);
  }
}

onAuthProblem((err) => {
  if (err.code === 'PASSWORD_CHANGE_REQUIRED') return route();
  store.clearSession();
  toast(err.message, 'warn');
  route();
});

const AUTH_OPTS = {
  base: '../',
  title: 'Pusat Lisensi',
  tagline: CONFIG.APP_NAME + ' · Panel Super Admin',
  headline: html`Kelola <em>Lisensi</em> Sekolah dalam Satu Tempat`,
  lead: 'Buat kode lisensi, pantau pemakaian, nonaktifkan, perpanjang, atau pindahkan lisensi sekolah pembeli aplikasi.',
  pill: 'Pusat tidak menyimpan data perpustakaan sekolah',
  features: [['key', 'Kelola Lisensi'], ['activity', 'Pantau Pemakaian'], ['shield', 'Aman & Terkendali']],
};

function renderConnect() {
  mount(app, authLayout(html`
    <div class="auth-badge auth-badge-lock">${icon('database')}</div>
    <h2 class="auth-title">Hubungkan Pusat Lisensi</h2>
    <p class="auth-sub">Tempel URL Web App dari spreadsheet Pusat Lisensi Anda (berakhiran <code>/exec</code>).
      Agar langkah ini tidak muncul lagi, isi <code>CENTRAL_API_URL</code> di <code>assets/js/config.js</code>.</p>
    <form id="f" novalidate>
      <div class="form-alert alert alert-error" hidden></div>
      <div class="field field-lg">
        <label for="pusatUrl">${icon('database')} URL Web App Pusat</label>
        <input id="pusatUrl" name="url" type="url" spellcheck="false" required placeholder="https://script.google.com/macros/s/…/exec">
      </div>
      <button class="btn btn-primary btn-block btn-xl" type="submit">${icon('arrow')}<span>Hubungkan</span></button>
    </form>`, AUTH_OPTS));
  const f = $('#f');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = normalizeApiUrl(f.elements.url.value);
    showFormError(f, null);
    if (!isValidApiUrl(url)) return showFormError(f, new ApiError('VALIDATION', 'URL Web App tidak valid.', { field: 'url' }));
    await withBusy(f.querySelector('button[type=submit]'), async () => {
      try {
        const info = await api('system.info', {}, { url, token: null });
        if (info.kind !== 'pusat') throw new ApiError('WRONG', 'URL ini adalah backend sekolah, bukan Pusat Lisensi.');
        if (!info.setupComplete) throw new ApiError('NOT_SETUP', 'Jalankan menu "Pusat Lisensi → 1. Siapkan Pusat" terlebih dahulu.');
        store.setUrl(url);
        route();
      } catch (err) { showFormError(f, err); }
    });
  });
}

function renderLogin() {
  mount(app, authLayout(html`
    <div class="auth-badge"><img src="../assets/img/logo.svg" alt="" width="84" height="70"></div>
    <h2 class="auth-title">Masuk Super Admin</h2>
    <p class="auth-sub">Pusat Lisensi ${CONFIG.APP_NAME}</p>
    <p class="auth-school"><span class="school-chip">Khusus penyedia aplikasi</span></p>
    <form id="f" novalidate>
      <div class="form-alert alert alert-error" hidden></div>
      <div class="field field-lg">
        <label for="pUser">${icon('user')} Username</label>
        <input id="pUser" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="Masukkan username Anda">
      </div>
      <div class="field field-lg">
        <label for="pPass">${icon('lock')} Password</label>
        <div class="input-pw">
          <input id="pPass" name="password" type="password" autocomplete="current-password" required placeholder="Masukkan password Anda">
          <button type="button" class="pw-toggle" data-pw-toggle aria-label="Tampilkan password" aria-pressed="false">${icon('eyeOff')}</button>
        </div>
      </div>
      <button class="btn btn-primary btn-block btn-xl" type="submit">${icon('login')}<span>Masuk</span></button>
    </form>
    ${CONFIG.CENTRAL_API_URL ? '' : html`<div class="auth-or"><span>atau</span></div>
      <button class="auth-back" id="chg" type="button"><span>${icon('arrowLeft')}</span>Ganti URL pusat</button>`}`, AUTH_OPTS));
  bindPasswordToggles(app);
  const f = $('#f');
  f.elements.username.focus();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(f, null);
    await withBusy(f.querySelector('button[type=submit]'), async () => {
      try {
        const r = await call('auth.login', { username: f.elements.username.value.trim(), password: f.elements.password.value, userAgent: navigator.userAgent }, { noAuth: true });
        store.setSession({ token: r.token, expiresAt: r.expiresAt, user: r.user });
        route();
      } catch (err) { f.elements.password.value = ''; showFormError(f, err); }
    });
  });
  $('#chg')?.addEventListener('click', () => { store.clearUrl(); route(); });
}

function pwFieldHtml(id, name, label, autocomplete, placeholder) {
  return html`<div class="field field-lg">
      <label for="${id}">${icon('lock')} ${label}</label>
      <div class="input-pw">
        <input id="${id}" name="${name}" type="password" autocomplete="${autocomplete}" required placeholder="${placeholder}">
        <button type="button" class="pw-toggle" data-pw-toggle aria-label="Tampilkan password" aria-pressed="false">${icon('eyeOff')}</button>
      </div>
    </div>`;
}

function passwordFormHtml(oldLabel, { block = false } = {}) {
  return html`<form id="pw" novalidate>
    <div class="form-alert alert alert-error" hidden></div>
    ${pwFieldHtml('pwOld', 'oldPassword', oldLabel, 'current-password', `Masukkan ${oldLabel.toLowerCase()}`)}
    ${pwFieldHtml('pwNew', 'newPassword', 'Password baru', 'new-password', 'Buat password baru')}
    ${pwFieldHtml('pwConfirm', 'confirm', 'Ulangi password baru', 'new-password', 'Ketik ulang password baru')}
    <ul class="pw-rules" aria-live="polite">
      <li data-rule="len">${icon('check')}Minimal 10 karakter</li>
      <li data-rule="alpha">${icon('check')}Mengandung huruf</li>
      <li data-rule="digit">${icon('check')}Mengandung angka</li>
      <li data-rule="same">${icon('check')}Ulangan password sama</li>
    </ul>
    <button class="btn btn-primary btn-xl ${block ? 'btn-block' : 'btn-wide'}" type="submit">${icon('check')}<span>Simpan password</span></button>
  </form>`;
}

function bindPasswordForm(onDone) {
  const f = $('#pw');
  bindPasswordToggles(f);
  const rules = {
    len: (v) => v.length >= 10,
    alpha: (v) => /[A-Za-z]/.test(v),
    digit: (v) => /[0-9]/.test(v),
    same: (v, c) => v !== '' && v === c,
  };
  const refresh = () => {
    const v = f.elements.newPassword.value;
    const c = f.elements.confirm.value;
    $all('[data-rule]', f).forEach((li) => li.classList.toggle('is-ok', rules[li.dataset.rule](v, c)));
  };
  f.elements.newPassword.addEventListener('input', refresh);
  f.elements.confirm.addEventListener('input', refresh);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(f, null);
    if (f.elements.newPassword.value !== f.elements.confirm.value) {
      return showFormError(f, new ApiError('VALIDATION', 'Ulangan password baru tidak sama.', { field: 'confirm' }));
    }
    await withBusy(f.querySelector('button[type=submit]'), async () => {
      try {
        const r = await call('auth.changePassword', { oldPassword: f.elements.oldPassword.value, newPassword: f.elements.newPassword.value });
        const s = store.session();
        store.setSession({ ...s, user: r.user });
        f.reset();
        refresh();
        toast('Password berhasil diganti.', 'success');
        onDone?.();
      } catch (err) { showFormError(f, err); }
    });
  });
}

function renderForceChange(s) {
  mount(app, authLayout(html`
    <div class="auth-badge auth-badge-lock">${icon('key')}</div>
    <h2 class="auth-title">Buat Password Baru</h2>
    <p class="auth-sub">Halo, <b>${s.user.nama}</b>. Ganti password sementara sebelum melanjutkan.</p>
    ${passwordFormHtml('Password sementara', { block: true })}
    <div class="auth-or"><span>atau</span></div>
    <button class="auth-back" id="cancelPw" type="button"><span>${icon('logout')}</span>Keluar</button>`, {
    ...AUTH_OPTS,
    headline: html`Amankan <em>Akun</em> Pusat Lisensi`,
    lead: 'Password sementara hanya untuk masuk pertama kali. Buat password pribadi yang kuat sebelum mengelola lisensi sekolah.',
    pill: 'Jangan bagikan password kepada siapa pun',
  }));
  bindPasswordForm(() => go('/'));
  $('#cancelPw').addEventListener('click', async () => {
    try { await call('auth.logout'); } catch { /* tetap keluar */ }
    store.clearSession();
    route();
  });
}

// ---------- Kerangka ----------
const PAGE_TITLE = { '/': 'Lisensi Sekolah', '/akun': 'Akun Pusat', '/aktivitas': 'Aktivitas', '/saya': 'Akun Saya' };

function shell(path, s) {
  const isSuper = s.user.role === 'superadmin';
  const link = (to, ic, label) => html`<li><a href="#${to}" class="nav-top ${path === to ? 'is-active' : ''}" ${path === to ? html`aria-current="page"` : ''}>
    ${icon(ic)}<span>${label}</span></a></li>`;
  mount(app, html`
    <div class="shell">
      <aside class="sidebar" id="sidebar">
        <div class="brand"><img src="../assets/img/logo.svg" alt="" width="84" height="70">
          <div class="brand-name">Pusat Lisensi</div><div class="brand-school">${CONFIG.APP_NAME} · Panel Super Admin</div></div>
        <nav aria-label="Menu pusat"><ul class="nav">
          ${link('/', 'key', 'Lisensi Sekolah')}
          ${isSuper ? link('/akun', 'users', 'Akun Pusat') : ''}
          ${isSuper ? link('/aktivitas', 'activity', 'Aktivitas') : ''}
          ${link('/saya', 'user', 'Akun Saya')}
        </ul></nav>
        <div class="sidebar-art" aria-hidden="true"></div>
      </aside>
      <div class="sidebar-backdrop" id="backdrop"></div>
      <div class="content">
        <header class="topbar">
          <button class="icon-btn" id="menuToggle" aria-label="Buka menu" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
          <nav class="crumb" aria-label="Lokasi"><a href="#/" aria-label="Beranda">${icon('home')}</a>
            <span class="topbar-title">${PAGE_TITLE[path] || 'Lisensi Sekolah'}</span></nav>
          <details class="user-menu">
            <summary>
              <span class="avatar" aria-hidden="true">${icon('user')}</span>
              <span class="user-text"><span class="user-name">${s.user.nama}</span>
                <span class="user-role">${isSuper ? 'Super Admin' : 'Operator'}</span></span>
              ${icon('down', 'user-caret')}
            </summary>
            <div class="user-pop">
              <a href="#/saya">${icon('key')} Ganti password</a>
              <button type="button" id="logout">${icon('logout')} Keluar</button>
            </div>
          </details>
        </header>
        <main id="main" class="main"></main>
      </div>
    </div>`);
  const sb = $('#sidebar');
  const toggle = $('#menuToggle');
  const mobile = () => window.matchMedia('(max-width: 1200px)').matches;
  const setOpen = (o) => {
    if (mobile()) { sb.classList.toggle('is-open', o); $('#backdrop').classList.toggle('is-open', o); }
    else document.body.classList.toggle('sidebar-collapsed', !o);
    toggle.setAttribute('aria-expanded', String(o));
  };
  toggle.addEventListener('click', () => setOpen(mobile() ? !sb.classList.contains('is-open') : document.body.classList.contains('sidebar-collapsed')));
  $('#backdrop').addEventListener('click', () => setOpen(false));
  $all('.nav-top', sb).forEach((a) => a.addEventListener('click', () => { if (mobile()) setOpen(false); }));
  const um = $('.user-menu');
  document.addEventListener('click', (e) => { if (um.open && !um.contains(e.target)) um.open = false; });
  $('#logout').addEventListener('click', async () => {
    try { await call('auth.logout'); } catch { /* tetap keluar */ }
    store.clearSession();
    route();
  });
}

// ---------- Halaman: Lisensi ----------
const STATUS_PILL = { aktif: 'pill-ok', nonaktif: 'pill-muted', kedaluwarsa: 'pill-warn' };

async function pageLicenses(main, s) {
  document.title = 'Lisensi — Pusat Lisensi';
  const { items, summary } = await call('licenses.list');
  const isSuper = s.user.role === 'superadmin';

  mount(main, html`
    <div class="page page-dash">
      <section class="hero hero-pusat">
        <img class="hero-logo" src="../assets/img/logo.svg" alt="" width="120" height="100">
        <div class="hero-text">
          <h1>Selamat Datang,<br><b>${s.user.nama}!</b></h1>
          <p>Kelola lisensi sekolah pembeli aplikasi. Pusat tidak menyimpan atau melihat data perpustakaan sekolah.</p>
        </div>
        <div class="hero-art" aria-hidden="true">${shelfArt()}</div>
      </section>

      <section class="kpis kpis-4" aria-label="Ringkasan">
        ${kpi('blue', 'key', summary.total, 'Total Lisensi')}
        ${kpi('green', 'check', summary.aktif, 'Lisensi Aktif')}
        ${kpi('orange', 'alert', summary.nonaktif + summary.kedaluwarsa, 'Nonaktif / Kedaluwarsa')}
        ${kpi('purple', 'activity', summary.aktif7Hari, 'Dipakai 7 Hari Terakhir')}
      </section>

      <section class="panel">
        <div class="panel-head"><h2>${icon('plus', 'panel-ico c-blue-ink')} Buat lisensi baru</h2></div>
        <form id="create" novalidate>
          <div class="form-alert alert alert-error" hidden></div>
          <div class="grid-3">
            <label class="field"><span>Nama pemegang / pembeli</span><input name="namaPemegang" required maxlength="120"></label>
            <label class="field"><span>Nomor WhatsApp pembeli</span><input name="kontak" type="tel" inputmode="tel" autocomplete="off" required maxlength="25" placeholder="mis. 081234567890">
              <small class="hint">Dipakai untuk mengirim kode lisensi.</small></label>
            <label class="field"><span>Nama sekolah</span><input name="namaSekolah" maxlength="150"></label>
            <label class="field"><span>Berlaku sampai</span><input name="berlakuSampai" type="date">
              <small class="hint">Kosongkan untuk lisensi tanpa batas waktu.</small></label>
            <label class="field span-2"><span>Catatan</span><input name="catatan" maxlength="500" placeholder="mis. No. pesanan, paket, email"></label>
          </div>
          <button class="btn btn-primary" type="submit">Buat kode lisensi</button>
        </form>
      </section>

      <section class="panel panel-flush">
        <div class="panel-head">
          <h2>${icon('key', 'panel-ico c-gold-ink')} Daftar lisensi</h2>
          <input id="q" type="search" placeholder="Cari kode, pemegang, sekolah…" aria-label="Cari lisensi">
        </div>
        ${items.length ? html`
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Kode</th><th>Pemegang</th><th>Sekolah</th><th>Status</th><th>Berlaku</th><th>Pemakaian</th><th><span class="sr-only">Aksi</span></th></tr></thead>
          <tbody>${items.map((l) => html`
            <tr data-search="${[l.kodeLisensi, l.namaPemegang, l.kontak, l.namaSekolah, l.namaSekolahTerlapor, l.npsnTerlapor].join(' ').toLowerCase()}">
              <td data-label="Kode"><span class="lic-code"><code>${l.kodeLisensi}</code>
                <button class="btn btn-small btn-ghost" data-act="copy" data-code="${l.kodeLisensi}" aria-label="Salin kode" title="Salin kode">${icon('copy')}</button></span></td>
              <td data-label="Pemegang">${l.namaPemegang}<div class="muted small">${l.kontak}</div></td>
              <td data-label="Sekolah">${l.namaSekolahTerlapor || l.namaSekolah || '—'}
                ${l.npsnTerlapor ? html`<div class="muted small">NPSN ${l.npsnTerlapor}</div>` : ''}</td>
              <td data-label="Status"><span class="pill ${STATUS_PILL[l.statusEfektif]}">${l.statusEfektif}</span></td>
              <td data-label="Berlaku">${l.berlakuSampai || 'Tanpa batas'}</td>
              <td data-label="Pemakaian">${l.terikat
                ? html`Terpasang · cek terakhir ${formatDateTime(l.lastCheckAt)}<div class="muted small">v${l.lastVersion || '?'} · ${l.jumlahAkun ?? 0} akun</div>`
                : html`<span class="muted">Belum diaktifkan</span>`}</td>
              <td class="row-actions">
                ${l.statusEfektif !== 'aktif' ? '' : nomorWa(l.kontak)
                  ? html`<a class="btn btn-small btn-wa" href="${tautanWa(l, APP_BASE)}" target="_blank" rel="noopener noreferrer" title="Kirim kode lisensi ke WhatsApp ${l.kontak}">Kirim WA</a>`
                  : html`<button class="btn btn-small" data-act="edit" data-id="${l.lisensiId}" title="Nomor WhatsApp pembeli belum dicatat">Isi nomor WA</button>`}
                <button class="btn btn-small" data-act="edit" data-id="${l.lisensiId}">Ubah</button>
                <button class="btn btn-small ${l.status === 'aktif' ? 'btn-danger-ghost' : ''}" data-act="toggle" data-id="${l.lisensiId}">${l.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}</button>
                ${isSuper && l.terikat ? html`<button class="btn btn-small" data-act="unbind" data-id="${l.lisensiId}">Lepas ikatan</button>` : ''}
              </td>
            </tr>`)}
          </tbody></table></div>` : html`<div class="empty"><p class="muted">Belum ada lisensi. Buat lisensi pertama di atas.</p></div>`}
      </section>
    </div>`);

  const reload = () => pageLicenses(main, s);
  const byId = Object.fromEntries(items.map((l) => [l.lisensiId, l]));

  $('#q', main).addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    $all('tr[data-search]', main).forEach((tr) => { tr.hidden = q && !tr.dataset.search.includes(q); });
  });

  const form = $('#create', main);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(form, null);
    const data = formValues(form);
    if (data.namaPemegang) {
      data.kontak = rapikanNomor(data.kontak);
      if (!data.kontak) return showFormError(form, new ApiError('VALIDATION', 'Nomor WhatsApp belum sesuai. Contoh: 081234567890.', { field: 'kontak' }));
    }
    await withBusy(form.querySelector('button[type=submit]'), async () => {
      try {
        const r = await call('licenses.create', data, { requestId: newRequestId() });
        await dialog({
          title: 'Lisensi dibuat',
          body: html`<p>Kirimkan kode ini kepada <strong>${r.license.namaPemegang}</strong> (${r.license.kontak}).</p>
            <p><code class="big">${r.license.kodeLisensi}</code></p>
            <p><a class="btn btn-wa" href="${tautanWa(r.license, APP_BASE)}" target="_blank" rel="noopener noreferrer">Kirim ke WhatsApp pembeli</a></p>
            <p class="muted small">WhatsApp terbuka dengan pesan yang sudah terisi: kode lisensi, tautan pemasangan, dan panduan. Periksa lalu tekan Kirim.
              Pesan bisa dikirim ulang kapan saja dari tombol <b>Kirim WA</b> di daftar lisensi.</p>`,
          confirmText: 'Selesai', hideCancel: true,
        });
        reload();
      } catch (err) { showFormError(form, err); }
    });
  });

  $all('[data-act]', main).forEach((btn) => btn.addEventListener('click', async () => {
    const { act, id } = btn.dataset;
    const l = byId[id];
    if (act === 'copy') {
      try { await navigator.clipboard.writeText(btn.dataset.code); toast('Kode disalin.', 'success'); }
      catch { toast('Tidak dapat menyalin otomatis. Salin kode secara manual.', 'warn'); }
      return;
    }
    if (act === 'toggle') {
      const next = l.status === 'aktif' ? 'nonaktif' : 'aktif';
      const ok = await dialog({
        title: next === 'nonaktif' ? 'Nonaktifkan lisensi?' : 'Aktifkan lisensi?',
        body: next === 'nonaktif'
          ? html`Sekolah <strong>${l.namaSekolahTerlapor || l.namaSekolah || l.namaPemegang}</strong> tidak dapat login setelah pengecekan berikutnya (paling lambat ±12 jam). Data sekolah tidak dihapus.`
          : html`Sekolah dapat login kembali setelah pengecekan berikutnya (paling lambat ±12 jam).`,
        confirmText: next === 'nonaktif' ? 'Nonaktifkan' : 'Aktifkan', danger: next === 'nonaktif',
      });
      if (!ok) return;
      return withBusy(btn, async () => {
        try { await call('licenses.update', { lisensiId: id, status: next }, { requestId: newRequestId() }); toast('Status lisensi diperbarui.', 'success'); reload(); }
        catch (err) { toast(err.message, 'error'); }
      });
    }
    if (act === 'unbind') {
      const ok = await dialog({
        title: 'Lepas ikatan spreadsheet?',
        body: html`Kode <code>${l.kodeLisensi}</code> dapat diaktifkan di spreadsheet lain (mis. sekolah pindah akun Google).
          Spreadsheet lama akan ditolak pada pengecekan berikutnya.`,
        confirmText: 'Lepas ikatan', danger: true,
      });
      if (!ok) return;
      return withBusy(btn, async () => {
        try { await call('licenses.resetBinding', { lisensiId: id }, { requestId: newRequestId() }); toast('Ikatan dilepas.', 'success'); reload(); }
        catch (err) { toast(err.message, 'error'); }
      });
    }
    if (act === 'edit') return editLicense(l, reload);
  }));
}

async function editLicense(l, reload) {
  const d = document.createElement('dialog');
  d.className = 'dialog';
  d.innerHTML = String(html`
    <form id="ed" novalidate>
      <h2 class="dialog-title">Ubah lisensi <code>${l.kodeLisensi}</code></h2>
      <div class="form-alert alert alert-error" hidden></div>
      <label class="field"><span>Nama pemegang</span><input name="namaPemegang" value="${l.namaPemegang}" required></label>
      <label class="field"><span>Nomor WhatsApp pembeli</span><input name="kontak" type="tel" inputmode="tel" maxlength="120" value="${l.kontak}" placeholder="mis. 081234567890"></label>
      <label class="field"><span>Nama sekolah</span><input name="namaSekolah" value="${l.namaSekolah}"></label>
      <label class="field"><span>Berlaku sampai</span><input name="berlakuSampai" type="date" value="${l.berlakuSampai}">
        <small class="hint">Kosongkan untuk tanpa batas waktu.</small></label>
      <label class="field"><span>Catatan</span><input name="catatan" value="${l.catatan}"></label>
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" id="cancel">Batal</button>
        <button type="submit" class="btn btn-primary">Simpan</button>
      </div>
    </form>`);
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.showModal();
  $('#cancel', d).addEventListener('click', () => d.close());
  const f = $('#ed', d);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(f, null);
    const data = formValues(f);
    // Kontak lama (mis. email) boleh dibiarkan; bila diubah, harus berupa nomor WhatsApp.
    if (data.kontak && data.kontak !== l.kontak) {
      data.kontak = rapikanNomor(data.kontak);
      if (!data.kontak) return showFormError(f, new ApiError('VALIDATION', 'Nomor WhatsApp belum sesuai. Contoh: 081234567890.', { field: 'kontak' }));
    }
    await withBusy(f.querySelector('[type=submit]'), async () => {
      try {
        await call('licenses.update', { lisensiId: l.lisensiId, ...data }, { requestId: newRequestId() });
        d.close();
        toast('Lisensi diperbarui.', 'success');
        reload();
      } catch (err) { showFormError(f, err); }
    });
  });
}

// ---------- Halaman: Akun pusat ----------
async function pageAccounts(main, s) {
  document.title = 'Akun pusat — Pusat Lisensi';
  const { items } = await call('users.list');
  mount(main, html`
    <div class="page">
      <header class="page-head"><div class="page-head-row"><div class="page-head-text"><h1>Akun pusat</h1>
        <p class="muted"><strong>Super admin</strong> mengelola lisensi dan akun. <strong>Operator</strong> hanya membuat dan mengubah lisensi.</p></div></div></header>
      <section class="card"><div class="table-wrap"><table class="table">
        <thead><tr><th>Nama</th><th>Username</th><th>Peran</th><th>Status</th><th>Login terakhir</th><th><span class="sr-only">Aksi</span></th></tr></thead>
        <tbody>${items.map((u) => html`<tr>
          <td data-label="Nama">${u.nama}${u.userId === s.user.userId ? html` <span class="badge">Anda</span>` : ''}</td>
          <td data-label="Username"><code>${u.username}</code></td>
          <td data-label="Peran">${u.role === 'superadmin' ? 'Super admin' : 'Operator'}</td>
          <td data-label="Status"><span class="pill ${u.status === 'aktif' ? 'pill-ok' : 'pill-muted'}">${u.status}</span></td>
          <td data-label="Login terakhir">${formatDateTime(u.lastLoginAt)}</td>
          <td class="row-actions">${u.userId === s.user.userId ? '' : html`
            <button class="btn btn-small" data-act="reset" data-id="${u.userId}" data-u="${u.username}">Reset password</button>
            <button class="btn btn-small" data-act="toggle" data-id="${u.userId}" data-status="${u.status}">${u.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}</button>`}</td>
        </tr>`)}</tbody></table></div></section>
      <section class="card"><h2>Tambah akun</h2>
        <form id="cu" novalidate><div class="form-alert alert alert-error" hidden></div>
          <div class="grid-3">
            <label class="field"><span>Nama</span><input name="nama" required></label>
            <label class="field"><span>Username</span><input name="username" required autocapitalize="none"></label>
            <label class="field"><span>Peran</span><select name="role"><option value="operator">Operator</option><option value="superadmin">Super admin</option></select></label>
          </div>
          <button class="btn btn-primary" type="submit">Buat akun</button></form></section>
    </div>`);
  const reload = () => pageAccounts(main, s);
  const showTemp = (username, temp) => dialog({
    title: 'Password sementara',
    body: html`<dl class="kv"><dt>Username</dt><dd><code>${username}</code></dd><dt>Password</dt><dd><code class="big">${temp}</code></dd></dl>
      <p class="muted small">Hanya ditampilkan sekali; wajib diganti saat login pertama.</p>`,
    confirmText: 'Sudah dicatat', hideCancel: true,
  });
  const f = $('#cu', main);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(f, null);
    await withBusy(f.querySelector('button[type=submit]'), async () => {
      try {
        const v = formValues(f);
        v.username = v.username.toLowerCase();
        const r = await call('users.create', v, { requestId: newRequestId() });
        await showTemp(r.user.username, r.tempPassword);
        reload();
      } catch (err) { showFormError(f, err); }
    });
  });
  $all('[data-act]', main).forEach((b) => b.addEventListener('click', async () => {
    try {
      if (b.dataset.act === 'reset') {
        if (!(await dialog({ title: 'Reset password?', body: html`Password <strong>${b.dataset.u}</strong> diganti dengan password sementara.`, confirmText: 'Reset' }))) return;
        const r = await call('users.resetPassword', { userId: b.dataset.id }, { requestId: newRequestId() });
        await showTemp(b.dataset.u, r.tempPassword);
      } else {
        const next = b.dataset.status === 'aktif' ? 'nonaktif' : 'aktif';
        await call('users.update', { userId: b.dataset.id, status: next }, { requestId: newRequestId() });
      }
      reload();
    } catch (err) { toast(err.message, 'error'); }
  }));
}

// ---------- Halaman: Aktivitas ----------
async function pageActivity(main) {
  document.title = 'Aktivitas — Pusat Lisensi';
  const { items } = await call('activity.list');
  mount(main, html`<div class="page"><header class="page-head"><div class="page-head-row"><div class="page-head-text"><h1>Aktivitas</h1>
    <p class="muted">100 aktivitas terakhir di Pusat Lisensi.</p></div></div></header>
    <section class="card"><div class="table-wrap"><table class="table">
      <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Keterangan</th></tr></thead>
      <tbody>${items.map((a) => html`<tr><td data-label="Waktu">${formatDateTime(a.waktu)}</td><td data-label="Pengguna">${a.username}</td>
        <td data-label="Aksi"><code>${a.aksi}</code></td><td data-label="Keterangan">${a.ringkasan}</td></tr>`)}</tbody>
    </table></div></section></div>`);
}

// ---------- Halaman: Akun saya ----------
async function pageMe(main, s) {
  document.title = 'Akun saya — Pusat Lisensi';
  const u = s.user;
  const initials = String(u.nama || u.username || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  const role = u.role === 'superadmin' ? 'Super Admin' : 'Admin Pusat';
  mount(main, html`<div class="page">
    <header class="page-head"><div class="page-head-row"><div class="page-head-text"><h1>Akun saya</h1><p class="muted">Informasi akun dan penggantian password Pusat Lisensi.</p></div></div></header>
    <div class="account-grid">
      <section class="card profile-card">
        <div class="profile-top">
          <div class="avatar-lg" aria-hidden="true">${initials}</div>
          <div><h2>${u.nama}</h2><p class="muted">@${u.username}</p><span class="pill pill-info">${role}</span></div>
        </div>
        <ul class="info-list">
          <li>${icon('user')}<span>Username</span><b>${u.username}</b></li>
          <li>${icon('badge')}<span>Peran</span><b>${role}</b></li>
          <li>${icon('clock')}<span>Login terakhir</span><b>${formatDateTime(u.lastLoginAt)}</b></li>
        </ul>
      </section>
      <section class="card password-card">
        <div class="card-title-ico">
          <span>${icon('key')}</span>
          <div><h2>Ganti Password</h2><p class="muted small">Password baru berlaku untuk login berikutnya.</p></div>
        </div>
        ${passwordFormHtml('Password lama')}
      </section>
    </div></div>`);
  bindPasswordForm();
}

// ---------- Komponen tampilan ----------
function kpi(tone, ic, value, label) {
  return html`<div class="kpi kpi-${tone}"><span class="kpi-ico">${icon(ic)}</span>
    <span><b>${Number(value || 0).toLocaleString('id-ID')}</b><small>${label}</small></span></div>`;
}

function shelfArt() {
  const colors = ['#c0392b', '#2b6ef2', '#f5b82e', '#1f9d6b', '#8e44ad', '#e67e22', '#34495e', '#16a085'];
  let books = '';
  [24, 92, 160].forEach((top, row) => {
    let x = 8;
    let i = row * 3;
    while (x < 392) {
      const w = 9 + ((i * 7) % 8);
      const h = 50 - ((i * 5) % 16);
      books += `<rect x="${x}" y="${top + 58 - h}" width="${w}" height="${h}" rx="1.5" fill="${colors[i % colors.length]}" opacity=".85"/>`;
      x += w + 2 + ((i % 5 === 0) ? 6 : 0);
      i++;
    }
    books += `<rect x="0" y="${top + 58}" width="400" height="8" fill="#8a5a33"/>`;
  });
  return html([`<svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice"><rect width="400" height="240" fill="#6b4426"/>${books}</svg>`]);
}

initSaveStatus();
watchTables();
window.addEventListener('hashchange', route);
route();
