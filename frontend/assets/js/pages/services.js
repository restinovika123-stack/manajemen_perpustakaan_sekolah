// Layanan — storyboard S-21, S-22, S-52: kunjungan, rekap, buku tamu, baca di tempat.
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { html, mount, $, $all, toast, dialog, formatDateTime } from '../ui.js';
import { pageHead, createListView, formDialog, save, tanggal, barChart, applyBars, downloadCsv } from '../components.js';
import { tombolKamera } from '../kamera.js';

const TUJUAN = [['membaca', 'Membaca'], ['meminjam', 'Meminjam'], ['belajar', 'Belajar'], ['kegiatan', 'Kegiatan'], ['lainnya', 'Lainnya']];
const jam = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
const getPref = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* abaikan */ } };

// =============================================================== Catat kunjungan (S-21)
export async function renderVisits(main) {
  document.title = `Kunjungan — ${CONFIG.APP_NAME}`;
  let tujuan = getPref('ps.tujuan', 'membaca');
  const opts = await api('master.options');
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Kunjungan & Layanan', title: 'Catat kunjungan',
      actions: html`<button class="btn" id="kiosk">Mode layar penuh</button><button class="btn" id="kelas">+ Kunjungan kelas</button><a class="btn" href="#/modul/kunjungan-rekap">Rekap</a>` })}
    <div class="side-r">
      <div class="stack">
        <label class="scan"><b>ANGGOTA</b><input id="q" placeholder="Pindai kartu atau ketik nomor induk / nama, lalu Enter" autocomplete="off" aria-label="Anggota">${tombolKamera('kunjungan')}</label>
        <div class="fbar" role="radiogroup" aria-label="Tujuan kunjungan"><span class="small"><b>Tujuan:</b></span>
          ${TUJUAN.map(([v, l]) => html`<button type="button" class="btn btn-small ${v === tujuan ? 'btn-primary' : ''}" data-t="${v}" role="radio" aria-checked="${v === tujuan}">${l}</button>`)}</div>
        <div id="msg"></div>
        <section class="card card-flush" id="sugg" hidden></section>
        <section class="card card-flush"><div class="list-head pad"><h2 id="todayTitle">Hari ini</h2></div><div id="today"></div></section>
      </div>
      <section class="card" id="sum"><h2>Hari ini</h2></section>
    </div></div>`);

  const q = $('#q', main);
  const msg = (k, t) => mount($('#msg', main), t ? html`<div class="alert alert-${k}">${t}</div>` : '');
  $all('[data-t]', main).forEach((b) => b.addEventListener('click', () => {
    tujuan = b.dataset.t; setPref('ps.tujuan', tujuan);
    $all('[data-t]', main).forEach((x) => { x.classList.toggle('btn-primary', x === b); x.setAttribute('aria-checked', String(x === b)); });
    q.focus();
  }));

  async function loadToday() {
    const t = await api('visits.today');
    $('#todayTitle', main).textContent = `Hari ini · ${t.total} kunjungan`;
    mount($('#today', main), t.items.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Jam</th><th>Nama</th><th>Kelas</th><th>Tujuan</th><th><span class="sr-only">Aksi</span></th></tr></thead>
      <tbody>${t.items.map((k) => html`<tr><td data-label="Jam">${jam(k.waktuKunjungan)}</td><td data-label="Nama"><b>${k.namaSnapshot}</b></td>
        <td data-label="Kelas">${k.kelasSnapshot || k.jenisAnggotaSnapshot}</td><td data-label="Tujuan">${TUJUAN.find((x) => x[0] === k.tujuan)?.[1] || k.tujuan}</td>
        <td class="row-actions"><button class="btn btn-small btn-ghost" data-del="${k.kunjunganId}" title="Hapus salah catat">✕</button></td></tr>`)}</tbody></table></div>`
      : html`<p class="muted small pad">Belum ada kunjungan hari ini.</p>`);
    const max = Math.max(1, ...Object.values(t.perTujuan));
    mount($('#sum', main), html`<h2>Hari ini</h2><div class="big-num">${t.total}</div><p class="muted small">kunjungan anggota · ${t.tamu} tamu · ${t.bacaDiTempat} buku dibaca di tempat</p>
      ${TUJUAN.map(([v, l]) => html`<div class="hbar"><span>${l}</span><div><i class="c-blue" data-w="${Math.round(((t.perTujuan[v] || 0) / max) * 100)}"></i></div><b>${t.perTujuan[v] || 0}</b></div>`)}
      <div class="page-actions mt"><a class="btn btn-small" href="#/modul/buku-tamu">Buku tamu</a><a class="btn btn-small" href="#/modul/baca-di-tempat">Baca di tempat</a></div>`);
    applyBars(main);
    $all('[data-del]', main).forEach((b) => b.addEventListener('click', async () => {
      if (!(await dialog({ title: 'Hapus kunjungan ini?', body: 'Gunakan hanya untuk salah catat hari ini.', confirmText: 'Hapus', danger: true }))) return;
      try { await save('visits.delete', { kunjunganId: b.dataset.del }); loadToday(); } catch (err) { toast(err.message, 'error'); }
    }));
  }

  async function record(payload) {
    try {
      const r = await save('visits.create', { ...payload, tujuan });
      msg('success', `${r.item.namaSnapshot}${r.item.kelasSnapshot ? ` (${r.item.kelasSnapshot})` : ''} tercatat · ${jam(r.item.waktuKunjungan)}`);
      $('#sugg', main).hidden = true;
      q.value = '';
      loadToday();
    } catch (err) {
      msg(err.details?.duplicate ? 'warn' : 'error', err.message);
      q.select();
    }
    q.focus();
  }

  let timer;
  q.addEventListener('input', () => {
    clearTimeout(timer);
    const v = q.value.trim();
    if (v.length < 2 || /^\d+$/.test(v)) { $('#sugg', main).hidden = true; return; }
    timer = setTimeout(async () => {
      const r = await api('members.list', { q: v, pageSize: 6 });
      const box = $('#sugg', main);
      box.hidden = !r.items.length;
      mount(box, html`<ul class="suggest">${r.items.map((m) => html`<li><button type="button" data-id="${m.anggotaId}"><span><b>${m.nama}</b> <span class="muted small">${m.nomorInduk}</span></span><span class="muted small">${m.kelasSnapshot || m.jenisAnggota}</span></button></li>`)}</ul>`);
      $all('[data-id]', box).forEach((b) => b.addEventListener('click', () => record({ anggotaId: b.dataset.id })));
    }, 250);
  });
  q.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    clearTimeout(timer);
    const v = q.value.trim();
    if (!v) return;
    const first = $('#sugg [data-id]', main);
    if (!e.kamera && !/^\d+$/.test(v) && first && !$('#sugg', main).hidden) first.click();
    else record({ code: v });
  });

  $('#kelas', main).addEventListener('click', async () => {
    const res = await formDialog({
      title: 'Kunjungan rombongan kelas', intro: 'Mencatat kunjungan untuk setiap siswa aktif di kelas tersebut (mis. jam literasi).',
      fields: [
        { name: 'kelasId', label: 'Kelas', type: 'select', req: true, options: opts.kelas },
        { name: 'tujuan', label: 'Tujuan', type: 'select', placeholderOption: false, options: TUJUAN.map(([value, label]) => ({ value, label })), default: 'kegiatan' },
        { name: 'catatan', label: 'Catatan', full: true, placeholder: 'mis. Gerakan literasi 15 menit' },
      ],
      onSubmit: (v, o) => save('visits.createClass', v, o.requestId),
    });
    if (res) { toast(`${res.jumlah} siswa ${res.kelas} tercatat.`, 'success'); loadToday(); }
  });
  $('#kiosk', main).addEventListener('click', () => {
    const on = document.body.classList.toggle('kiosk');
    $('#kiosk', main).textContent = on ? 'Keluar layar penuh' : 'Mode layar penuh';
    q.focus();
  });

  loadToday();
  q.focus();
}

// =============================================================== Rekap kunjungan (S-22)
export async function renderVisitRecap(main) {
  document.title = `Rekap Kunjungan — ${CONFIG.APP_NAME}`;
  const now = new Date();
  const state = { periode: 'bulanan', bulan: now.toISOString().slice(0, 7), tahun: String(now.getFullYear()) };
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Kunjungan & Layanan', title: 'Rekap kunjungan', actions: html`<a class="btn" href="#/modul/kunjungan">Catat kunjungan</a><button class="btn btn-primary" id="csv">Unduh Excel (CSV)</button>` })}
    <div class="fbar">
      <select id="per" aria-label="Periode"><option value="bulanan">Per hari dalam sebulan</option><option value="tahunan">Per bulan dalam setahun</option></select>
      <input type="month" id="bulan" value="${state.bulan}" aria-label="Bulan">
      <input type="number" id="tahun" value="${state.tahun}" min="2020" max="2100" aria-label="Tahun" hidden>
    </div>
    <div id="out"><div class="boot">Memuat…</div></div></div>`);
  let data = null;
  const load = async () => {
    data = await api('visits.recap', state);
    const bulanNama = (ym) => new Date(ym + '-01T00:00:00').toLocaleDateString('id-ID', { month: 'short' });
    const series = data.series.map((s) => ({ ...s, short: data.unit === 'bulan' ? bulanNama(s.label) : String(+s.label.slice(8)) }));
    const table = (rows, head) => html`<div class="table-wrap"><table class="table"><thead><tr><th>${head}</th><th class="num">Kunjungan</th><th class="num">%</th></tr></thead>
      <tbody>${rows.length ? rows.map((r) => html`<tr><td data-label="${head}">${r.label}</td><td class="num" data-label="Kunjungan">${r.jumlah}</td>
        <td class="num" data-label="%">${data.total ? Math.round((r.jumlah / data.total) * 100) : 0}%</td></tr>`) : html`<tr><td colspan="3" class="muted">Belum ada data.</td></tr>`}</tbody></table></div>`;
    mount($('#out', main), html`
      <section class="stats" aria-label="Ringkasan">
        <div class="stat"><div class="stat-value">${data.total}</div><div class="stat-label">Kunjungan anggota</div></div>
        <div class="stat"><div class="stat-value">${data.pengunjungUnik}</div><div class="stat-label">Pengunjung berbeda</div></div>
        <div class="stat"><div class="stat-value">${data.tamu}</div><div class="stat-label">Tamu</div></div>
        <div class="stat"><div class="stat-value">${data.rataPerHari}</div><div class="stat-label">Rata-rata / hari layanan</div></div>
      </section>
      <section class="card"><h2>Kunjungan ${data.unit === 'bulan' ? 'per bulan' : 'per hari'} · ${tanggal(data.dari)} – ${tanggal(data.sampai)}</h2>${barChart(series)}</section>
      <div class="grid-3 align-start">
        <section class="card card-flush"><div class="list-head pad"><h2>Per kelas</h2></div>${table(data.perKelas, 'Kelas')}</section>
        <section class="card card-flush"><div class="list-head pad"><h2>Per tujuan</h2></div>${table(data.perTujuan, 'Tujuan')}</section>
        <section class="card card-flush"><div class="list-head pad"><h2>Per jenis anggota</h2></div>${table(data.perJenis, 'Jenis')}</section>
      </div>
      <p class="muted small">Hari layanan: ${data.hariLayanan} hari (tidak termasuk hari tutup & libur). Baca di tempat: ${data.bacaDiTempat} buku.</p>`);
    applyBars(main);
  };
  $('#per', main).addEventListener('change', (e) => {
    state.periode = e.target.value;
    $('#bulan', main).hidden = state.periode !== 'bulanan';
    $('#tahun', main).hidden = state.periode !== 'tahunan';
    load();
  });
  $('#bulan', main).addEventListener('change', (e) => { state.bulan = e.target.value; load(); });
  $('#tahun', main).addEventListener('change', (e) => { state.tahun = e.target.value; load(); });
  $('#csv', main).addEventListener('click', () => {
    if (!data) return;
    downloadCsv(`rekap-kunjungan-${data.dari}-sd-${data.sampai}.csv`, [
      ['Rekap kunjungan', `${data.dari} s.d. ${data.sampai}`], [],
      ['Periode', 'Kunjungan'], ...data.series.map((s) => [s.label, s.jumlah]), [],
      ['Kelas', 'Kunjungan'], ...data.perKelas.map((r) => [r.label, r.jumlah]), [],
      ['Tujuan', 'Kunjungan'], ...data.perTujuan.map((r) => [r.label, r.jumlah]), [],
      ['Total kunjungan anggota', data.total], ['Pengunjung berbeda', data.pengunjungUnik], ['Tamu', data.tamu],
      ['Baca di tempat', data.bacaDiTempat], ['Hari layanan', data.hariLayanan], ['Rata-rata per hari layanan', data.rataPerHari],
    ]);
  });
  load();
}

// =============================================================== Buku tamu & baca di tempat (S-52)
export function renderGuests(main, { path }) {
  const bacaTab = path === '/modul/baca-di-tempat';
  document.title = `${bacaTab ? 'Baca di Tempat' : 'Buku Tamu'} — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Kunjungan & Layanan', title: bacaTab ? 'Baca di Tempat' : 'Buku Tamu',
      subtitle: bacaTab ? 'Pindai buku dari meja baca sebelum dikembalikan ke rak. Data masuk statistik pemanfaatan koleksi.' : 'Pengunjung bukan anggota: orang tua, tamu dinas, siswa sekolah lain.',
      actions: bacaTab ? '' : html`<button class="btn btn-primary" id="add">+ Tamu</button>` })}
    <nav class="tabs"><a href="#/modul/buku-tamu" class="${bacaTab ? '' : 'is-active'}">Buku tamu</a><a href="#/modul/baca-di-tempat" class="${bacaTab ? 'is-active' : ''}">Baca di tempat</a></nav>
    ${bacaTab ? html`<label class="scan"><b>BUKU</b><input id="code" placeholder="Pindai barcode / ketik nomor induk, lalu Enter" autocomplete="off" aria-label="Kode eksemplar">${tombolKamera('baca')}</label><div id="msg"></div>` : ''}
    <div id="list"></div></div>`);
  if (bacaTab) {
    const list = createListView($('#list', main), {
      action: 'inLibraryUse.list', searchPlaceholder: 'Cari judul…', pageSize: 25,
      columns: [
        { label: 'Waktu', render: (r) => formatDateTime(r.waktu) },
        { label: 'Judul', render: (r) => r.judulSnapshot },
      ],
      emptyText: 'Belum ada catatan baca di tempat',
    });
    const code = $('#code', main);
    code.focus();
    code.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const v = code.value.trim();
      if (!v) return;
      try {
        const r = await save('inLibraryUse.create', { code: v });
        mount($('#msg', main), html`<div class="alert alert-success">${r.item.judulSnapshot} (${r.nomorInduk}) tercatat dibaca di tempat.</div>`);
        code.value = '';
        list.reload();
      } catch (err) { mount($('#msg', main), html`<div class="alert alert-error">${err.message}</div>`); code.select(); }
    });
    return;
  }
  const list = createListView($('#list', main), {
    action: 'guests.list', searchPlaceholder: 'Cari nama, instansi, keperluan…', pageSize: 25,
    columns: [
      { label: 'Waktu', render: (r) => formatDateTime(r.waktu) },
      { label: 'Nama', render: (r) => html`<b>${r.nama}</b>` },
      { label: 'Instansi / hubungan', render: (r) => r.instansi || '—' },
      { label: 'Keperluan', render: (r) => r.keperluan },
    ],
    emptyText: 'Belum ada tamu tercatat',
  });
  $('#add', main).addEventListener('click', async () => {
    const res = await formDialog({
      title: 'Catat tamu',
      fields: [
        { name: 'nama', label: 'Nama', req: true },
        { name: 'instansi', label: 'Instansi / hubungan', placeholder: 'mis. orang tua siswa 7B, dinas, sekolah lain' },
        { name: 'keperluan', label: 'Keperluan', req: true, full: true },
        { name: 'catatan', label: 'Catatan', full: true },
      ],
      onSubmit: (v, o) => save('guests.create', v, o.requestId),
    });
    if (res) { toast('Tamu tercatat.', 'success'); list.reload(); }
  });
}
