// Tahap 2A — usulan buku, pengadaan, penerimaan (PRD 5.12, 5.32).
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { html, mount, $, $all, toast, dialog, withBusy } from '../ui.js';
import { pageHead, createListView, formDialog, save, tanggal, rupiah } from '../components.js';
import { editBook } from './books.js';

const tone = (t, text) => html`<span class="pill pill-${t}">${text}</span>`;
const ST_USULAN = { diusulkan: ['muted', 'Diusulkan'], disetujui: ['info', 'Disetujui'], dibeli: ['ok', 'Dibeli'], ditolak: ['danger', 'Ditolak'] };
const ST_PGD = { dipesan: ['info', 'Dipesan'], sebagian: ['warn', 'Diterima sebagian'], selesai: ['ok', 'Selesai'], batal: ['muted', 'Batal'] };
const PRIOR = [{ value: 'tinggi', label: 'Tinggi' }, { value: 'sedang', label: 'Sedang' }, { value: 'rendah', label: 'Rendah' }];
const JENIS = [{ value: 'guru', label: 'Guru' }, { value: 'siswa', label: 'Siswa' }, { value: 'petugas', label: 'Petugas' }, { value: 'kepala_sekolah', label: 'Kepala sekolah' }, { value: 'lainnya', label: 'Lainnya' }];
const KONDISI = [['baik', 'Baik'], ['rusak_ringan', 'Rusak ringan'], ['rusak_berat', 'Rusak berat']];
const today = () => new Date().toISOString().slice(0, 10);

// =============================================================== Usulan buku
export function renderProposals(main) {
  document.title = `Usulan Buku — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Inventaris dan Pengadaan', title: 'Usulan Buku', subtitle: 'Catat usulan judul dari guru, siswa, atau hasil analisis koleksi. Usulan yang disetujui bisa langsung dibuatkan pengadaan.',
      actions: html`<button class="btn" id="toPgd">Buat pengadaan dari usulan disetujui</button><button class="btn btn-primary" id="add">+ Usulan</button>` })}
    <div id="list"></div></div>`);
  const fields = [
    { name: 'judul', label: 'Judul', req: true, full: true },
    { name: 'pengarang', label: 'Pengarang' },
    { name: 'isbn', label: 'ISBN' },
    { name: 'pengusul', label: 'Pengusul', req: true },
    { name: 'jenisPengusul', label: 'Jenis pengusul', type: 'select', options: JENIS, placeholderOption: false, default: 'guru' },
    { name: 'mataPelajaran', label: 'Mata pelajaran' },
    { name: 'prioritas', label: 'Prioritas', type: 'select', options: PRIOR, placeholderOption: false, default: 'sedang' },
    { name: 'alasan', label: 'Alasan', type: 'textarea', full: true },
  ];
  const list = createListView($('#list', main), {
    action: 'proposals.list', searchPlaceholder: 'Cari judul, pengusul, mapel…',
    filters: [{ name: 'status', label: 'Status', value: '', options: [{ value: '', label: 'Semua status' }, ...Object.entries(ST_USULAN).map(([value, [, label]]) => ({ value, label }))] }],
    columns: [
      { label: 'Tanggal', render: (r) => tanggal(r.tanggal) },
      { label: 'Judul', render: (r) => html`<b>${r.judul}</b>${r.pengarang ? html`<br><span class="muted small">${r.pengarang}</span>` : ''}` },
      { label: 'Pengusul', render: (r) => html`${r.pengusul}<br><span class="muted small">${r.mataPelajaran || r.jenisPengusul}</span>` },
      { label: 'Prioritas', render: (r) => tone(r.prioritas === 'tinggi' ? 'danger' : r.prioritas === 'sedang' ? 'warn' : 'muted', r.prioritas) },
      { label: 'Status', render: (r) => html`${tone(...ST_USULAN[r.status])}${r.alasanTolak ? html`<br><span class="small muted">${r.alasanTolak}</span>` : ''}` },
    ],
    rowActions: (r) => r.status === 'dibeli' ? '' : html`
      ${r.status !== 'disetujui' ? html`<button class="btn btn-small" data-act="disetujui" data-id="${r.usulanId}">Setujui</button>` : ''}
      ${r.status !== 'ditolak' ? html`<button class="btn btn-small btn-ghost" data-act="ditolak" data-id="${r.usulanId}">Tolak</button>` : ''}
      <button class="btn btn-small btn-ghost" data-act="ubah" data-id="${r.usulanId}">Ubah</button>`,
    bindActions: (root, items) => $all('[data-act]', root).forEach((b) => b.addEventListener('click', async () => {
      const it = items.find((x) => x.usulanId === b.dataset.id);
      try {
        if (b.dataset.act === 'ubah') {
          if (await formDialog({ title: 'Ubah usulan', fields, values: it, onSubmit: (v, o) => save('proposals.update', { ...v, usulanId: it.usulanId }, o.requestId) })) list.reload();
        } else if (b.dataset.act === 'ditolak') {
          if (await formDialog({ title: `Tolak "${it.judul}"`, fields: [{ name: 'alasanTolak', label: 'Alasan penolakan', req: true, full: true }], submitText: 'Tolak', danger: true,
            onSubmit: (v, o) => save('proposals.setStatus', { usulanId: it.usulanId, status: 'ditolak', ...v }, o.requestId) })) list.reload();
        } else { await save('proposals.setStatus', { usulanId: it.usulanId, status: 'disetujui' }); list.reload(); }
      } catch (ex) { toast(ex.message, 'error'); }
    })),
    emptyText: 'Belum ada usulan buku',
  });
  $('#add', main).addEventListener('click', async () => {
    if (await formDialog({ title: 'Usulan buku', fields, onSubmit: (v, o) => save('proposals.create', v, o.requestId) })) { toast('Usulan dicatat.', 'success'); list.reload(); }
  });
  $('#toPgd', main).addEventListener('click', async () => {
    const r = await api('proposals.list', { filters: { status: 'disetujui' }, pageSize: 200 });
    if (!r.items.length) { toast('Belum ada usulan yang disetujui.', 'warn'); return; }
    newProcurement(r.items.map((u) => ({ usulanId: u.usulanId, judul: u.judul, jumlahDipesan: 1, hargaSatuan: '' })));
  });
}

// =============================================================== Pengadaan
export function renderProcurements(main, { path }) {
  const id = decodeURIComponent(path.split('/')[3] || '');
  if (id) return renderProcurementDetail(main, id);
  document.title = `Pengadaan Buku — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Inventaris dan Pengadaan', title: 'Pengadaan Buku', subtitle: 'Catatan pemesanan/perolehan buku. Bukan pengganti faktur, kuitansi, atau kontrak resmi — isi harga dan sumber dana hanya bila ada dokumen pendukung.',
      actions: html`<button class="btn btn-primary" id="add">+ Pengadaan</button>` })}
    <div id="list"></div></div>`);
  createListView($('#list', main), {
    action: 'procurements.list', searchPlaceholder: 'Cari nomor, sumber dana, penyedia…',
    filters: [{ name: 'status', label: 'Status', value: '', options: [{ value: '', label: 'Semua status' }, ...Object.entries(ST_PGD).map(([value, [, label]]) => ({ value, label }))] }],
    columns: [
      { label: 'Nomor', render: (r) => html`<a href="#/modul/pengadaan/${r.pengadaanId}"><b>${r.nomorPengadaan}</b></a>` },
      { label: 'Tanggal', render: (r) => tanggal(r.tanggal) },
      { label: 'Sumber dana', render: (r) => html`${r.sumberDana}${r.penyedia ? html`<br><span class="muted small">${r.penyedia}</span>` : ''}` },
      { label: 'Judul', cls: 'num', render: (r) => r.totalJudul },
      { label: 'Diterima / dipesan', cls: 'num', render: (r) => `${r.diterima} / ${r.totalEksemplar}` },
      { label: 'Total', cls: 'num', render: (r) => r.totalHarga ? rupiah(r.totalHarga) : '—' },
      { label: 'Status', render: (r) => tone(...ST_PGD[r.status]) },
    ],
    emptyText: 'Belum ada pengadaan',
  });
  $('#add', main).addEventListener('click', () => newProcurement([]));
}

/** Dialog pengadaan dengan daftar baris yang dapat ditambah (buku lama atau judul baru). */
function newProcurement(initial) {
  const lines = initial.slice();
  const d = document.createElement('dialog');
  d.className = 'dialog dialog-wide';
  d.innerHTML = String(html`<form novalidate><h2 class="dialog-title">Pengadaan buku</h2>
    <div class="form-alert alert alert-error" hidden></div>
    <div class="form-grid">
      <label class="field"><span>Tanggal <em class="req">*</em></span><input type="date" name="tanggal" value="${today()}" required></label>
      <label class="field"><span>Sumber dana / perolehan <em class="req">*</em></span><input name="sumberDana" placeholder="mis. BOSP 2026, hibah, sumbangan" required></label>
      <label class="field"><span>Penyedia / pemberi</span><input name="penyedia"></label>
      <label class="field"><span>Referensi dokumen</span><input name="referensiDokumen" placeholder="mis. SPK/nota no."></label>
    </div>
    <h3 class="form-section">Daftar judul</h3>
    <div class="fbar"><div id="picker" class="grow"></div><button type="button" class="btn" id="newTitle">+ Judul baru</button></div>
    <div id="lines"></div><p class="right small" id="total"></p>
    <div class="dialog-actions"><button type="button" class="btn btn-ghost" data-cancel>Batal</button><button type="submit" class="btn btn-primary">Simpan pengadaan</button></div></form>`);
  document.body.appendChild(d);
  const form = $('form', d);
  const renderLines = () => {
    mount($('#lines', d), lines.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Judul</th><th class="num">Jumlah</th><th class="num">Harga satuan (Rp)</th><th></th></tr></thead><tbody>
      ${lines.map((l, i) => html`<tr><td>${l.judul}${l.bukuId ? '' : html` ${tone('warn', 'belum dikatalogkan')}`}</td>
        <td class="num"><input type="number" min="1" max="500" class="w-s" data-q="${i}" value="${l.jumlahDipesan}" aria-label="Jumlah"></td>
        <td class="num"><input type="number" min="0" class="w-m" data-h="${i}" value="${l.hargaSatuan}" aria-label="Harga" placeholder="opsional"></td>
        <td><button type="button" class="btn btn-small btn-ghost" data-rm="${i}" aria-label="Hapus">✕</button></td></tr>`)}</tbody></table></div>`
      : html`<p class="muted small">Cari buku yang sudah ada di katalog, atau tambah judul baru.</p>`);
    $all('[data-q]', d).forEach((x) => x.addEventListener('input', () => { lines[+x.dataset.q].jumlahDipesan = x.value; total(); }));
    $all('[data-h]', d).forEach((x) => x.addEventListener('input', () => { lines[+x.dataset.h].hargaSatuan = x.value; total(); }));
    $all('[data-rm]', d).forEach((x) => x.addEventListener('click', () => { lines.splice(+x.dataset.rm, 1); renderLines(); }));
    total();
  };
  const total = () => {
    const eks = lines.reduce((s, l) => s + (+l.jumlahDipesan || 0), 0);
    const rp = lines.reduce((s, l) => s + (+l.jumlahDipesan || 0) * (+l.hargaSatuan || 0), 0);
    $('#total', d).textContent = `${lines.length} judul · ${eks} eksemplar${rp ? ` · ${rupiah(rp)}` : ''}`;
  };
  mount($('#picker', d), html`<input type="search" placeholder="Cari judul di katalog…" aria-label="Cari buku" autocomplete="off"><ul class="suggest" hidden></ul>`);
  const input = $('#picker input', d);
  const sug = $('#picker ul', d);
  let t;
  input.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      const q = input.value.trim();
      if (q.length < 2) { sug.hidden = true; return; }
      const r = await api('books.list', { q, pageSize: 8 });
      sug.hidden = !r.items.length;
      mount(sug, html`${r.items.map((b) => html`<li><button type="button" data-id="${b.bukuId}"><span><b>${b.judul}</b> <span class="muted small">${b.pengarang}</span></span><span class="muted small">${b.eksTotal} eks</span></button></li>`)}`);
      $all('[data-id]', sug).forEach((btn) => btn.addEventListener('click', () => {
        const b = r.items.find((x) => x.bukuId === btn.dataset.id);
        lines.push({ bukuId: b.bukuId, judul: b.judul, jumlahDipesan: 1, hargaSatuan: '' });
        input.value = ''; sug.hidden = true; renderLines();
      }));
    }, 250);
  });
  $('#newTitle', d).addEventListener('click', async () => {
    const v = await formDialog({ title: 'Judul baru', intro: 'Data katalog lengkap diisi saat buku diterima.', fields: [{ name: 'judul', label: 'Judul', req: true, full: true }], onSubmit: async (x) => x });
    if (v) { lines.push({ judul: v.judul, jumlahDipesan: 1, hargaSatuan: '' }); renderLines(); }
  });
  $('[data-cancel]', d).addEventListener('click', () => d.close());
  d.addEventListener('close', () => d.remove());
  const requestId = crypto.randomUUID();
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    withBusy($('[type=submit]', d), async () => {
      const a = $('.form-alert', d); a.hidden = true;
      try {
        const r = await save('procurements.create', {
          tanggal: form.elements.tanggal.value, sumberDana: form.elements.sumberDana.value.trim(), penyedia: form.elements.penyedia.value.trim(),
          referensiDokumen: form.elements.referensiDokumen.value.trim(),
          items: lines.map((l) => ({ bukuId: l.bukuId, usulanId: l.usulanId, judul: l.judul, jumlahDipesan: l.jumlahDipesan, hargaSatuan: l.hargaSatuan })),
        }, requestId);
        d.close(); toast(`${r.item.nomorPengadaan} tersimpan.`, 'success');
        location.hash = `#/modul/pengadaan/${r.item.pengadaanId}`;
      } catch (ex) { a.textContent = ex.message; a.hidden = false; }
    });
  });
  renderLines();
  d.showModal();
}

async function renderProcurementDetail(main, id) {
  const g = await api('procurements.get', { pengadaanId: id });
  const h = g.item;
  document.title = `${h.nomorPengadaan} — ${CONFIG.APP_NAME}`;
  const open = h.status === 'dipesan' || h.status === 'sebagian';
  mount(main, html`<div class="page">
    ${pageHead({ crumb: html`<a href="#/modul/pengadaan">Pengadaan Buku</a>`, title: html`${h.nomorPengadaan} ${tone(...ST_PGD[h.status])}`,
      subtitle: `${tanggal(h.tanggal)} · ${h.sumberDana}${h.penyedia ? ` · ${h.penyedia}` : ''}${h.referensiDokumen ? ` · ref. ${h.referensiDokumen}` : ''}`,
      actions: open ? html`${h.status === 'dipesan' ? html`<button class="btn btn-ghost" id="cancel">Batalkan</button>` : ''}<button class="btn btn-primary" id="recv">Terima buku</button>` : '' })}
    <section class="card card-flush"><div class="table-wrap"><table class="table"><thead><tr><th>Judul</th><th class="num">Dipesan</th><th class="num">Diterima</th><th class="num">Sisa</th><th class="num">Harga satuan</th><th class="num">Subtotal</th></tr></thead>
      <tbody>${g.detail.map((x) => html`<tr><td>${x.bukuId ? html`<a href="#/buku/${x.bukuId}">${x.judulSnapshot}</a>` : html`${x.judulSnapshot} ${tone('warn', 'belum dikatalogkan')}`}${x.catatan ? html`<br><span class="muted small">${x.catatan}</span>` : ''}</td>
        <td class="num">${x.jumlahDipesan}</td><td class="num">${x.diterima}</td><td class="num">${x.sisa || '—'}</td><td class="num">${x.hargaSatuan === '' ? '—' : rupiah(x.hargaSatuan)}</td><td class="num">${x.subtotal === '' ? '—' : rupiah(x.subtotal)}</td></tr>`)}</tbody>
      <tfoot><tr><th>Total</th><th class="num">${h.totalEksemplar}</th><th class="num">${g.detail.reduce((s, x) => s + x.diterima, 0)}</th><th></th><th></th><th class="num">${h.totalHarga ? rupiah(h.totalHarga) : '—'}</th></tr></tfoot></table></div></section>
    <section class="card card-flush"><div class="list-head pad"><h2>Riwayat penerimaan</h2></div>
      ${g.penerimaan.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Tanggal</th><th>Judul</th><th class="num">Diterima</th><th>Kondisi</th><th>Referensi / BA</th><th>Penyerah → penerima</th></tr></thead>
        <tbody>${g.penerimaan.map((r) => html`<tr><td>${tanggal(r.tanggalTerima)}</td><td>${g.detail.find((x) => x.detailId === r.detailPengadaanId)?.judulSnapshot || ''}</td><td class="num">${r.jumlahDiterima}</td>
          <td>${r.kondisi}</td><td>${r.nomorReferensi || '—'}</td><td>${r.pihakPenyerah || '—'} → ${r.pihakPenerima || '—'}</td></tr>`)}</tbody></table></div>
        <p class="pad small muted">Nomor induk: ${g.eksemplar.length ? `${g.eksemplar[0].nomorInduk} – ${g.eksemplar[g.eksemplar.length - 1].nomorInduk} (${g.eksemplar.length} eksemplar)` : '—'}
          ${g.eksemplar.length ? html` · <a href="#/modul/cetak-label">cetak label</a>` : ''}</p>`
        : html`<p class="pad muted small">Belum ada buku yang diterima.</p>`}</section></div>`);
  const reload = () => renderProcurementDetail(main, id);
  $('#cancel', main)?.addEventListener('click', async () => {
    if (await formDialog({ title: `Batalkan ${h.nomorPengadaan}?`, danger: true, submitText: 'Batalkan pengadaan', fields: [{ name: 'alasan', label: 'Alasan', req: true, full: true }],
      onSubmit: (v, o) => save('procurements.cancel', { pengadaanId: id, ...v }, o.requestId) })) reload();
  });
  $('#recv', main)?.addEventListener('click', () => receiveDialog(g, reload));
}

function receiveDialog(g, done) {
  const rows = g.detail.filter((x) => x.sisa > 0).map((x) => ({ ...x, bukuIdBaru: '' }));
  const d = document.createElement('dialog');
  d.className = 'dialog dialog-wide';
  const draw = () => {
    d.innerHTML = String(html`<form novalidate><h2 class="dialog-title">Terima buku · ${g.item.nomorPengadaan}</h2>
      <div class="form-alert alert alert-error" hidden></div>
      <div class="form-grid">
        <label class="field"><span>Tanggal terima</span><input type="date" name="tanggalTerima" value="${today()}" max="${today()}"></label>
        <label class="field"><span>No. berita acara / referensi</span><input name="nomorReferensi"></label>
        <label class="field"><span>Pihak penyerah</span><input name="pihakPenyerah" value="${g.item.penyedia || ''}"></label>
        <label class="field"><span>Lokasi rak</span><input name="lokasiRak" placeholder="mis. A-03"></label>
      </div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Judul</th><th class="num">Sisa</th><th class="num">Diterima</th><th>Kondisi</th></tr></thead><tbody>
      ${rows.map((x, i) => html`<tr><td>${x.judulSnapshot}${!x.bukuId ? (x.bukuIdBaru ? html` ${tone('ok', 'sudah dikatalogkan')}` : html`<br><button type="button" class="btn btn-small" data-cat="${i}">Katalogkan dulu</button>`) : ''}</td>
        <td class="num">${x.sisa}</td><td class="num"><input type="number" min="0" max="${x.sisa}" class="w-s" data-n="${i}" value="${x.bukuId || x.bukuIdBaru ? x.sisa : 0}" aria-label="Jumlah diterima"></td>
        <td><select data-k="${i}" aria-label="Kondisi">${KONDISI.map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select></td></tr>`)}</tbody></table></div>
      <p class="small muted mt">Eksemplar dibuat otomatis dengan nomor induk berurutan, harga satuan, dan sumber dana dari pengadaan ini.</p>
      <div class="dialog-actions"><button type="button" class="btn btn-ghost" data-cancel>Batal</button><button type="submit" class="btn btn-primary">Simpan penerimaan</button></div></form>`);
    $('[data-cancel]', d).addEventListener('click', () => d.close());
    $all('[data-cat]', d).forEach((b) => b.addEventListener('click', async () => {
      const x = rows[+b.dataset.cat];
      const r = await editBook(null, { prefill: { judul: x.judulSnapshot }, withCopies: false });
      if (r?.buku) { x.bukuIdBaru = r.buku.bukuId; draw(); }
    }));
    $('form', d).addEventListener('submit', submit);
  };
  const requestId = crypto.randomUUID();
  function submit(e) {
    e.preventDefault();
    const f = e.target;
    const items = rows.map((x, i) => ({ detailId: x.detailId, jumlahDiterima: +$(`[data-n="${i}"]`, d).value || 0, kondisi: $(`[data-k="${i}"]`, d).value, bukuId: x.bukuId || x.bukuIdBaru }));
    withBusy($('[type=submit]', d), async () => {
      try {
        const r = await save('receipts.create', { pengadaanId: g.item.pengadaanId, tanggalTerima: f.elements.tanggalTerima.value, nomorReferensi: f.elements.nomorReferensi.value.trim(),
          pihakPenyerah: f.elements.pihakPenyerah.value.trim(), lokasiRak: f.elements.lokasiRak.value.trim(), items }, requestId);
        d.close();
        toast(`${r.eksemplar.length} eksemplar ditambahkan: ${r.eksemplar[0]?.nomorInduk || ''}${r.eksemplar.length > 1 ? ` – ${r.eksemplar[r.eksemplar.length - 1].nomorInduk}` : ''}.`, 'success', 7000);
        done();
      } catch (ex) { const a = $('.form-alert', d); a.textContent = ex.message; a.hidden = false; }
    });
  }
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  draw();
  d.showModal();
}

// =============================================================== Penerimaan (riwayat)
export function renderReceipts(main) {
  document.title = `Penerimaan Buku — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Inventaris dan Pengadaan', title: 'Penerimaan Buku', subtitle: 'Riwayat buku yang diterima dari pengadaan. Untuk menerima buku, buka pengadaannya lalu klik Terima buku.',
      actions: html`<a class="btn btn-primary" href="#/modul/pengadaan">Ke daftar pengadaan</a>` })}
    <div id="list"></div></div>`);
  createListView($('#list', main), {
    action: 'receipts.list', searchPlaceholder: 'Cari nomor, judul, referensi…',
    columns: [
      { label: 'Tanggal', render: (r) => tanggal(r.tanggalTerima) },
      { label: 'Pengadaan', render: (r) => html`<a href="#/modul/pengadaan/${r.pengadaanId}">${r.nomorPengadaan}</a>` },
      { label: 'Judul', render: (r) => r.judul },
      { label: 'Diterima / dipesan', cls: 'num', render: (r) => `${r.jumlahDiterima} / ${r.jumlahDipesan}` },
      { label: 'Kondisi', render: (r) => r.kondisi },
      { label: 'Referensi', render: (r) => r.nomorReferensi || '—' },
    ],
    emptyText: 'Belum ada penerimaan buku',
  });
}
