// Dashboard fondasi. Statistik (PRD 5.2) diisi saat modul Tahap 1 dibangun.
import { CONFIG } from '../config.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { html, mount } from '../ui.js';

const STAT_CARDS = [
  'Total judul buku', 'Total eksemplar', 'Buku tersedia', 'Buku dipinjam',
  'Anggota aktif', 'Transaksi hari ini', 'Peminjaman terlambat', 'Kunjungan bulan ini',
];

export async function renderDashboard(main, { session }) {
  document.title = `Dashboard — ${CONFIG.APP_NAME}`;
  const info = await api('system.info', {}, { token: null });
  store.setSchool({ ...(store.getSchool() || {}), ...info, backendVersion: info.version });
  const profileIncomplete = !info.namaSekolah || !info.namaPerpustakaan;

  mount(main, html`
    <div class="page">
      <header class="page-head">
        <h1>Selamat datang, ${session.user.nama}</h1>
        <p class="muted">${info.namaSekolah || 'Profil sekolah belum diisi'}</p>
      </header>

      ${profileIncomplete ? html`
        <div class="alert alert-info">
          Lengkapi profil sekolah dan perpustakaan agar nama sekolah tampil di aplikasi dan laporan.
          <a href="#/pengaturan/profil">Isi profil sekarang</a>
        </div>` : ''}

      <section class="stats" aria-label="Ringkasan">
        ${STAT_CARDS.map((label) => html`
          <div class="stat"><div class="stat-value">—</div><div class="stat-label">${label}</div></div>`)}
      </section>
      <p class="muted small">Angka ringkasan akan tersedia setelah modul Data Buku, Anggota, dan Transaksi (Tahap 1) dibangun.</p>

      <section class="card">
        <h2>Status sistem</h2>
        <dl class="kv">
          <dt>Aplikasi</dt><dd>${CONFIG.APP_NAME} v${CONFIG.VERSION}</dd>
          <dt>Backend sekolah</dt><dd>v${info.version} (API v${info.apiVersion})</dd>
          <dt>Masuk sebagai</dt><dd>${session.user.username} (${session.user.role})</dd>
        </dl>
      </section>
    </div>`);
}
