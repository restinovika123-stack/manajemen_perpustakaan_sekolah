// Dashboard: sambutan, ringkasan angka, grafik peminjaman, aktivitas, aksi cepat, buku terpopuler, status sistem.
import { CONFIG } from '../config.js';
import { store, setNotifCount } from '../store.js';
import { api } from '../api.js';
import { html, mount, $ } from '../ui.js';
import { pill } from '../components.js';
import { icon } from '../icons.js';

const fmt = (n) => Number(n || 0).toLocaleString('id-ID');
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export async function renderDashboard(main, { session }) {
  document.title = `Dashboard — ${CONFIG.APP_NAME}`;
  const [info, d, opts] = await Promise.all([
    api('system.info', {}, { token: null }),
    api('dashboard.summary'),
    api('master.options'),
  ]);
  store.setSchool({ ...(store.getSchool() || {}), ...info, backendVersion: info.version });
  const bs = document.querySelector('.brand-school');
  if (bs && info.namaSekolah) bs.textContent = info.namaSekolah;
  setNotifCount((d.jatuhTempo || []).length);

  const steps = [
    ['Isi profil sekolah & perpustakaan', !!(info.namaSekolah && info.namaPerpustakaan), '#/pengaturan/profil'],
    ['Buat tahun pelajaran', opts.tahun.length > 0, '#/modul/tahun-pelajaran'],
    ['Buat kelas / rombel', opts.kelas.length > 0, '#/modul/kelas'],
    ['Buat kategori koleksi', opts.kategori.length > 0, '#/modul/kategori'],
    ['Tambahkan data buku & eksemplar', d.judul > 0, '#/modul/buku'],
    ['Tambahkan anggota', d.anggotaAktif > 0, '#/modul/anggota'],
  ];
  const todo = steps.filter((s) => !s[1]).length;
  const k = d.kondisi || {};
  const kTotal = Math.max(1, (k.baik || 0) + (k.rusak_ringan || 0) + (k.rusak_berat || 0) + (k.hilang || 0));
  const bar = (label, n, color) => html`<div class="hbar"><span>${label}</span><div><i class="${color}" style-width="${Math.round((n / kTotal) * 100)}"></i></div><b>${fmt(n)}</b></div>`;
  const oldBackend = !Array.isArray(d.grafikPinjam);

  const kpi = (tone, ic, value, label, href) => html`<a class="kpi kpi-${tone}" href="${href}">
    <span class="kpi-ico">${icon(ic)}</span><span><b>${value}</b><small>${label}</small></span></a>`;

  mount(main, html`<div class="page page-dash">
    <section class="hero">
      <img class="hero-logo" src="assets/img/logo.svg" alt="" width="120" height="100">
      <div class="hero-text">
        <h1>Selamat Datang,<br><b>${session.user.nama}!</b></h1>
        <p>Kelola perpustakaan ${info.namaSekolah || 'sekolah'} dengan mudah dan efisien.</p>
      </div>
      <div class="hero-art" aria-hidden="true">${shelfArt()}</div>
    </section>

    <section class="kpis" aria-label="Ringkasan">
      ${kpi('blue', 'book', fmt(d.judul), 'Jumlah Buku', '#/modul/buku')}
      ${kpi('green', 'layers', fmt(d.eksemplar), 'Eksemplar', '#/modul/eksemplar')}
      ${kpi('purple', 'users', fmt(d.anggotaAktif), 'Anggota Aktif', '#/modul/anggota')}
      ${kpi('orange', 'swap', fmt(d.transaksiHariIni), 'Transaksi Hari Ini', '#/modul/riwayat')}
      ${kpi('teal', 'calendar', fmt(d.dipinjam), 'Sedang Dipinjam', '#/modul/riwayat')}
    </section>

    ${d.terlambat ? html`<a class="alert alert-warn dash-alert" href="#/modul/keterlambatan">${icon('alert')}
      <span><b>${fmt(d.terlambat)} buku terlambat dikembalikan.</b> Lihat daftar keterlambatan →</span></a>` : ''}

    <div class="dash-row dash-row-1">
      <section class="panel">
        <div class="panel-head"><h2>${icon('report', 'panel-ico c-blue-ink')} Grafik Peminjaman Buku</h2>
          ${oldBackend ? '' : html`<label class="range">${icon('calendar')}<select id="range" aria-label="Rentang grafik">
            <option value="7">7 Hari Terakhir</option><option value="30">30 Hari Terakhir</option></select></label>`}</div>
        <div id="chart" class="chart">${oldBackend
          ? html`<p class="muted small">Grafik tersedia setelah kode Apps Script sekolah diperbarui ke versi terbaru.</p>`
          : lineChart(d.grafikPinjam.slice(-7))}</div>
      </section>

      <section class="panel">
        <div class="panel-head"><h2>${icon('history', 'panel-ico c-blue-ink')} Aktivitas Terbaru</h2>
          <a class="more" href="#/modul/riwayat">Lihat Semua ${icon('arrow')}</a></div>
        ${(d.aktivitas || []).length ? html`<ul class="feed">${d.aktivitas.map(feedItem)}</ul>`
          : html`<p class="muted small">${oldBackend ? 'Aktivitas tampil setelah kode Apps Script diperbarui.' : 'Belum ada aktivitas.'}</p>`}
      </section>

      <section class="panel">
        <div class="panel-head"><h2>${icon('bolt', 'panel-ico c-gold-ink')} Aksi Cepat</h2></div>
        <div class="quick">
          <a class="q-blue" href="#/modul/buku">${icon('book')}<span>Tambah Buku</span></a>
          <a class="q-green" href="#/modul/anggota">${icon('userPlus')}<span>Tambah Anggota</span></a>
          <a class="q-purple" href="#/modul/peminjaman">${icon('swap')}<span>Input Peminjaman</span></a>
          <a class="q-orange" href="#/modul/laporan-pelayanan">${icon('file')}<span>Lihat Laporan</span></a>
        </div>
      </section>
    </div>

    <div class="dash-row dash-row-2">
      <section class="panel">
        <div class="panel-head"><h2>${icon('star', 'panel-ico c-gold-ink')} Buku Terpopuler</h2>
          <a class="more" href="#/modul/laporan-pelayanan">Lihat Detail ${icon('arrow')}</a></div>
        ${(d.populer || []).length ? html`<div class="popular">${d.populer.map((b, i) => html`
          <a class="pop" href="#/buku/${b.bukuId}">
            <span class="cover cover-${(hash(b.judul) % 6) + 1}"><i>${b.judul}</i></span>
            <span class="pop-body"><b>${b.judul}</b><span class="pop-count">${fmt(b.jumlah)}x Dipinjam</span></span>
            <span class="pop-rank">#${i + 1}</span></a>`)}</div>`
          : html`<p class="muted small">Belum ada data peminjaman.</p>`}
      </section>

      <section class="panel status">
        <div class="panel-head"><h2>${icon('shield', 'panel-ico c-green-ink')} Status Sistem</h2>
          <span class="online"><i></i>Online</span></div>
        <div class="status-body">
          ${laptopArt()}
          <div>
            <p>Aplikasi Manajemen Perpustakaan berjalan dengan normal.</p>
            <dl class="kv">
              <dt>Aplikasi</dt><dd>v${CONFIG.VERSION}</dd>
              <dt>Backend sekolah</dt><dd>v${info.version} (API v${info.apiVersion})</dd>
              <dt>Masuk sebagai</dt><dd>${session.user.username}</dd>
            </dl>
          </div>
        </div>
      </section>
    </div>

    <div class="dash-row dash-row-3">
      ${todo ? html`<section class="panel"><div class="panel-head"><h2>${icon('check', 'panel-ico c-green-ink')} Langkah awal (${steps.length - todo}/${steps.length} selesai)</h2></div>
        <ol class="checklist">${steps.map(([label, done, href]) => html`<li class="${done ? 'is-done' : ''}">
          <span class="check-dot" aria-hidden="true">${done ? '✓' : ''}</span>
          ${done ? html`<span>${label}</span>` : html`<a href="${href}">${label}</a>`}</li>`)}</ol></section>` : ''}
      <section class="panel panel-flush"><div class="panel-head"><h2>${icon('clock', 'panel-ico c-orange-ink')} Jatuh tempo hari ini / terlambat</h2></div>
        ${d.jatuhTempo && d.jatuhTempo.length ? html`<div class="table-wrap"><table class="table">
          <thead><tr><th>Anggota</th><th>Kelas</th><th class="num">Buku</th><th>Status</th></tr></thead>
          <tbody>${d.jatuhTempo.map((r) => html`<tr><td data-label="Anggota"><b>${r.nama}</b></td><td data-label="Kelas">${r.kelas}</td>
            <td data-label="Buku" class="num">${r.jumlah}</td><td data-label="Status">${r.hari > 0 ? pill('terlambat', `${r.hari} hari`) : pill('perbaikan', 'Hari ini')}</td></tr>`)}</tbody>
        </table></div>` : html`<p class="muted small pad">Tidak ada buku yang jatuh tempo hari ini.</p>`}</section>
      <section class="panel"><div class="panel-head"><h2>${icon('layers', 'panel-ico c-blue-ink')} Kondisi koleksi</h2></div>
        ${bar('Baik', k.baik || 0, 'c-ok')}${bar('Rusak ringan', k.rusak_ringan || 0, 'c-warn')}${bar('Rusak berat', k.rusak_berat || 0, 'c-danger')}${bar('Hilang', k.hilang || 0, 'c-muted')}
      </section>
    </div>
  </div>`);
  // Lebar bar diatur lewat JS (CSP melarang atribut style inline di HTML).
  main.querySelectorAll('[style-width]').forEach((i) => { i.style.width = i.getAttribute('style-width') + '%'; });

  const range = $('#range', main);
  if (range) range.addEventListener('change', () => { mount($('#chart', main), lineChart(d.grafikPinjam.slice(-Number(range.value)))); });
}

// ---------------------------------------------------------------- Grafik garis (SVG)

function lineChart(points) {
  const W = 600, H = 300, L = 34, R = 14, T = 14, B = 30;
  const max = Math.max(4, ...points.map((p) => p.jumlah));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const x = (i) => L + (points.length === 1 ? 0 : (i * (W - L - R)) / (points.length - 1));
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.jumlah).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${y(0)} L${x(0)} ${y(0)} Z`;
  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  const every = points.length > 10 ? Math.ceil(points.length / 8) : 1;
  const label = (p) => {
    const dt = new Date(p.tanggal + 'T00:00:00');
    return points.length > 10 ? `${dt.getDate()}/${dt.getMonth() + 1}` : HARI[dt.getDay()];
  };
  const total = points.reduce((a, p) => a + p.jumlah, 0);
  return html`<svg class="line-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik peminjaman: ${total} buku dalam ${points.length} hari terakhir">
    <defs><linearGradient id="lcFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b6ef2" stop-opacity=".28"/><stop offset="1" stop-color="#2b6ef2" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map((v) => html`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="lc-grid"/><text x="${L - 8}" y="${y(v) + 4}" class="lc-y">${v}</text>`)}
    ${points.map((p, i) => (i % every === 0 || i === points.length - 1) ? html`<text x="${x(i)}" y="${H - 8}" class="lc-x">${label(p)}</text>` : '')}
    <path d="${area}" fill="url(#lcFill)"/>
    <path d="${line}" class="lc-line"/>
    ${points.length <= 10 ? points.map((p, i) => html`<circle cx="${x(i)}" cy="${y(p.jumlah)}" r="5" class="lc-dot"><title>${label(p)}: ${p.jumlah} buku</title></circle>`) : ''}
  </svg>`;
}

function niceStep(max) {
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) || pow * 10;
}

// ---------------------------------------------------------------- Aktivitas

function feedItem(a) {
  const k = String(a.aksi || '');
  const [tone, ic, title] = k.startsWith('loans.create') ? ['green', 'book', 'Peminjaman buku']
    : k.startsWith('returns.') ? ['orange', 'swap', 'Pengembalian buku']
      : k.startsWith('members.') || k.startsWith('import') ? ['blue', 'user', 'Data anggota']
        : k.startsWith('books.') || k.startsWith('copies.') ? ['purple', 'book', 'Data buku']
          : k.startsWith('visits.') || k.startsWith('guests.') ? ['teal', 'door', 'Kunjungan']
            : ['slate', 'activity', 'Aktivitas'];
  return html`<li><span class="feed-ico f-${tone}">${icon(ic)}</span>
    <span class="feed-body"><b>${title}</b><span>${a.ringkasan || k}</span></span>
    <time datetime="${a.waktu}">${waktuSingkat(a.waktu)}</time></li>`;
}

function waktuSingkat(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  if (diff === 1) return 'Kemarin';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

function hash(s) {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

// ---------------------------------------------------------------- Ilustrasi (SVG, tanpa gambar luar)

function shelfArt() {
  const colors = ['#c0392b', '#2b6ef2', '#f5b82e', '#1f9d6b', '#8e44ad', '#e67e22', '#34495e', '#16a085', '#d35400', '#7f8c8d'];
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

function laptopArt() {
  return html([`<svg class="laptop" viewBox="0 0 160 110" aria-hidden="true">
    <ellipse cx="80" cy="66" rx="70" ry="38" fill="#e6efff"/>
    <rect x="34" y="22" width="92" height="60" rx="6" fill="#16305e"/><rect x="40" y="28" width="80" height="48" rx="3" fill="#fff"/>
    <path d="M22 86h116l-8 10H30z" fill="#26467f"/>
    <circle cx="80" cy="52" r="15" fill="#1f9d6b"/><path d="m73 52 5 5 9-10" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M22 26l6 4M18 38h7M28 16l3 6" stroke="#f5b82e" stroke-width="3" stroke-linecap="round"/></svg>`]);
}
