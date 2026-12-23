// Helper tampilan. Semua nilai yang disisipkan lewat html`` otomatis di-escape.
import { icon } from './icons.js';

class SafeHtml {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}

export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderValue(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof SafeHtml) return v.s;
  if (Array.isArray(v)) return v.map(renderValue).join('');
  return escapeHtml(v);
}

/** Template HTML aman: html`<p>${nama}</p>` */
export function html(strings, ...values) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < values.length) out += renderValue(values[i]);
  });
  return new SafeHtml(out);
}

/**
 * Tata letak layar masuk: panel identitas biru tua (ilustrasi rak & buku) + kartu formulir.
 * opts.base     : awalan path aset relatif halaman ('' untuk aplikasi, '../' untuk /pusat).
 * opts.title    : nama aplikasi di panel kiri; opts.tagline: teks kecil di bawahnya.
 * opts.headline : judul besar (SafeHtml boleh memuat <em> untuk kata berwarna emas).
 * opts.lead     : paragraf; opts.pill: teks lencana kuning; opts.features: [[ikon, label], ...].
 */
export function authLayout(card, opts = {}) {
  const base = opts.base || '';
  const feats = opts.features || [['book', 'Kelola Buku'], ['users', 'Manajemen Anggota'], ['report', 'Laporan Lengkap']];
  return html`
    <div class="auth">
      <aside class="auth-side">
        <div class="auth-side-in">
          <div class="auth-logo"><img src="${base}assets/img/logo.svg" alt="" width="76" height="64">
            <div><b>${opts.title || 'Pustaka Sekolah'}</b><small>${opts.tagline || 'Literasi • Prestasi • Masa Depan'}</small></div></div>
          <div class="auth-hero">
            <h2>${opts.headline || html`Administrasi Perpustakaan <em>Sekolah</em> dalam Satu Tempat`}${SPARK}</h2>
            <p>${opts.lead || 'Kelola anggota, peminjaman, kunjungan, inventaris, kegiatan literasi, dan laporan perpustakaan dengan mudah dan efisien.'}</p>
            <div class="auth-pill">${icon('cap')}<span>${opts.pill || 'Perpustakaan Digital untuk Sekolah Maju'}</span></div>
            <ul class="auth-feats">${feats.map(([ic, label]) => html`<li><span>${icon(ic)}</span>${label}</li>`)}</ul>
          </div>
        </div>
        ${ART}
        <footer class="auth-copy">${icon('shield')}<span>© ${new Date().getFullYear()} ${opts.title || 'Pustaka Sekolah'}. ${opts.foot || 'Semua hak dilindungi.'}</span></footer>
      </aside>
      <div class="auth-main"><div class="auth-card">${card}</div></div>
    </div>`;
}

/** Garis aksen kuning di samping judul. */
const SPARK = html(['<svg class="auth-spark" viewBox="0 0 60 50" aria-hidden="true"><path d="M8 30 4 8M22 34 38 16M26 46l28-6"/></svg>']);

/** Ilustrasi rak buku (latar), tumpukan buku, wadah pensil, dan gelombang bawah. Tanpa gambar eksternal. */
const ART = html([`<svg class="auth-art" viewBox="330 0 570 640" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
  <defs>
    <linearGradient id="aDesk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98c55"/><stop offset="1" stop-color="#8a5a33"/></linearGradient>
    <linearGradient id="aWin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fb2f0"/><stop offset="1" stop-color="#2f62b8"/></linearGradient>
    <filter id="aBlur"><feGaussianBlur stdDeviation="3"/></filter>
  </defs>
  <g filter="url(#aBlur)" opacity=".85">
    <rect x="560" y="60" width="340" height="430" fill="url(#aWin)" opacity=".55"/>
    <rect x="470" y="40" width="300" height="470" rx="6" fill="#1b3a78"/>
    <g fill="#24478e"><rect x="470" y="150" width="300" height="10"/><rect x="470" y="260" width="300" height="10"/><rect x="470" y="370" width="300" height="10"/></g>
    <g>
      <rect x="485" y="80" width="18" height="70" fill="#e8eef9"/><rect x="505" y="90" width="14" height="60" fill="#f5b82e"/><rect x="521" y="76" width="20" height="74" fill="#3b82f6"/><rect x="543" y="86" width="15" height="64" fill="#e2e8f0"/><rect x="560" y="80" width="22" height="70" fill="#f97316"/><rect x="600" y="92" width="16" height="58" fill="#93c5fd"/><rect x="618" y="78" width="19" height="72" fill="#fde68a"/><rect x="660" y="84" width="17" height="66" fill="#1d4ed8"/><rect x="679" y="90" width="14" height="60" fill="#fca5a5"/><rect x="712" y="80" width="20" height="70" fill="#e8eef9"/>
      <rect x="490" y="190" width="16" height="70" fill="#f5b82e"/><rect x="508" y="196" width="20" height="64" fill="#e2e8f0"/><rect x="530" y="186" width="15" height="74" fill="#3b82f6"/><rect x="565" y="194" width="22" height="66" fill="#fb923c"/><rect x="589" y="188" width="14" height="72" fill="#e8eef9"/><rect x="630" y="196" width="18" height="64" fill="#60a5fa"/><rect x="650" y="190" width="16" height="70" fill="#fcd34d"/><rect x="690" y="186" width="20" height="74" fill="#e2e8f0"/><rect x="712" y="194" width="15" height="66" fill="#f97316"/>
      <rect x="484" y="300" width="20" height="70" fill="#e2e8f0"/><rect x="506" y="306" width="15" height="64" fill="#2563eb"/><rect x="540" y="298" width="18" height="72" fill="#fcd34d"/><rect x="560" y="304" width="16" height="66" fill="#e8eef9"/><rect x="600" y="300" width="22" height="70" fill="#f97316"/><rect x="624" y="308" width="14" height="62" fill="#93c5fd"/><rect x="660" y="298" width="18" height="72" fill="#e2e8f0"/><rect x="700" y="304" width="20" height="66" fill="#3b82f6"/>
      <rect x="492" y="410" width="18" height="70" fill="#93c5fd"/><rect x="512" y="416" width="20" height="64" fill="#e8eef9"/><rect x="552" y="408" width="16" height="72" fill="#f5b82e"/><rect x="590" y="414" width="18" height="66" fill="#e2e8f0"/><rect x="640" y="410" width="20" height="70" fill="#2563eb"/><rect x="684" y="416" width="16" height="64" fill="#fb923c"/>
    </g>
  </g>
  <path d="M330 560 L900 520 L900 640 L380 640 Z" fill="url(#aDesk)"/>
  <path d="M330 560 L900 520 L900 532 L340 572 Z" fill="#e0a774"/>
  <g transform="translate(470 452) rotate(-4)">
    <rect x="0" y="80" width="250" height="40" rx="6" fill="#e8edf6"/><rect x="0" y="80" width="250" height="10" fill="#cbd5e1"/><rect x="232" y="80" width="18" height="40" fill="#2563eb"/>
    <rect x="18" y="42" width="230" height="40" rx="6" fill="#f97316"/><rect x="18" y="42" width="230" height="9" fill="#fdba74"/><rect x="24" y="66" width="200" height="3" fill="#fff" opacity=".6"/>
    <rect x="34" y="4" width="200" height="40" rx="6" fill="#1d4ed8"/><rect x="34" y="4" width="200" height="9" fill="#60a5fa"/><rect x="40" y="28" width="170" height="3" fill="#fff" opacity=".55"/>
  </g>
  <g transform="translate(760 420)">
    <path d="M-6 0 L-14 -110" stroke="#f5b82e" stroke-width="12" stroke-linecap="round"/><path d="M-14 -110 L-16 -124" stroke="#1f2937" stroke-width="6" stroke-linecap="round"/>
    <path d="M14 0 L18 -125" stroke="#2563eb" stroke-width="12" stroke-linecap="round"/><path d="M18 -125 L18 -138" stroke="#1f2937" stroke-width="6" stroke-linecap="round"/>
    <path d="M32 0 L44 -112" stroke="#1f2937" stroke-width="10" stroke-linecap="round"/>
    <path d="M48 0 L66 -104" stroke="#f5b82e" stroke-width="12" stroke-linecap="round"/><path d="M66 -104 L68 -118" stroke="#1f2937" stroke-width="6" stroke-linecap="round"/>
    <path d="M-28 -6 h104 l-10 126 h-84 z" fill="#f8fafc"/><path d="M-28 -6 h104 v10 h-104z" fill="#e2e8f0"/>
  </g>
</svg>
<svg class="auth-wave" viewBox="0 0 900 120" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 52 C 200 0, 470 40, 900 30 L900 120 L0 120 Z" fill="#f5b82e"/>
  <path d="M0 78 C 220 30, 480 70, 900 56 L900 120 L0 120 Z" fill="#f4f7fd"/>
</svg>`]);

export function mount(el, content) {
  el.innerHTML = String(content);
}

/** Isi data-label sel tabel dari judul kolomnya, dipakai saat tabel tampil sebagai kartu di HP/tablet. */
export function labelTable(table) {
  const heads = [...(table.tHead?.rows[0]?.cells || [])].map((th) =>
    (th.colSpan > 1 || th.querySelector('select, input, .sr-only') ? '' : th.textContent.trim()));
  if (!heads.some(Boolean)) return;
  for (const body of table.tBodies) {
    for (const row of body.rows) {
      if (row.cells.length !== heads.length) continue;
      heads.forEach((h, i) => {
        const cell = row.cells[i];
        if (h && h !== '#' && !cell.dataset.label && cell.childNodes.length) cell.dataset.label = h;
      });
    }
  }
}

/** Pantau tabel yang baru ditampilkan (halaman maupun jendela) lalu beri label. Panggil sekali saat aplikasi mulai. */
export function watchTables(root = document.body) {
  new MutationObserver((list) => {
    const tables = new Set();
    for (const m of list) {
      const own = m.target.closest?.('table.table');
      if (own) tables.add(own);
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.matches('table.table')) tables.add(n);
        n.querySelectorAll('table.table').forEach((t) => tables.add(t));
      }
    }
    tables.forEach(labelTable);
  }).observe(root, { childList: true, subtree: true });
}

export function $(sel, root = document) {
  return root.querySelector(sel);
}

export function $all(sel, root = document) {
  return [...root.querySelectorAll(sel)];
}

// ---------- Toast ----------
export function toast(message, type = 'info', ms = 4000) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// ---------- Status proses pada tombol/form ----------
export async function withBusy(button, fn) {
  const form = button?.form;
  const label = button?.innerHTML; // simpan ikon di dalam tombol
  if (button) {
    button.disabled = true;
    button.classList.add('is-busy');
    button.textContent = 'Memproses…';
  }
  form?.setAttribute('aria-busy', 'true');
  try {
    return await fn();
  } finally {
    if (button) {
      button.disabled = false;
      button.classList.remove('is-busy');
      button.innerHTML = label;
    }
    form?.removeAttribute('aria-busy');
  }
}

/** Tampilkan pesan error di form (dan sorot field jika server menyebutkannya). */
export function showFormError(form, err) {
  $all('.field-error', form).forEach((e) => e.remove());
  $all('[aria-invalid]', form).forEach((e) => e.removeAttribute('aria-invalid'));
  const box = $('.form-alert', form);
  if (box) {
    box.textContent = err ? err.message : '';
    box.hidden = !err;
  }
  const field = err?.details?.field;
  const input = field ? form.elements[field] : null;
  if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  } else if (err && box) {
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

export function formValues(form) {
  const out = {};
  new FormData(form).forEach((v, k) => { out[k] = typeof v === 'string' ? v.trim() : v; });
  return out;
}

// ---------- Dialog ----------
export function dialog({ title, body, confirmText = 'OK', cancelText = 'Batal', danger = false, hideCancel = false }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialog';
    d.innerHTML = String(html`
      <form method="dialog">
        <h2 class="dialog-title">${title}</h2>
        <div class="dialog-body">${body}</div>
        <div class="dialog-actions">
          ${hideCancel ? '' : html`<button value="cancel" class="btn btn-ghost">${cancelText}</button>`}
          <button value="ok" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${confirmText}</button>
        </div>
      </form>`);
    document.body.appendChild(d);
    d.addEventListener('close', () => {
      resolve(d.returnValue === 'ok');
      d.remove();
    });
    d.showModal();
  });
}

/** Tampilkan password sementara sekali saja. */
export function showTempPassword(username, tempPassword) {
  return dialog({
    title: 'Password sementara',
    body: html`
      <p>Berikan informasi ini kepada pemilik akun. Password ini <strong>hanya ditampilkan sekali</strong>
      dan wajib diganti saat login pertama.</p>
      <dl class="kv">
        <dt>Username</dt><dd><code>${username}</code></dd>
        <dt>Password sementara</dt><dd><code class="big">${tempPassword}</code></dd>
      </dl>`,
    confirmText: 'Sudah saya catat',
    hideCancel: true,
  });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Tombol "lihat password" untuk setiap [data-pw-toggle] di dalam root. */
export function bindPasswordToggles(root) {
  root.querySelectorAll('[data-pw-toggle]').forEach((btn) => {
    const input = btn.parentElement.querySelector('input');
    btn.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
      btn.setAttribute('aria-pressed', String(show));
      btn.innerHTML = String(icon(show ? 'eye' : 'eyeOff'));
      input.focus();
    });
  });
}
