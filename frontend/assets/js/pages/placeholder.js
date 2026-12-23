import { CONFIG } from '../config.js';
import { findMenuItem } from '../menu.js';
import { html, mount } from '../ui.js';

const TAHAP = {
  1: 'Tahap 1 — Operasional inti',
  2: 'Tahap 2 — Inventaris dan pemeriksaan',
  3: 'Tahap 3 — Administrasi perpustakaan',
  4: 'Tahap 4 — Laporan dan penyempurnaan',
};

export function renderPlaceholder(main, { path }) {
  const item = findMenuItem(path);
  const title = item ? item.label : 'Modul';
  document.title = `${title} — ${CONFIG.APP_NAME}`;
  mount(main, html`
    <div class="page">
      <header class="page-head"><div class="page-head-row"><div class="page-head-text">
        ${item?.parent ? html`<p class="eyebrow">${item.parent}</p>` : ''}
        <h1>${title}</h1>
      </div></div></header>
      <div class="empty">
        <p><strong>Modul ini belum tersedia.</strong></p>
        <p class="muted">Direncanakan pada ${item ? TAHAP[item.tahap] : 'tahap berikutnya'}.
          Struktur datanya sudah disiapkan di database sekolah.</p>
        <a class="btn" href="#/dashboard">Kembali ke Dashboard</a>
      </div>
    </div>`);
}
