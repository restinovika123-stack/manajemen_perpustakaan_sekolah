// Pelengkap P1 — buku paket per kelas, pinjam ke kelas, bebas pustaka, cetak label & kartu, import anggota.
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { html, mount, $, $all, toast, dialog, withBusy } from '../ui.js';
import { pageHead, createListView, formDialog, save, tanggal } from '../components.js';
import { printReceipt } from '../print.js';
import { barcodeSvg } from '../barcode.js';
import { tombolKamera } from '../kamera.js';

const raw = (s) => html([s]);
const tone = (t, text) => html`<span class="pill pill-${t}">${text}</span>`;
const KONDISI = [['baik', 'Baik'], ['rusak_ringan', 'Rusak ringan'], ['rusak_berat', 'Rusak berat']];
const statusPill = (st) => tone(st === 'aktif' ? 'info' : 'ok', st === 'aktif' ? 'Aktif' : 'Selesai');

/** Pencarian judul buku (dipakai buku paket). onPick(book) */
function bookPicker(box, onPick) {
  mount(box, html`<input type="search" placeholder="Cari judul buku paket…" aria-label="Cari buku" autocomplete="off"><ul class="suggest" hidden></ul>`);
  const input = $('input', box);
  const list = $('ul', box);
  let t;
  input.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      const q = input.value.trim();
      if (q.length < 2) { list.hidden = true; return; }
      const r = await api('books.list', { q, pageSize: 8 });
      list.hidden = !r.items.length;
      mount(list, html`${r.items.map((b) => html`<li><button type="button" data-id="${b.bukuId}"><span><b>${b.judul}</b> <span class="muted small">${b.pengarang || ''}</span></span><span class="muted small">${b.eksTersedia} tersedia</span></button></li>`)}`);
      $all('[data-id]', list).forEach((btn) => btn.addEventListener('click', () => {
        onPick(r.items.find((b) => b.bukuId === btn.dataset.id));
        input.value = ''; list.hidden = true; input.focus();
      }));
    }, 250);
  });
}

// =============================================================== Buku paket per kelas
export async function renderTextbooks(main, { path }) {
  const id = decodeURIComponent(path.split('/')[3] || '');
  if (id) return renderTextbookDetail(main, id);
  document.title = `Buku Paket — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Transaksi', title: 'Buku Paket per Kelas', subtitle: 'Bagikan buku teks ke seluruh siswa satu kelas sekaligus. Tiap siswa tercatat meminjam, tanpa mengurangi kuota pinjaman reguler.',
      actions: html`<button class="btn btn-primary" id="add">+ Distribusi baru</button>` })}
    <div id="list"></div></div>`);
  createListView($('#list', main), {
    action: 'textbooks.list', searchPlaceholder: 'Cari nomor atau kelas…',
    columns: [
      { label: 'Nomor', render: (r) => html`<a href="#/modul/buku-paket/${r.distribusiId}"><b>${r.nomor}</b></a>` },
      { label: 'Kelas', render: (r) => r.kelasSnapshot },
      { label: 'Judul', render: (r) => (r.judulBuku || []).map((j) => j.judul).join(', ') },
      { label: 'Dibagikan', render: (r) => tanggal(r.tanggalDistribusi) },
      { label: 'Jatuh tempo', render: (r) => tanggal(r.jatuhTempo) },
      { label: 'Dipinjam / kembali', cls: 'num', render: (r) => `${r.dipinjam} / ${r.kembali}` },
      { label: 'Status', render: (r) => statusPill(r.statusEfektif) },
    ],
    emptyText: 'Belum ada distribusi buku paket',
  });
  $('#add', main).addEventListener('click', () => newDistribution());
}

async function newDistribution() {
  const opts = await api('master.options');
  const picked = [];
  const d = document.createElement('dialog');
  d.className = 'dialog dialog-wide';
  d.innerHTML = String(html`<form novalidate>
    <h2 class="dialog-title">Distribusi buku paket</h2>
    <div class="form-alert alert alert-error" hidden></div>
    <div class="form-grid">
      <label class="field"><span>Kelas <em class="req">*</em></span><select name="kelasId" required><option value="">— pilih —</option>${opts.kelas.map((k) => html`<option value="${k.value}">${k.label}</option>`)}</select></label>
      <label class="field"><span>Jatuh tempo</span><input type="date" name="jatuhTempo"><small class="hint">Kosongkan = akhir semester</small></label>
      <div class="field full"><span>Judul buku paket <em class="req">*</em></span><div id="picker"></div><div id="picked" class="mt"></div></div>
    </div>
    <div id="prev" class="mt"></div>
    <div class="dialog-actions"><button type="button" class="btn btn-ghost" data-cancel>Batal</button><button type="submit" class="btn btn-primary">Bagikan</button></div></form>`);
  document.body.appendChild(d);
  const form = $('form', d);
  const err = $('.form-alert', d);
  const showErr = (m) => { err.textContent = m; err.hidden = !m; };
  const preview = async () => {
    const kelasId = form.elements.kelasId.value;
    if (!kelasId || !picked.length) { mount($('#prev', d), ''); return; }
    const p = await api('textbooks.prepare', { kelasId, bukuIds: picked.map((b) => b.bukuId) });
    if (!form.elements.jatuhTempo.value) form.elements.jatuhTempo.placeholder = p.jatuhTempoSaran;
    mount($('#prev', d), html`<div class="alert alert-info">${p.siswa.length} siswa aktif di ${p.kelas.namaRombel}.
      ${p.buku.map((b) => html`<br>${b.judul}: ${b.tersedia} eksemplar tersedia${b.tersedia < p.siswa.length ? html` — <b>kurang ${p.siswa.length - b.tersedia}</b>` : ''}`)}</div>`);
  };
  const renderPicked = () => {
    mount($('#picked', d), html`${picked.map((b, i) => html`<span class="chip">${b.judul} <button type="button" data-rm="${i}" aria-label="Hapus">✕</button></span>`)}`);
    $all('[data-rm]', d).forEach((x) => x.addEventListener('click', () => { picked.splice(+x.dataset.rm, 1); renderPicked(); preview(); }));
  };
  bookPicker($('#picker', d), (b) => { if (!picked.some((x) => x.bukuId === b.bukuId)) picked.push(b); renderPicked(); preview(); });
  form.elements.kelasId.addEventListener('change', preview);
  $('[data-cancel]', d).addEventListener('click', () => d.close());
  d.addEventListener('close', () => d.remove());
  const requestId = crypto.randomUUID();
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    withBusy($('[type=submit]', d), async () => {
      showErr('');
      try {
        const r = await save('textbooks.distribute', { kelasId: form.elements.kelasId.value, bukuIds: picked.map((b) => b.bukuId), jatuhTempo: form.elements.jatuhTempo.value }, requestId);
        d.close();
        toast(`${r.jumlahEksemplar} eksemplar dibagikan (${r.distribusi.nomor}).${r.kekurangan.length ? ` ${r.kekurangan.length} siswa belum kebagian.` : ''}`, r.kekurangan.length ? 'warn' : 'success', 7000);
        location.hash = `#/modul/buku-paket/${r.distribusi.distribusiId}`;
      } catch (ex) { showErr(ex.message); }
    });
  });
  d.showModal();
}

async function renderTextbookDetail(main, id) {
  const load = async () => {
    const g = await api('textbooks.get', { distribusiId: id });
    document.title = `${g.distribusi.nomor} — ${CONFIG.APP_NAME}`;
    mount(main, html`<div class="page">
      ${pageHead({ crumb: html`<a href="#/modul/buku-paket">Buku Paket</a>`, title: `${g.distribusi.nomor} · Kelas ${g.distribusi.kelasSnapshot}`,
        subtitle: `Dibagikan ${tanggal(g.distribusi.tanggalDistribusi)} · jatuh tempo ${tanggal(g.distribusi.jatuhTempo)} · ${g.ringkasan.dipinjam} dipinjam, ${g.ringkasan.kembali} kembali`,
        actions: html`<button class="btn" id="print">Cetak daftar</button>` })}
      <label class="scan"><b>TARIK</b><input id="code" placeholder="Pindai buku paket yang dikembalikan, lalu Enter" autocomplete="off" aria-label="Kode eksemplar">${tombolKamera('paket')}</label>
      <div id="msg"></div>
      <section class="card card-flush"><div class="table-wrap"><table class="table"><thead><tr><th>No</th><th>Nama siswa</th>${g.judul.map((j) => html`<th>${j.judul}</th>`)}</tr></thead>
        <tbody>${g.siswa.map((s, i) => html`<tr><td>${i + 1}</td><td><b>${s.nama}</b></td>${g.judul.map((j) => {
          const b = s.buku[j.bukuId];
          return html`<td>${b ? html`${b.nomorInduk} ${b.status === 'dipinjam' ? tone('info', 'dipinjam') : tone('ok', 'kembali')}` : html`<span class="muted">—</span>`}</td>`;
        })}</tr>`)}</tbody></table></div></section></div>`);
    const code = $('#code', main);
    code.focus();
    code.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || !code.value.trim()) return;
      e.preventDefault();
      try {
        const r = await save('textbooks.collect', { distribusiId: id, code: code.value.trim() });
        toast(`${r.nomorInduk} dari ${r.nama} kembali.${r.denda ? ` Denda Rp${r.denda.toLocaleString('id-ID')}.` : ''}`, 'success');
        load();
      } catch (ex) { mount($('#msg', main), html`<div class="alert alert-error">${ex.message}</div>`); code.select(); }
    });
    $('#print', main).addEventListener('click', () => printReceipt(html`<div class="doc"><h2>Daftar Buku Paket ${g.distribusi.nomor} — Kelas ${g.distribusi.kelasSnapshot}</h2>
      <table class="doc-table"><thead><tr><th>No</th><th>Nama</th>${g.judul.map((j) => html`<th>${j.judul}</th>`)}<th>Paraf</th></tr></thead>
      <tbody>${g.siswa.map((s, i) => html`<tr><td>${i + 1}</td><td>${s.nama}</td>${g.judul.map((j) => html`<td>${s.buku[j.bukuId]?.nomorInduk || '—'}</td>`)}<td></td></tr>`)}</tbody></table></div>`));
  };
  load();
}

// =============================================================== Pinjam ke kelas / pojok baca
export async function renderClassLoans(main) {
  document.title = `Pinjam ke Kelas — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Transaksi', title: 'Pinjam ke Kelas', subtitle: 'Sejumlah buku dipinjamkan ke kelas (pojok baca) dengan wali kelas/guru sebagai penanggung jawab.',
      actions: html`<button class="btn btn-primary" id="add">+ Pinjam ke kelas</button>` })}
    <div id="list"></div></div>`);
  const list = createListView($('#list', main), {
    action: 'classLoans.list', searchPlaceholder: 'Cari nomor, kelas, penanggung jawab…',
    filters: [{ name: 'status', label: 'Status', value: 'aktif', options: [{ value: 'aktif', label: 'Aktif' }, { value: 'selesai', label: 'Selesai' }, { value: '', label: 'Semua' }] }],
    columns: [
      { label: 'Nomor', render: (r) => html`<button class="linklike" data-open="${r.pinjamKelasId}"><b>${r.nomor}</b></button>` },
      { label: 'Kelas', render: (r) => r.kelasSnapshot },
      { label: 'Penanggung jawab', render: (r) => r.penanggungJawab },
      { label: 'Buku', cls: 'num', render: (r) => r.jumlahEksemplar },
      { label: 'Jatuh tempo', render: (r) => html`${tanggal(r.jatuhTempo)} ${r.terlambat ? tone('danger', 'lewat') : ''}` },
      { label: 'Status', render: (r) => statusPill(r.status) },
    ],
    emptyText: 'Belum ada peminjaman ke kelas',
    bindActions: (root) => $all('[data-open]', root).forEach((b) => b.addEventListener('click', () => openClassLoan(b.dataset.open, () => list.reload()))),
  });
  $('#add', main).addEventListener('click', async () => {
    const opts = await api('master.options');
    const res = await formDialog({
      title: 'Pinjam ke kelas', wide: true,
      fields: [
        { name: 'kelasId', label: 'Kelas', type: 'select', req: true, options: opts.kelas },
        { name: 'penanggungJawab', label: 'Penanggung jawab', req: true, placeholder: 'mis. wali kelas' },
        { name: 'tujuan', label: 'Tujuan', placeholder: 'Pojok baca' },
        { name: 'jatuhTempo', label: 'Jatuh tempo', type: 'date', hint: 'Kosongkan = akhir semester' },
        { name: 'eksemplar', label: 'Nomor induk / barcode', type: 'textarea', full: true, rows: 6, req: true, hint: 'Satu nomor per baris (pindai berurutan).' },
      ],
      onSubmit: (v, o) => save('classLoans.create', { ...v, eksemplar: v.eksemplar.split(/[\s,;]+/).filter(Boolean) }, o.requestId),
    });
    if (res) { toast(`${res.item.nomor}: ${res.item.jumlahEksemplar} buku ke kelas ${res.item.kelasSnapshot}.`, 'success'); list.reload(); }
  });
}

async function openClassLoan(id, done) {
  const g = await api('classLoans.get', { pinjamKelasId: id });
  const open = g.detail.filter((d) => d.status === 'di_kelas');
  const d = document.createElement('dialog');
  d.className = 'dialog dialog-wide';
  d.innerHTML = String(html`<form novalidate><h2 class="dialog-title">${g.item.nomor} · Kelas ${g.item.kelasSnapshot}</h2>
    <p class="muted small">Penanggung jawab ${g.item.penanggungJawab} · dipinjam ${tanggal(g.item.tanggalPinjam)} · jatuh tempo ${tanggal(g.item.jatuhTempo)}</p>
    <div class="form-alert alert alert-error" hidden></div>
    <div class="table-wrap"><table class="table"><thead><tr><th></th><th>Nomor induk</th><th>Judul</th><th>Status / kondisi kembali</th></tr></thead>
    <tbody>${g.detail.map((x) => html`<tr><td>${x.status === 'di_kelas' ? html`<input type="checkbox" name="pick" value="${x.detailId}" aria-label="Pilih">` : ''}</td><td>${x.nomorIndukSnapshot}</td><td>${x.judulSnapshot}</td>
      <td>${x.status === 'di_kelas' ? html`<select data-k="${x.detailId}" aria-label="Kondisi">${KONDISI.map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select>` : html`${tone('ok', 'kembali')} ${tanggal(x.tanggalKembali)}`}</td></tr>`)}</tbody></table></div>
    <div class="dialog-actions"><button type="button" class="btn btn-ghost" data-cancel>Tutup</button>
      ${open.length ? html`<button type="button" class="btn" data-all>Pilih semua</button><button type="submit" class="btn btn-primary">Kembalikan terpilih</button>` : ''}</div></form>`);
  document.body.appendChild(d);
  $('[data-cancel]', d).addEventListener('click', () => d.close());
  d.addEventListener('close', () => d.remove());
  $('[data-all]', d)?.addEventListener('click', () => $all('[name=pick]', d).forEach((c) => { c.checked = true; }));
  const requestId = crypto.randomUUID();
  $('form', d).addEventListener('submit', (e) => {
    e.preventDefault();
    const items = $all('[name=pick]:checked', d).map((c) => ({ detailId: c.value, kondisiKembali: $(`[data-k="${c.value}"]`, d).value }));
    if (!items.length) return;
    withBusy($('[type=submit]', d), async () => {
      try {
        const r = await save('classLoans.return', { pinjamKelasId: id, items }, requestId);
        d.close(); toast(r.sisa ? `${items.length} buku kembali, ${r.sisa} masih di kelas.` : 'Semua buku sudah kembali.', 'success'); done();
      } catch (ex) { const a = $('.form-alert', d); a.textContent = ex.message; a.hidden = false; }
    });
  });
  d.showModal();
}

// =============================================================== Bebas pustaka
function letterHtml(items, kop) {
  const school = store.getSchool() || {};
  const k = { ...school, ...kop };
  return html`${items.map((s) => html`<div class="doc letter">
    <div class="kop"><b>${(k.namaSekolah || '').toUpperCase()}</b><br>${k.namaPerpustakaan || 'Perpustakaan'}<br><small>${k.alamat || ''}${k.kabupatenKota ? `, ${k.kabupatenKota}` : ''}</small></div>
    <h2 class="center">SURAT KETERANGAN BEBAS PUSTAKA</h2><p class="center">Nomor: ${s.nomorSurat}</p>
    <p>Kepala Perpustakaan ${k.namaSekolah || ''} menerangkan bahwa:</p>
    <table class="kv"><tr><td>Nama</td><td>: ${s.namaSnapshot}</td></tr><tr><td>Kelas</td><td>: ${s.kelasSnapshot || '-'}</td></tr><tr><td>Keperluan</td><td>: ${s.keperluan}</td></tr></table>
    <p>telah menyelesaikan seluruh kewajiban di perpustakaan sekolah, tidak memiliki pinjaman buku (termasuk buku paket) maupun denda yang belum diselesaikan.</p>
    <p>Demikian surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
    <div class="sign">${k.kabupatenKota || ''}, ${tanggal(s.tanggal)}<br>Kepala Perpustakaan,<br><br><br><br><b>${k.kepalaPerpustakaan || '................................'}</b><br>${k.nipKepalaPerpustakaan ? `NIP ${k.nipKepalaPerpustakaan}` : ''}</div>
  </div>`)}`;
}

export async function renderClearance(main) {
  document.title = `Bebas Pustaka — ${CONFIG.APP_NAME}`;
  const opts = await api('master.options');
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Kunjungan & Layanan', title: 'Surat Bebas Pustaka', subtitle: 'Periksa pinjaman (termasuk buku paket) dan denda, lalu terbitkan surat bernomor. Bisa per siswa atau massal per kelas/tingkat.' })}
    <div class="side-r">
      <div class="stack">
        <label class="scan"><b>ANGGOTA</b><input id="q" placeholder="Pindai kartu atau ketik NIS/NISN, lalu Enter" autocomplete="off" aria-label="Anggota">${tombolKamera('bebas', { sekali: true })}</label>
        <div id="one"></div>
        <section class="card"><h2>Pemeriksaan massal</h2>
          <div class="fbar"><select id="kelas" aria-label="Kelas"><option value="">— kelas —</option>${opts.kelas.map((k) => html`<option value="${k.value}">${k.label}</option>`)}</select>
            <span class="muted small">atau tingkat</span><input id="tingkat" class="w-s" placeholder="mis. 9" aria-label="Tingkat">
            <button class="btn" id="cek">Periksa</button></div>
          <div id="bulk"></div></section>
      </div>
      <section class="card card-flush"><div class="list-head pad"><h2>Surat terbit</h2></div><div id="issued"></div></section>
    </div></div>`);
  const issued = createListView($('#issued', main), {
    action: 'clearance.list', searchPlaceholder: 'Cari nama / nomor…', pageSize: 10,
    columns: [{ label: 'Nomor', render: (r) => r.nomorSurat }, { label: 'Nama', render: (r) => html`<b>${r.namaSnapshot}</b><br><span class="muted small">${r.kelasSnapshot}</span>` }],
    emptyText: 'Belum ada surat',
  });
  const issue = async (anggotaIds) => {
    const r = await save('clearance.issue', { anggotaIds, keperluan: 'Kelulusan' });
    if (r.items.length) printReceipt(letterHtml(r.items, r.kop));
    if (r.ditolak.length) toast(`${r.ditolak.length} siswa belum bebas pustaka dan dilewati.`, 'warn', 7000);
    issued.reload();
    return r;
  };
  const q = $('#q', main);
  q.focus();
  q.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter' || !q.value.trim()) return;
    e.preventDefault();
    try {
      const c = await api('clearance.check', { code: q.value.trim() });
      mount($('#one', main), html`<section class="card"><h2>${c.nama} <span class="muted small">${c.nomorInduk} · ${c.kelas}</span></h2>
        ${c.bebas ? html`<div class="alert alert-success">Tidak ada pinjaman atau denda. Siap diterbitkan.</div><button class="btn btn-primary" id="terbit">Terbitkan & cetak surat</button>`
          : html`<div class="alert alert-error">Belum bebas pustaka: ${c.masalah.join(', ')}.</div>
            ${c.pinjaman.length ? html`<ul class="checklist">${c.pinjaman.map((p) => html`<li>${p.nomorInduk} — ${p.judul}${p.paket ? ' (buku paket)' : ''} · jatuh tempo ${tanggal(p.jatuhTempo)}</li>`)}</ul>` : ''}`}</section>`);
      $('#terbit', main)?.addEventListener('click', (ev) => withBusy(ev.currentTarget, () => issue([c.anggotaId]).catch((x) => toast(x.message, 'error'))));
    } catch (ex) { mount($('#one', main), html`<div class="alert alert-error">${ex.message}</div>`); }
    q.select();
  });
  $('#cek', main).addEventListener('click', (ev) => withBusy(ev.currentTarget, async () => {
    try {
      const r = await api('clearance.checkBulk', { kelasId: $('#kelas', main).value, tingkat: $('#tingkat', main).value.trim() });
      mount($('#bulk', main), html`<p><b>${r.bebas}</b> siswa bebas, <b class="text-danger">${r.belum}</b> belum.</p>
        <div class="table-wrap"><table class="table"><thead><tr><th>Nama</th><th>Kelas</th><th>Hasil</th></tr></thead><tbody>
        ${r.items.map((s) => html`<tr><td>${s.nama}</td><td>${s.kelas}</td><td>${s.bebas ? (s.nomorSurat ? tone('ok', s.nomorSurat) : tone('ok', 'bebas')) : html`${tone('danger', 'belum')} <span class="small">${s.masalah.join(', ')}</span>`}</td></tr>`)}</tbody></table></div>
        ${r.bebas ? html`<button class="btn btn-primary mt" id="massal">Terbitkan & cetak ${r.bebas} surat</button>` : ''}`);
      $('#massal', main)?.addEventListener('click', (e2) => withBusy(e2.currentTarget, async () => {
        const ok = await dialog({ title: `Terbitkan ${r.bebas} surat?`, body: 'Siswa yang sudah punya surat akan dicetak ulang dengan nomor yang sama.', confirmText: 'Terbitkan' });
        if (ok) await issue(r.items.filter((s) => s.bebas).map((s) => s.anggotaId)).catch((x) => toast(x.message, 'error'));
      }));
    } catch (ex) { toast(ex.message, 'error'); }
  }));
}

// =============================================================== Cetak label & kartu
export async function renderLabels(main) {
  document.title = `Cetak Label & Kartu — ${CONFIG.APP_NAME}`;
  const opts = await api('master.options');
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Data Master', title: 'Cetak Label & Kartu', subtitle: 'Label punggung (nomor panggil), label barcode eksemplar, dan kartu anggota. Cetak di kertas A4 / label stiker.' })}
    <div class="grid-3 align-start">
      <section class="card"><h2>Label punggung & barcode</h2>
        <label class="field"><span>Nomor induk dari</span><input id="dari" placeholder="mis. 0001/PUS/2026"></label>
        <label class="field"><span>sampai</span><input id="sampai" placeholder="mis. 0050/PUS/2026"></label>
        <label class="field"><span>atau eksemplar ditambahkan sejak</span><input type="date" id="sejak"></label>
        <div class="page-actions mt"><button class="btn btn-primary" data-l="punggung">Label punggung</button><button class="btn" data-l="barcode">Label barcode</button></div></section>
      <section class="card"><h2>Kartu anggota</h2>
        <label class="field"><span>Kelas</span><select id="kk"><option value="">— pilih —</option>${opts.kelas.map((k) => html`<option value="${k.value}">${k.label}</option>`)}<option value="@guru">Semua guru</option></select></label>
        <button class="btn btn-primary mt" id="kartu">Cetak kartu</button></section>
      <section class="card"><h2>Petunjuk</h2><p class="small muted">Label punggung memuat nomor klasifikasi, 3 huruf pengarang, dan 1 huruf judul. Barcode memakai Code 128 yang terbaca pemindai USB biasa. Kartu anggota berukuran kartu ATM (8,5 × 5,4 cm), 8 per halaman A4.</p></section>
    </div><div id="pv" class="mt"></div></div>`);
  const show = (content) => { mount($('#pv', main), html`<section class="card"><div class="page-actions"><button class="btn btn-primary" id="go">Cetak</button></div><div class="label-preview">${content}</div></section>`); $('#go', main).addEventListener('click', () => printReceipt(content)); };
  $all('[data-l]', main).forEach((b) => b.addEventListener('click', () => withBusy(b, async () => {
    try {
      const r = await api('labels.data', { dari: $('#dari', main).value.trim(), sampai: $('#sampai', main).value.trim(), tanggal: $('#sejak', main).value });
      if (!r.items.length) { toast('Tidak ada eksemplar pada rentang itu.', 'warn'); return; }
      show(b.dataset.l === 'punggung'
        ? html`<div class="labels">${r.items.map((x) => html`<div class="lbl-spine"><small>${r.kop.namaPerpustakaan || 'PERPUSTAKAAN'}</small><b>${x.klasifikasi}</b><b>${x.pengarang3}</b><b>${x.judul1}</b></div>`)}</div>`
        : html`<div class="labels">${r.items.map((x) => html`<div class="lbl-bar"><small>${r.kop.namaSekolah || ''}</small>${raw(barcodeSvg(x.kodeBarcode))}<span>${x.kodeBarcode}</span><small>${x.judul.slice(0, 32)}</small></div>`)}</div>`);
    } catch (ex) { toast(ex.message, 'error'); }
  })));
  $('#kartu', main).addEventListener('click', (ev) => withBusy(ev.currentTarget, async () => {
    const v = $('#kk', main).value;
    if (!v) return;
    try {
      const r = await api('labels.data', v === '@guru' ? { jenis: 'kartu', jenisAnggota: 'guru' } : { jenis: 'kartu', kelasId: v });
      if (!r.items.length) { toast('Tidak ada anggota aktif.', 'warn'); return; }
      show(html`<div class="cards">${r.items.map((a) => html`<div class="mcard"><div class="mcard-h"><b>KARTU ANGGOTA PERPUSTAKAAN</b><br><small>${r.kop.namaSekolah || ''}</small></div>
        <div class="mcard-b"><b>${a.nama}</b><br>${a.jenis === 'siswa' ? `Kelas ${a.kelas}` : a.kelas || a.jenis}<br><small>No. ${a.nomorInduk}</small></div>${raw(barcodeSvg(a.nomorInduk, { height: 30 }))}</div>`)}</div>`);
    } catch (ex) { toast(ex.message, 'error'); }
  }));
}

// =============================================================== Import anggota (Dapodik / Excel)
const TARGETS = [['', '— abaikan —'], ['nisn', 'NISN'], ['nomorInduk', 'NIS / nomor induk'], ['nama', 'Nama'], ['kelas', 'Rombel / kelas'], ['jenisAnggota', 'Jenis anggota'], ['angkatan', 'Angkatan'], ['kontak', 'Kontak']];
const GUESS = [[/^nisn$/i, 'nisn'], [/^(nis|nipd|no\.? ?induk|nomor induk|nip)$/i, 'nomorInduk'], [/^nama( lengkap| peserta didik)?$/i, 'nama'], [/rombel|kelas/i, 'kelas'], [/jenis anggota/i, 'jenisAnggota'], [/angkatan|tahun masuk/i, 'angkatan']];

function parseTable(text) {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = lines[0].includes('\t') ? '\t' : (lines[0].split(';').length > lines[0].split(',').length ? ';' : ',');
  const split = (line) => {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  return lines.map(split);
}

export function renderImport(main) {
  document.title = `Import Anggota — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: html`<a href="#/modul/anggota">Data Anggota</a>`, title: 'Import Anggota', subtitle: 'Dari ekspor Dapodik atau Excel: salin tabel lalu tempel di sini, atau pilih berkas CSV. Hanya kolom identitas perpustakaan yang diambil — NIK, alamat, dan data orang tua tidak diunggah.' })}
    <section class="card"><div class="fbar"><input type="file" id="file" accept=".csv,.txt,text/csv" aria-label="Berkas CSV">
      <select id="jenis" aria-label="Jenis anggota bawaan"><option value="siswa">Siswa</option><option value="guru">Guru</option><option value="tendik">Tendik</option></select>
      <select id="sumber" aria-label="Sumber"><option value="dapodik">Sumber: Dapodik</option><option value="import">Sumber: Excel lain</option></select></div>
      <textarea id="paste" rows="6" class="w-full" placeholder="Tempel tabel dari Excel di sini (baris pertama = judul kolom)…" aria-label="Tempel tabel"></textarea>
      <button class="btn mt" id="read">Baca tabel</button></section>
    <div id="map"></div><div id="res"></div></div>`);
  let table = [];
  let mapping = [];
  const kelasMap = {};
  const readText = (t) => {
    table = parseTable(t);
    if (table.length < 2) { toast('Tabel kosong atau tanpa baris data.', 'warn'); return; }
    mapping = table[0].map((h) => (GUESS.find(([re]) => re.test(h.trim())) || [])[1] || '');
    renderMap();
  };
  $('#file', main).addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) readText(await f.text()); });
  $('#read', main).addEventListener('click', () => readText($('#paste', main).value));
  const rows = () => table.slice(1).map((r) => { const o = {}; mapping.forEach((m, i) => { if (m) o[m] = r[i] || ''; }); return o; });
  function renderMap() {
    mount($('#map', main), html`<section class="card"><h2>Cocokkan kolom</h2><p class="small muted">${table.length - 1} baris. Kolom yang tidak dipilih tidak dikirim ke server.</p>
      <div class="table-wrap"><table class="table"><thead><tr>${table[0].map((h, i) => html`<th><select data-m="${i}" aria-label="Kolom ${h}">${TARGETS.map(([v, l]) => html`<option value="${v}" ${mapping[i] === v ? 'selected' : ''}>${l}</option>`)}</select><br><span class="small">${h}</span></th>`)}</tr></thead>
      <tbody>${table.slice(1, 4).map((r) => html`<tr>${r.map((c) => html`<td class="small">${c}</td>`)}</tr>`)}</tbody></table></div>
      <button class="btn btn-primary mt" id="pre">Pratinjau</button></section>`);
    $all('[data-m]', main).forEach((s) => s.addEventListener('change', () => { mapping[+s.dataset.m] = s.value; }));
    $('#pre', main).addEventListener('click', (ev) => withBusy(ev.currentTarget, () => run('preview')));
  }
  async function run(mode) {
    if (!mapping.includes('nama') || !(mapping.includes('nisn') || mapping.includes('nomorInduk'))) { toast('Pilih kolom Nama dan NISN/NIS.', 'warn'); return; }
    try {
      const r = await save('members.import', { rows: rows(), mode, jenisAnggota: $('#jenis', main).value, sumber: $('#sumber', main).value, kelasMap });
      if (mode === 'commit') { toast(`Selesai: ${r.baru} anggota baru, ${r.diperbarui} diperbarui.`, 'success', 7000); location.hash = '#/modul/anggota'; return; }
      const opts = await api('master.options');
      mount($('#res', main), html`<section class="card"><h2>Pratinjau</h2>
        <div class="stats"><div class="stat"><div class="stat-value">${r.baru}</div><div class="stat-label">Anggota baru</div></div>
          <div class="stat"><div class="stat-value">${r.diperbarui}</div><div class="stat-label">Diperbarui</div></div>
          <div class="stat"><div class="stat-value">${r.sama}</div><div class="stat-label">Tidak berubah</div></div>
          <div class="stat"><div class="stat-value ${r.galat.length ? 'text-danger' : ''}">${r.galat.length}</div><div class="stat-label">Baris dilewati</div></div></div>
        ${r.rombelTakDikenal.length ? html`<h3>Petakan rombel ke kelas</h3><div class="form-grid">${r.rombelTakDikenal.map((x) => html`<label class="field"><span>${x.rombel} (${x.jumlah} siswa)</span>
          <select data-r="${x.rombel}"><option value="">— pilih kelas —</option>${opts.kelas.map((k) => html`<option value="${k.value}" ${kelasMap[x.rombel] === k.value ? 'selected' : ''}>${k.label}</option>`)}</select></label>`)}</div>
          <button class="btn mt" id="re">Perbarui pratinjau</button>` : ''}
        ${r.galat.length ? html`<details class="mt"><summary>${r.galat.length} baris dilewati</summary><ul class="small">${r.galat.slice(0, 100).map((g) => html`<li>Baris ${g.baris}: ${g.pesan}</li>`)}</ul></details>` : ''}
        ${r.rombelTakDikenal.length ? '' : html`<button class="btn btn-primary mt" id="go">Impor sekarang</button>`}</section>`);
      $all('[data-r]', main).forEach((s) => s.addEventListener('change', () => { kelasMap[s.dataset.r] = s.value; }));
      $('#re', main)?.addEventListener('click', (ev) => withBusy(ev.currentTarget, () => run('preview')));
      $('#go', main)?.addEventListener('click', (ev) => withBusy(ev.currentTarget, () => run('commit')));
    } catch (ex) { toast(ex.message, 'error'); }
  }
}
