// Dashboard (storyboard S-05): ringkasan koleksi, sirkulasi, kunjungan, dan langkah awal sekolah baru.
import { CONFIG } from '../config.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { html, mount } from '../ui.js';
import { pageHead, pill, tanggal } from '../components.js';

const fmt = (n) => Number(n || 0).toLocaleString('id-ID');

export async function renderDashboard(main, { session }) {
  document.title = `Dashboard — ${CONFIG.APP_NAME}`;
  const [info, d, opts] = await Promise.all([
    api('system.info', {}, { token: null }),
    api('dashboard.summary'),
    api('master.options'),
  ]);
  store.setSchool({ ...(store.getSchool() || {}), ...info, backendVersion: info.version });
  const tt = document.querySelector('.topbar-title');
  if (tt && info.namaSekolah) tt.textContent = info.namaSekolah + (info.namaPerpustakaan ? ' · ' + info.namaPerpustakaan : '');
  const bs = document.querySelector('.brand-school');
  if (bs && info.namaSekolah) bs.textContent = info.namaSekolah;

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

  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Beranda', title: `Selamat datang, ${session.user.nama}`, subtitle: info.namaSekolah || 'Profil sekolah belum diisi',
      actions: html`<a class="btn" href="#/modul/anggota">Anggota</a><a class="btn btn-primary" href="#/modul/buku">Data Buku</a>` })}

    <section class="stats stats-6" aria-label="Ringkasan">
      ${[
        ['Judul buku', fmt(d.judul)], ['Eksemplar', fmt(d.eksemplar)], ['Tersedia', fmt(d.tersedia)],
        ['Sedang dipinjam', fmt(d.dipinjam)], ['Terlambat', d.terlambat ? html`<span class="text-danger">${fmt(d.terlambat)}</span>` : '0'],
        ['Anggota aktif', fmt(d.anggotaAktif)], ['Transaksi hari ini', fmt(d.transaksiHariIni)], ['Kunjungan bulan ini', fmt(d.kunjunganBulanIni)],
      ].map(([label, v]) => html`<div class="stat"><div class="stat-value">${v}</div><div class="stat-label">${label}</div></div>`)}
    </section>

    <div class="side-r">
      <div class="stack">
        ${todo ? html`<section class="card"><h2>Langkah awal (${steps.length - todo}/${steps.length} selesai)</h2>
          <ol class="checklist">${steps.map(([label, done, href]) => html`<li class="${done ? 'is-done' : ''}">
            <span class="check-dot" aria-hidden="true">${done ? '✓' : ''}</span>
            ${done ? html`<span>${label}</span>` : html`<a href="${href}">${label}</a>`}</li>`)}</ol></section>` : ''}
        ${d.jatuhTempo && d.jatuhTempo.length ? html`<section class="card card-flush"><div class="table-wrap"><table class="table">
          <thead><tr><th>Jatuh tempo hari ini / terlambat</th><th>Kelas</th><th class="num">Buku</th><th>Status</th></tr></thead>
          <tbody>${d.jatuhTempo.map((r) => html`<tr><td data-label="Anggota"><b>${r.nama}</b></td><td data-label="Kelas">${r.kelas}</td>
            <td data-label="Buku" class="num">${r.jumlah}</td><td data-label="Status">${r.hari > 0 ? pill('terlambat', `${r.hari} hari`) : pill('perbaikan', 'Hari ini')}</td></tr>`)}</tbody>
        </table></div></section>` : ''}
        ${d.transaksiTerbaru && d.transaksiTerbaru.length ? html`<section class="card card-flush"><div class="table-wrap"><table class="table">
          <thead><tr><th>Transaksi terbaru</th><th>Anggota</th><th>Tanggal</th><th>Status</th></tr></thead>
          <tbody>${d.transaksiTerbaru.map((t) => html`<tr><td class="mono">${t.nomor}</td><td>${t.nama}</td><td>${tanggal(t.tanggal)}</td><td>${pill(t.status)}</td></tr>`)}</tbody>
        </table></div></section>` : ''}
      </div>
      <div class="stack">
        <section class="card"><h2>Kondisi koleksi</h2>
          ${bar('Baik', k.baik || 0, 'c-ok')}${bar('Rusak ringan', k.rusak_ringan || 0, 'c-warn')}${bar('Rusak berat', k.rusak_berat || 0, 'c-danger')}${bar('Hilang', k.hilang || 0, 'c-muted')}
        </section>
        <section class="card"><h2>Status sistem</h2>
          <dl class="kv">
            <dt>Aplikasi</dt><dd>${CONFIG.APP_NAME} v${CONFIG.VERSION}</dd>
            <dt>Backend sekolah</dt><dd>v${info.version} (API v${info.apiVersion})</dd>
            <dt>Masuk sebagai</dt><dd>${session.user.username} (${session.user.role})</dd>
          </dl>
        </section>
      </div>
    </div>
  </div>`);
  // Lebar bar diatur lewat JS (CSP melarang atribut style inline di HTML).
  main.querySelectorAll('[style-width]').forEach((i) => { i.style.width = i.getAttribute('style-width') + '%'; });
}
