// Titik masuk aplikasi: router berbasis hash (#/...), guard sesi, dan kerangka tampilan.
import { CONFIG } from './config.js';
import { store, getNotifCount, IS_DEMO } from './store.js';
import { api, onAuthProblem } from './api.js';
import { html, mount, $, $all, toast, watchTables } from './ui.js';
import { MENU, findMenuItem } from './menu.js';
import { icon } from './icons.js';
import { initSaveStatus } from './save-status.js';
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
import { renderUpdate, checkUpdateNotice } from './pages/update.js';
import { renderClosing } from './pages/closing.js';
import { renderInstall } from './pages/install.js';
import { initPwa } from './pwa.js';
import { initKamera } from './kamera.js';
import { maybeStartTour, startTour } from './tour.js';
import { renderTextbooks, renderClassLoans, renderClearance, renderLabels, renderImport } from './pages/pelengkap.js';

const app = document.getElementById('app');
initPwa();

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
  '/pengaturan/pembaruan': renderUpdate,
  '/modul/tutup-buku': renderClosing,
  '/pengaturan/pasang-perangkat': renderInstall,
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

  if (IS_DEMO && path === '/hubungkan') return navigate('/login');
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
  maybeStartTour(session);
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
  const current = findMenuItem(path);

  const navItem = (item) => {
    if (item.adminOnly && !isAdmin) return '';
    const active = item.route === path;
    return html`<li><a href="#${item.route}" class="nav-link ${active ? 'is-active' : ''} ${item.ready ? '' : 'is-planned'}"
      ${active ? html`aria-current="page"` : ''}>
      ${icon(item.icon || 'file')}<span>${item.label}</span>${item.ready ? '' : html`<span class="badge">Tahap ${item.tahap}</span>`}</a></li>`;
  };

  const nav = MENU.map((group) => {
    if (!group.children) {
      const active = group.route === path;
      return html`<li data-tour="${group.label}"><a href="#${group.route}" class="nav-top ${active ? 'is-active' : ''}" ${active ? html`aria-current="page"` : ''}>
        ${icon(group.icon)}<span>${group.label}</span></a></li>`;
    }
    const open = group.children.some((c) => c.route === path);
    return html`<li class="nav-group ${open ? 'has-active' : ''}" data-tour="${group.label}">
      <details ${open ? 'open' : ''}>
        <summary class="nav-top">${icon(group.icon)}<span>${group.label}</span>${icon('chevron', 'nav-caret')}</summary>
        <ul>${group.children.map(navItem)}</ul>
      </details></li>`;
  });

  const notif = getNotifCount();
  mount(app, html`
    <div class="shell">
      <aside class="sidebar" id="sidebar">
        <div class="brand">
          <img src="assets/img/logo.svg" alt="" width="84" height="70">
          <div class="brand-name">${CONFIG.APP_NAME}</div>
          <div class="brand-school">${school.namaSekolah || 'Literasi · Prestasi · Masa Depan'}</div>
        </div>
        <nav aria-label="Menu utama"><ul class="nav">${nav}</ul></nav>
        <div class="sidebar-art" aria-hidden="true"></div>
      </aside>
      <div class="sidebar-backdrop" id="backdrop"></div>
      <div class="content">
        <header class="topbar">
          <button class="icon-btn icon-box" id="menuToggle" aria-label="Buka menu" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
          <nav class="crumb" aria-label="Lokasi">
            <a class="icon-box" href="#/dashboard" aria-label="Dashboard">${icon('home')}</a>
            ${current && current.parent ? html`<span class="crumb-parent">${current.parent}</span>${icon('chevron', 'crumb-sep')}` : ''}
            <span class="topbar-title">${current ? current.label : 'Dashboard'}</span>
          </nav>
          <a class="icon-btn bell" href="#/modul/keterlambatan" aria-label="Pemberitahuan: ${notif} anggota terlambat atau jatuh tempo">
            ${icon('bell')}<span class="bell-count" id="bellCount" ${notif ? '' : 'hidden'}>${notif > 99 ? '99+' : notif}</span></a>
          <details class="user-menu">
            <summary>
              <span class="avatar" aria-hidden="true">${icon('user')}</span>
              <span class="user-text"><span class="user-name">${session.user.nama}</span>
                <span class="user-role">${isAdmin ? 'Administrator' : 'Petugas'}</span></span>
              ${icon('down', 'user-caret')}
            </summary>
            <div class="user-pop">
              <a href="#/pengaturan/akun">${icon('key')} Akun saya</a>
              <a href="panduan/index.html" target="_blank" rel="noopener">${icon('book')} Panduan petugas</a>
              <a href="#/pengaturan/pasang-perangkat">${icon('download')} Instal aplikasi</a>
              <button type="button" id="tourBtn">${icon('info')} Tur aplikasi</button>
              ${isAdmin ? html`<a href="#/pengaturan/profil">${icon('gear')} Profil & aturan</a>` : ''}
              <button type="button" id="logoutBtn">${icon('logout')} Keluar</button>
            </div>
          </details>
        </header>
        <main id="main" class="main" tabindex="-1"></main>
      </div>
    </div>`);

  const sidebar = $('#sidebar');
  const toggle = $('#menuToggle');
  const mobile = () => window.matchMedia('(max-width: 1200px)').matches;
  const setOpen = (open) => {
    if (mobile()) {
      sidebar.classList.toggle('is-open', open);
      $('#backdrop').classList.toggle('is-open', open);
    } else {
      document.body.classList.toggle('sidebar-collapsed', !open);
    }
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(mobile() ? !sidebar.classList.contains('is-open') : document.body.classList.contains('sidebar-collapsed')));
  $('#backdrop').addEventListener('click', () => setOpen(false));
  $all('.nav-link, .nav-top[href]', sidebar).forEach((a) => a.addEventListener('click', () => { if (mobile()) setOpen(false); }));
  $('#logoutBtn').addEventListener('click', logout);
  $('#tourBtn').addEventListener('click', () => { $('.user-menu').open = false; startTour(session); });
  const um = $('.user-menu');
  document.addEventListener('click', (e) => { if (um.open && !um.contains(e.target)) um.open = false; });

  if (isAdmin) checkUpdateNotice($('.topbar'));

  // Nama sekolah belum tersimpan di perangkat (mis. profil baru diisi) → ambil di latar belakang.
  if (!school.namaSekolah && !renderShell.fetching) {
    renderShell.fetching = true;
    api('system.info', {}, { token: null }).then((info) => {
      if (!info.namaSekolah) return;
      store.setSchool({ ...(store.getSchool() || {}), namaSekolah: info.namaSekolah, namaPerpustakaan: info.namaPerpustakaan, jenjang: info.jenjang });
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

initSaveStatus();
watchTables();
initKamera();
if (IS_DEMO) import('./demo/ribbon.js').then((m) => m.initDemoRibbon());
window.addEventListener('hashchange', route);
route();
