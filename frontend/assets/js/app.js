// Titik masuk aplikasi: router berbasis hash (#/...), guard sesi, dan kerangka tampilan.
import { CONFIG } from './config.js';
import { store } from './store.js';
import { api, onAuthProblem } from './api.js';
import { html, mount, $, $all, toast } from './ui.js';
import { MENU } from './menu.js';
import { renderConnect } from './pages/connect.js';
import { renderLogin } from './pages/login.js';
import { renderForcedPasswordChange } from './pages/change-password.js';
import { renderDashboard } from './pages/dashboard.js';
import { renderSettingsProfile } from './pages/settings-profile.js';
import { renderAccount } from './pages/account.js';
import { renderUsers } from './pages/users.js';
import { renderPlaceholder } from './pages/placeholder.js';
import { renderKategori, renderKelas } from './pages/master.js';
import { renderBooks, renderBookDetail, renderCopies } from './pages/books.js';
import { renderMembers } from './pages/members.js';
import { renderLoan, renderReturn, renderHistory, renderLoanDetail, renderOverdue, renderHolidays } from './pages/circulation.js';
import { renderVisits, renderVisitRecap, renderGuests } from './pages/services.js';
import { renderSerials, renderReportInventory, renderReportService } from './pages/reports.js';
import { renderOpname, renderConditions, renderLosses, renderDeletions } from './pages/inventory.js';
import { renderProposals, renderProcurements, renderReceipts } from './pages/procurement.js';
import { renderPrograms, renderActivities, renderDocumentation, renderEvaluations, renderRankings, renderFacilities, renderStaff, renderTrainings, renderJournal, renderPartnerships, renderInstitutionDocs } from './pages/admin.js';
import { renderAccreditation, renderStandards, renderReportActivities, renderReportManagement, renderReportPeriodic, renderIplm, renderArchive, renderPrintSettings, renderBackup } from './pages/tahap4.js';
import { renderTextbooks, renderClassLoans, renderClearance, renderLabels, renderImport } from './pages/pelengkap.js';

const app = document.getElementById('app');

// Halaman tanpa kerangka (layar penuh).
const AUTH_ROUTES = {
  '/hubungkan': renderConnect,
  '/login': renderLogin,
  '/ganti-password': renderForcedPasswordChange,
};

// Halaman di dalam kerangka aplikasi (butuh login).
const SHELL_ROUTES = {
  '/dashboard': renderDashboard,
  '/pengaturan/profil': renderSettingsProfile,
  '/pengaturan/akun': renderAccount,
  '/pengaturan/pengguna': renderUsers,
  // Tahap 1A — data master
  '/modul/kategori': renderKategori,
  '/modul/jenis-koleksi': renderKategori,
  '/modul/kelas': renderKelas,
  '/modul/tahun-pelajaran': renderKelas,
  '/modul/buku': renderBooks,
  '/modul/eksemplar': renderCopies,
  '/modul/anggota': renderMembers,
  // Tahap 1B — sirkulasi
  '/modul/peminjaman': renderLoan,
  '/modul/pengembalian': renderReturn,
  '/modul/riwayat': renderHistory,
  '/modul/keterlambatan': renderOverdue,
  '/modul/denda': renderOverdue,
  '/modul/hari-libur': renderHolidays,
  // Tahap 1C — layanan
  '/modul/kunjungan': renderVisits,
  '/modul/kunjungan-rekap': renderVisitRecap,
  '/modul/buku-tamu': renderGuests,
  '/modul/baca-di-tempat': renderGuests,
  // Tahap 1D — pelengkap
  '/modul/buku-paket': renderTextbooks,
  '/modul/pinjam-kelas': renderClassLoans,
  '/modul/bebas-pustaka': renderClearance,
  '/modul/cetak-label': renderLabels,
  '/modul/import-anggota': renderImport,
  // Tahap 2A — pengadaan
  '/modul/usulan-buku': renderProposals,
  '/modul/pengadaan': renderProcurements,
  '/modul/penerimaan': renderReceipts,
  // Tahap 2B — inventaris
  '/modul/stock-opname': renderOpname,
  '/modul/kondisi': renderConditions,
  '/modul/hilang-rusak': renderLosses,
  '/modul/penghapusan': renderDeletions,
  // Tahap 2C — berseri & laporan
  '/modul/berseri': renderSerials,
  '/modul/laporan-inventaris': renderReportInventory,
  '/modul/laporan-pelayanan': renderReportService,
  // Tahap 3
  '/modul/program-kerja': renderPrograms,
  '/modul/kegiatan': renderActivities,
  '/modul/dokumentasi': renderDocumentation,
  '/modul/evaluasi': renderEvaluations,
  '/modul/peringkat': renderRankings,
  '/modul/sarpras': renderFacilities,
  '/modul/tenaga': renderStaff,
  '/modul/pelatihan': renderTrainings,
  '/modul/jurnal-harian': renderJournal,
  '/modul/kerja-sama': renderPartnerships,
  '/modul/dokumen-lembaga': renderInstitutionDocs,
  // Tahap 4
  '/modul/bukti-akreditasi': renderAccreditation,
  '/modul/cek-standar': renderStandards,
  '/modul/laporan-kegiatan': renderReportActivities,
  '/modul/laporan-pengelolaan': renderReportManagement,
  '/modul/laporan-bulanan': renderReportPeriodic,
  '/modul/ekspor-pendataan': renderIplm,
  '/modul/arsip-laporan': renderArchive,
  '/modul/cetak': renderPrintSettings,
  '/modul/backup': renderBackup,
};

// Rute berparameter: [awalan, handler, menu yang disorot]
const PARAM_ROUTES = [
  ['/buku/', renderBookDetail, '/modul/buku'],
  ['/transaksi/', renderLoanDetail, '/modul/riwayat'],
  ['/modul/buku-paket/', renderTextbooks, '/modul/buku-paket'],
  ['/modul/pengadaan/', renderProcurements, '/modul/pengadaan'],
  ['/modul/stock-opname/', renderOpname, '/modul/stock-opname'],
  ['/modul/berseri/', renderSerials, '/modul/berseri'],
];
const NAV_ALIAS = { '/modul/jenis-koleksi': '/modul/kategori', '/modul/denda': '/modul/keterlambatan', '/modul/kunjungan-rekap': '/modul/kunjungan', '/modul/import-anggota': '/modul/anggota' };

function resolveRoute(path) {
  if (SHELL_ROUTES[path]) return { handler: SHELL_ROUTES[path], navPath: NAV_ALIAS[path] || path };
  const p = PARAM_ROUTES.find(([prefix]) => path.startsWith(prefix));
  if (p) return { handler: p[1], navPath: p[2] };
  if (path.startsWith('/modul/')) return { handler: renderPlaceholder, navPath: path };
  return { handler: null, navPath: path };
}

export function navigate(path) {
  if (location.hash !== '#' + path) location.hash = '#' + path;
  else route();
}

function currentPath() {
  const p = location.hash.replace(/^#/, '').split('?')[0];
  return p || '/';
}

async function route() {
  const path = currentPath();
  // Dialog yang masih terbuka (mis. pengguna menekan tombol Kembali) ditutup saat pindah halaman.
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  document.body.classList.remove('kiosk'); // mode layar penuh kunjungan berakhir saat pindah halaman
  const hasApi = !!store.getApiUrl();
  const session = store.getSession();

  if (!hasApi && path !== '/hubungkan') return navigate('/hubungkan');
  if (AUTH_ROUTES[path]) {
    if (path === '/login' && session && !session.user.mustChangePassword) return navigate('/dashboard');
    if (path === '/ganti-password' && !session) return navigate('/login');
    document.title = CONFIG.APP_NAME;
    return AUTH_ROUTES[path](app, { navigate });
  }
  if (!session) return navigate('/login');
  if (session.user.mustChangePassword) return navigate('/ganti-password');
  if (path === '/') return navigate('/dashboard');

  const { handler, navPath } = resolveRoute(path);
  renderShell(navPath, session);
  const main = $('#main');
  if (!handler) {
    mount(main, html`<div class="page"><h1>Halaman tidak ditemukan</h1><p><a href="#/dashboard">Kembali ke Dashboard</a></p></div>`);
    return;
  }
  try {
    await handler(main, { navigate, path, session });
  } catch (err) {
    if (err.code === 'UNAUTHENTICATED' || err.code === 'PASSWORD_CHANGE_REQUIRED') return; // ditangani onAuthProblem
    mount(main, html`<div class="page"><div class="alert alert-error">${err.message}</div>
      <button class="btn" id="retry">Coba lagi</button></div>`);
    $('#retry', main).addEventListener('click', route);
  }
}

// ---------- Kerangka aplikasi ----------
function renderShell(path, session) {
  const school = store.getSchool() || {};
  const isAdmin = session.user.role === 'admin';

  const navItem = (item) => {
    if (item.adminOnly && !isAdmin) return '';
    const active = item.route === path;
    return html`<li><a href="#${item.route}" class="nav-link ${active ? 'is-active' : ''} ${item.ready ? '' : 'is-planned'}"
      ${active ? html`aria-current="page"` : ''}>
      <span>${item.label}</span>${item.ready ? '' : html`<span class="badge">Tahap ${item.tahap}</span>`}</a></li>`;
  };

  const nav = MENU.map((group) => {
    if (!group.children) return navItem(group);
    const open = group.children.some((c) => c.route === path);
    return html`<li class="nav-group">
      <details ${open ? 'open' : ''}>
        <summary>${group.label}</summary>
        <ul>${group.children.map(navItem)}</ul>
      </details></li>`;
  });

  mount(app, html`
    <div class="shell">
      <aside class="sidebar" id="sidebar">
        <div class="brand">
          <img src="assets/img/icon.svg" alt="" width="28" height="28">
          <div>
            <div class="brand-name">${CONFIG.APP_NAME}</div>
            <div class="brand-school">${school.namaSekolah || 'Sekolah'}</div>
          </div>
        </div>
        <nav aria-label="Menu utama"><ul class="nav">${nav}</ul></nav>
      </aside>
      <div class="sidebar-backdrop" id="backdrop"></div>
      <div class="content">
        <header class="topbar">
          <button class="btn btn-ghost icon-btn" id="menuToggle" aria-label="Buka menu" aria-controls="sidebar" aria-expanded="false">☰</button>
          <div class="topbar-title">${school.namaSekolah || 'Profil sekolah belum diisi'}${school.namaPerpustakaan ? html` <span class="muted">· ${school.namaPerpustakaan}</span>` : ''}</div>
          <div class="topbar-user">
            <span class="avatar" aria-hidden="true">${initials(session.user.nama)}</span>
            <span class="user-name">${session.user.nama}</span>
            <span class="user-role">${session.user.role === 'admin' ? 'Admin' : 'Petugas'}</span>
            <button class="btn btn-ghost btn-small" id="logoutBtn">Keluar</button>
          </div>
        </header>
        <main id="main" class="main" tabindex="-1"></main>
      </div>
    </div>`);

  const sidebar = $('#sidebar');
  const toggle = $('#menuToggle');
  const setOpen = (open) => {
    sidebar.classList.toggle('is-open', open);
    $('#backdrop').classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(!sidebar.classList.contains('is-open')));
  $('#backdrop').addEventListener('click', () => setOpen(false));
  $all('.nav-link', sidebar).forEach((a) => a.addEventListener('click', () => setOpen(false)));
  $('#logoutBtn').addEventListener('click', logout);

  // Nama sekolah belum tersimpan di perangkat (mis. profil baru diisi) → ambil di latar belakang.
  if (!school.namaSekolah && !renderShell.fetching) {
    renderShell.fetching = true;
    api('system.info', {}, { token: null }).then((info) => {
      if (!info.namaSekolah) return;
      store.setSchool({ ...(store.getSchool() || {}), namaSekolah: info.namaSekolah, namaPerpustakaan: info.namaPerpustakaan, jenjang: info.jenjang });
      const tt = document.querySelector('.topbar-title');
      if (tt) tt.textContent = info.namaSekolah + (info.namaPerpustakaan ? ' · ' + info.namaPerpustakaan : '');
      const bs = document.querySelector('.brand-school');
      if (bs) bs.textContent = info.namaSekolah;
    }).catch(() => {}).finally(() => { renderShell.fetching = false; });
  }
}

function initials(nama) {
  return String(nama || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

export async function logout() {
  try {
    await api('auth.logout');
  } catch {
    /* tetap keluar di sisi perangkat walau server tidak terjangkau */
  }
  store.clearSession();
  navigate('/login');
}

onAuthProblem((err) => {
  if (err.code === 'PASSWORD_CHANGE_REQUIRED') {
    navigate('/ganti-password');
    return;
  }
  store.clearSession();
  toast(err.message, 'warn');
  navigate('/login');
});

window.addEventListener('hashchange', route);
route();
