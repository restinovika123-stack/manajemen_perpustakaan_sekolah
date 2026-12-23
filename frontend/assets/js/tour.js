// Tur pengenalan menu untuk pengguna yang pertama kali login.
// Menyorot setiap grup menu di sidebar (beserta isi submenunya), lalu ikon pemberitahuan dan menu akun.
// Muncul otomatis sekali per akun per perangkat; bisa diulang dari menu akun → "Tur aplikasi".
import { MENU } from './menu.js';
import { html, mount } from './ui.js';
import { icon } from './icons.js';

const doneKey = (user) => `pustaka.tour.${user.userId || user.username}`;

/** Penjelasan singkat setiap grup menu (admin & petugas dapat berbeda). */
const INFO = {
  Dashboard: 'Halaman awal. Lihat ringkasan koleksi, anggota aktif, transaksi hari ini, buku terlambat, grafik peminjaman, dan buku terpopuler.',
  'Data Master': 'Data dasar perpustakaan: buku, eksemplar, anggota, dan kelas. Lengkapi bagian ini sebelum melayani peminjaman.',
  Transaksi: 'Layanan sirkulasi harian. Pindai kartu anggota dan barcode buku; jatuh tempo dan denda dihitung otomatis.',
  'Kunjungan & Layanan': 'Catat setiap anggota dan tamu yang datang. Angkanya otomatis masuk ke laporan dan tingkat kegemaran membaca.',
  'Inventaris dan Pengadaan': 'Siklus koleksi: usulan, pengadaan, penerimaan buku baru, stock opname, perawatan, sampai penghapusan.',
  'Program dan Kegiatan': 'Program kerja tahunan dan kegiatan literasi beserta foto dokumentasi dan evaluasinya.',
  'Sarana dan Tenaga': 'Data ruang dan perabot, petugas, pelatihan, jurnal harian, dan kerja sama. Semua masuk ke laporan tahunan.',
  Akreditasi: 'Simpan dokumen kelembagaan, kumpulkan bukti fisik, dan cek pemenuhan Standar Nasional Perpustakaan sekolah.',
  'Pusat Laporan': 'Semua laporan siap Cetak/PDF, Word, dan Excel sesuai Peraturan Perpusnas No. 4 Tahun 2024, plus arsip laporan resmi.',
  Pengaturan: {
    admin: 'Profil sekolah dan aturan peminjaman, tahun pelajaran, hari libur, format cetak, backup, pengguna, dan pembaruan aplikasi.',
    petugas: 'Kalender hari libur, format cetak, dan akun Anda.',
  },
  'Instal Aplikasi': 'Pasang Pustaka Sekolah di laptop, HP, tablet, MacBook, atau iPhone, sehingga ikonnya ada di layar utama atau desktop.',
};

const LANGKAH_AWAL = {
  admin: [
    ['Profil & Aturan', '/pengaturan/profil', 'isi data sekolah, NPSN, kepala sekolah, dan aturan pinjam/denda'],
    ['Tahun Pelajaran', '/modul/tahun-pelajaran', 'buat tahun pelajaran dan semester aktif'],
    ['Data Kelas', '/modul/kelas', 'buat daftar rombel'],
    ['Data Anggota', '/modul/anggota', 'impor siswa dari Excel/Dapodik'],
    ['Data Buku', '/modul/buku', 'masukkan koleksi beserta eksemplarnya'],
    ['Kelola Pengguna', '/pengaturan/pengguna', 'buat akun untuk setiap petugas'],
  ],
  petugas: [
    ['Kunjungan Anggota', '/modul/kunjungan', 'catat anggota yang datang'],
    ['Peminjaman', '/modul/peminjaman', 'layani peminjaman dengan pindai kartu & barcode'],
    ['Pengembalian', '/modul/pengembalian', 'terima buku kembali, denda dihitung otomatis'],
  ],
};

function buildSteps(session) {
  const role = session.user.role === 'admin' ? 'admin' : 'petugas';
  const nama = String(session.user.nama || '').split(/\s+/)[0] || 'Anda';
  const steps = [{
    center: true, title: `Selamat datang, ${nama}!`,
    body: html`<p>Tur singkat ini (±1 menit) memperkenalkan setiap menu Pustaka Sekolah. Gunakan tombol <b>Lanjut</b> atau tombol panah di keyboard.</p>`,
    next: 'Mulai tur', skip: 'Lewati',
  }];
  MENU.forEach((g) => {
    const kids = (g.children || []).filter((c) => !(c.adminOnly && role !== 'admin'));
    if (g.children && !kids.length) return;
    const info = typeof INFO[g.label] === 'object' ? INFO[g.label][role] : INFO[g.label];
    steps.push({
      target: `.sidebar [data-tour="${g.label}"]`, side: 'right', expand: !!g.children, title: g.label,
      body: html`<p>${info || ''}</p>${kids.length ? html`<ul class="tour-list">${kids.map((c) => html`<li>${icon(c.icon || 'file')}<span><b>${c.label}</b>${c.desc ? html` — ${c.desc}` : ''}</span></li>`)}</ul>` : ''}`,
    });
  });
  steps.push({
    target: '.topbar .bell', side: 'bottom', title: 'Pemberitahuan',
    body: html`<p>Angka merah menunjukkan anggota yang terlambat atau jatuh tempo hari ini. Klik untuk membuka daftar keterlambatan.</p>`,
  });
  steps.push({
    target: '.topbar .user-menu', side: 'bottom', title: 'Menu akun',
    body: html`<p>Ganti password, buka <b>Panduan petugas</b>, <b>Instal aplikasi</b>, ulangi <b>Tur aplikasi</b> ini, atau keluar.</p>`,
  });
  steps.push({
    center: true, title: 'Siap digunakan!',
    body: html`<p>${role === 'admin' ? 'Langkah awal yang disarankan untuk admin:' : 'Pekerjaan harian petugas dimulai dari:'}</p>
      <ol class="tour-steps">${LANGKAH_AWAL[role].map(([l, r, d]) => html`<li><a href="#${r}" data-tour-go>${l}</a> — ${d}</li>`)}</ol>
      <p class="small muted">Setiap kali menyimpan, tunggu tanda <b>“Tersimpan”</b> di pojok layar. Tur bisa diulang dari menu akun → <b>Tur aplikasi</b>.</p>`,
    next: 'Selesai',
  });
  return steps;
}

let active = null;

/** Mulai tur otomatis bila akun ini belum pernah melihatnya di perangkat ini. */
export function maybeStartTour(session) {
  if (active || !session || !session.user) return;
  try { if (localStorage.getItem(doneKey(session.user))) return; } catch { return; }
  setTimeout(() => { if (document.querySelector('.sidebar') && !document.querySelector('dialog[open]')) startTour(session); }, 700);
}

export function startTour(session) {
  if (active) return;
  const steps = buildSteps(session);
  const mobile = () => window.matchMedia('(max-width: 1200px)').matches;
  const restore = { collapsed: document.body.classList.contains('sidebar-collapsed'), opened: [] };
  document.body.classList.remove('sidebar-collapsed');

  const block = document.createElement('div'); block.className = 'tour-block';
  const spot = document.createElement('div'); spot.className = 'tour-spot';
  const pop = document.createElement('div'); pop.className = 'tour-pop';
  pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); pop.setAttribute('aria-labelledby', 'tourTitle');
  document.body.append(block, spot, pop);
  document.body.classList.add('tour-on');
  let i = 0;
  let timer = 0;

  const sidebarOpen = (open) => {
    const sb = document.querySelector('.sidebar');
    const bd = document.getElementById('backdrop');
    if (!sb) return;
    sb.classList.toggle('is-open', open && mobile());
    bd?.classList.toggle('is-open', open && mobile());
  };

  const place = () => {
    const s = steps[i];
    const el = s.target ? document.querySelector(s.target) : null;
    const vw = window.innerWidth, vh = window.innerHeight;
    if (!el || s.center) {
      spot.className = 'tour-spot is-center';
      spot.style.left = `${vw / 2}px`; spot.style.top = `${vh / 2}px`; spot.style.width = '0px'; spot.style.height = '0px';
      pop.className = 'tour-pop is-center';
      pop.style.left = ''; pop.style.top = '';
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = 5;
    spot.className = 'tour-spot';
    spot.style.left = `${r.left - pad}px`; spot.style.top = `${Math.max(r.top - pad, 2)}px`;
    spot.style.width = `${r.width + pad * 2}px`; spot.style.height = `${Math.min(r.height + pad * 2, vh - 4)}px`;
    if (mobile()) { pop.className = 'tour-pop is-sheet'; pop.style.left = ''; pop.style.top = ''; return; }
    pop.className = 'tour-pop';
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left, top;
    if (s.side === 'right') { left = r.right + 18; top = Math.min(Math.max(r.top, 12), vh - ph - 12); }
    else { left = Math.min(Math.max(r.right - pw, 12), vw - pw - 12); top = r.bottom + 14; }
    pop.style.left = `${Math.max(left, 12)}px`; pop.style.top = `${Math.max(top, 12)}px`;
  };

  const show = () => {
    const s = steps[i];
    // Buka grup menu yang sedang dibahas; tutup kembali grup sebelumnya yang dibuka tur.
    restore.opened.forEach((d) => { d.open = false; }); restore.opened = [];
    sidebarOpen(!!s.target && s.side === 'right');
    const el = s.target ? document.querySelector(s.target) : null;
    if (el && s.expand) {
      const d = el.querySelector('details');
      if (d && !d.open) { d.open = true; restore.opened.push(d); }
    }
    if (el) el.scrollIntoView({ block: mobile() ? 'start' : 'nearest' });
    const last = i === steps.length - 1;
    const counter = s.center ? '' : html`<span class="tour-count">${i} / ${steps.length - 2}</span>`;
    mount(pop, html`
      <div class="tour-head"><h2 id="tourTitle">${s.title}</h2>${counter}</div>
      <div class="tour-body">${s.body}</div>
      <div class="tour-actions">
        ${!last ? html`<button type="button" class="btn btn-ghost btn-small" data-act="skip">${s.skip || 'Lewati tur'}</button>` : ''}
        <span class="tour-gap"></span>
        ${i > 0 && !last ? html`<button type="button" class="btn btn-small" data-act="prev">Kembali</button>` : ''}
        <button type="button" class="btn btn-primary btn-small" data-act="next">${s.next || (last ? 'Selesai' : 'Lanjut')}</button>
      </div>`);
    pop.scrollTop = 0; pop.querySelector('.tour-body').scrollTop = 0;
    pop.querySelector('[data-act="next"]').focus({ preventScroll: true });
    requestAnimationFrame(place);
  };

  const end = () => {
    try { localStorage.setItem(doneKey(session.user), new Date().toISOString()); } catch { /* abaikan */ }
    clearInterval(timer);
    window.removeEventListener('resize', place);
    document.removeEventListener('keydown', onKey, true);
    restore.opened.forEach((d) => { d.open = false; });
    sidebarOpen(false);
    if (restore.collapsed) document.body.classList.add('sidebar-collapsed');
    document.body.classList.remove('tour-on');
    block.remove(); spot.remove(); pop.remove();
    active = null;
  };
  const go = (d) => { const n = i + d; if (n < 0) return; if (n >= steps.length) { end(); return; } i = n; show(); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); end(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    else if (e.key === 'Tab') { // fokus tetap di dalam gelembung tur
      const f = [...pop.querySelectorAll('button, a[href]')];
      if (!f.length) return;
      const at = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  };
  pop.addEventListener('click', (e) => {
    const link = e.target.closest('[data-tour-go]');
    if (link) { end(); return; } // biarkan tautan membuka halaman tujuan
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'next') go(1); else if (act === 'prev') go(-1); else if (act === 'skip') end();
  });
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', place);
  timer = setInterval(place, 400); // ikuti perubahan tata letak (spanduk, pemuatan halaman)
  active = { end };
  show();
}
