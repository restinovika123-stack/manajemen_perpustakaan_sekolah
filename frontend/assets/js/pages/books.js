// Data buku (judul) & eksemplar — storyboard S-06, S-07, S-08.
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { html, mount, $, $all, toast, dialog, formatDateTime } from '../ui.js';
import { pageHead, pill, createListView, formDialog, save, rupiah, tanggal } from '../components.js';

const KONDISI = [{ value: 'baik', label: 'Baik' }, { value: 'rusak_ringan', label: 'Rusak ringan' }, { value: 'rusak_berat', label: 'Rusak berat' }];
const STATUS_MANUAL = [{ value: 'tersedia', label: 'Tersedia' }, { value: 'perbaikan', label: 'Dalam perbaikan' }, { value: 'rusak', label: 'Rusak (tidak dipinjamkan)' }, { value: 'hilang', label: 'Hilang' }];
const STATUS_EKS = [{ value: '', label: 'Semua status' }, { value: 'tersedia', label: 'Tersedia' }, { value: 'dipinjam', label: 'Dipinjam' }, { value: 'di_kelas', label: 'Di kelas' },
  { value: 'perbaikan', label: 'Dalam perbaikan' }, { value: 'rusak', label: 'Rusak' }, { value: 'hilang', label: 'Hilang' }, { value: 'dihapus', label: 'Dihapus' }];

let optsCache = null;
async function options(force) {
  if (!optsCache || force) optsCache = await api('master.options');
  return optsCache;
}

function bookFields(opts) {
  return [
    { name: 'judul', label: 'Judul', req: true, full: true },
    { name: 'pengarang', label: 'Pengarang', req: true, hint: 'Tulis "Nama Belakang, Nama Depan" bila ingin nomor panggil memakai nama belakang.' },
    { name: 'editorPenerjemah', label: 'Editor / penerjemah', hint: 'Opsional' },
    { name: 'penerbit', label: 'Penerbit', req: true },
    { name: 'kotaTerbit', label: 'Kota terbit' },
    { name: 'tahunTerbit', label: 'Tahun terbit', type: 'number', req: true, min: 1800, max: 2100 },
    { name: 'edisi', label: 'Edisi / cetakan' },
    { name: 'isbn', label: 'ISBN', hint: 'Opsional — dipakai untuk cek duplikat' },
    { name: 'bahasa', label: 'Bahasa', placeholder: 'Indonesia' },
    { name: 'kategoriId', label: 'Kategori (DDC)', type: 'select', req: true, options: opts.kategori },
    { name: 'jenisKoleksiId', label: 'Jenis koleksi', type: 'select', req: true, options: opts.jenisKoleksi },
    { name: 'nomorKlasifikasi', label: 'Nomor klasifikasi (DDC)', placeholder: 'mis. 899.221', hint: 'Opsional, sesuai kemampuan petugas' },
    { name: 'nomorPanggil', label: 'Nomor panggil', hint: 'Kosongkan untuk dibuat otomatis (klasifikasi + 3 huruf pengarang + 1 huruf judul)' },
    { name: 'jenjangPembaca', label: 'Jenjang pembaca', placeholder: 'mis. SMP' },
    { name: 'deskripsi', label: 'Deskripsi singkat', type: 'textarea', full: true },
  ];
}

const copyBatchFields = (withSection) => [
  ...(withSection ? [{ type: 'section', label: 'Eksemplar awal (opsional)' }] : []),
  { name: 'jumlah', label: 'Jumlah eksemplar', type: 'number', min: withSection ? 0 : 1, max: 500, default: withSection ? '1' : '1', req: !withSection },
  { name: 'tanggalPerolehan', label: 'Tanggal perolehan', type: 'date', default: new Date().toISOString().slice(0, 10) },
  { name: 'sumberPerolehan', label: 'Sumber perolehan', placeholder: 'mis. BOSP, hibah, sumbangan' },
  { name: 'hargaPerolehan', label: 'Harga per eksemplar (Rp)', type: 'number', min: 0, hint: 'Isi hanya bila ada dokumen pendukung' },
  { name: 'lokasiRak', label: 'Lokasi rak', placeholder: 'mis. A-03' },
  { name: 'kondisi', label: 'Kondisi', type: 'select', options: KONDISI, placeholderOption: false, default: 'baik' },
];

/** Dialog tambah/ubah buku dengan penanganan duplikat. */
export async function editBook(item, { prefill, withCopies = true } = {}) {
  const opts = await options();
  if (!opts.kategori.length) { toast('Buat kategori terlebih dahulu di menu Kategori & Jenis Koleksi.', 'warn'); return null; }
  const fields = item || !withCopies ? bookFields(opts) : [...bookFields(opts), ...copyBatchFields(true)];
  let confirmDuplicate = false;
  return formDialog({
    title: item ? 'Ubah data buku' : 'Tambah buku', fields, wide: true, values: item || prefill || {},
    submitText: 'Simpan',
    onSubmit: (v, o) => {
      const payload = { ...v, confirmDuplicate };
      if (!item && withCopies) {
        const eks = {};
        ['jumlah', 'tanggalPerolehan', 'sumberPerolehan', 'hargaPerolehan', 'lokasiRak', 'kondisi'].forEach((k) => { eks[k] = v[k]; delete payload[k]; });
        if (Number(eks.jumlah) > 0) payload.eksemplar = eks;
      }
      return save(item ? 'books.update' : 'books.create', item ? { ...payload, bukuId: item.bukuId } : payload, o.requestId);
    },
    onError: async (err) => {
      if (err.code !== 'CONFLICT' || !err.details?.duplicates) return false;
      const ok = await dialog({
        title: 'Kemungkinan duplikat',
        body: html`<p>${err.message}</p><ul>${err.details.duplicates.map((d) => html`<li><b>${d.judul}</b> — ${d.pengarang}${d.isbn ? html` · ISBN ${d.isbn}` : ''}</li>`)}</ul>
          <p class="muted">Klik <b>Tetap simpan</b> jika memang judul/edisi berbeda, lalu simpan ulang.</p>`,
        confirmText: 'Tetap simpan',
      });
      if (ok) confirmDuplicate = true;
      return false;
    },
  });
}

// ---------------- Daftar buku (S-06) ----------------
export async function renderBooks(main, { navigate }) {
  document.title = `Data Buku — ${CONFIG.APP_NAME}`;
  const opts = await options(true);
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Data Master', title: 'Data Buku',
      actions: html`<a class="btn" href="#/modul/eksemplar">Lihat semua eksemplar</a><button class="btn btn-primary" id="add">+ Tambah buku</button>` })}
    <div id="list"></div></div>`);
  const list = createListView($('#list', main), {
    action: 'books.list', searchPlaceholder: 'Cari judul, pengarang, ISBN, klasifikasi…',
    filters: [
      { name: 'kategoriId', label: 'Kategori', options: [{ value: '', label: 'Semua kategori' }, ...opts.kategori] },
      { name: 'jenisKoleksiId', label: 'Jenis koleksi', options: [{ value: '', label: 'Semua jenis' }, ...opts.jenisKoleksi] },
      { name: 'status', label: 'Status', value: 'aktif', options: [{ value: 'aktif', label: 'Aktif' }, { value: 'arsip', label: 'Diarsipkan' }, { value: 'semua', label: 'Semua' }] },
    ],
    columns: [
      { label: 'Judul / pengarang', render: (r) => html`<b>${r.judul}</b><span class="cell-sub">${r.pengarang}${r.isbn ? html` · ISBN ${r.isbn}` : ''}</span>` },
      { label: 'No. panggil', cls: 'mono', render: (r) => r.nomorPanggil || '—' },
      { label: 'Kategori', render: (r) => html`${r.kategoriNama}<span class="cell-sub">${r.jenisNama}</span>` },
      { label: 'Penerbit · tahun', render: (r) => `${r.penerbit} · ${r.tahunTerbit}` },
      { label: 'Eks.', cls: 'num', render: (r) => r.eksTotal },
      { label: 'Tersedia', cls: 'num', render: (r) => (r.eksTotal && !r.eksTersedia ? html`<b class="text-danger">0</b>` : r.eksTersedia) },
      { label: 'Status', render: (r) => pill(r.status, r.status === 'arsip' ? 'Diarsipkan' : 'Aktif') },
    ],
    emptyText: 'Belum ada data buku',
    emptyHint: 'Tambahkan buku satu per satu dengan tombol “+ Tambah buku”.',
    onRowClick: (r) => navigate(`/buku/${encodeURIComponent(r.bukuId)}`),
  });
  $('#add', main).addEventListener('click', async () => {
    const res = await editBook(null);
    if (res) { toast(`Buku tersimpan${res.eksemplar.length ? ` dengan ${res.eksemplar.length} eksemplar` : ''}.`, 'success'); navigate(`/buku/${encodeURIComponent(res.buku.bukuId)}`); }
  });
  return list;
}

// ---------------- Detail buku (S-07) ----------------
export async function renderBookDetail(main, { path, navigate }) {
  const bukuId = decodeURIComponent(path.split('/')[2] || '');
  const { buku, eksemplar, riwayat } = await api('books.get', { bukuId });
  document.title = `${buku.judul} — ${CONFIG.APP_NAME}`;
  const aktif = eksemplar.filter((e) => e.status !== 'dihapus');
  const n = (st) => aktif.filter((e) => st.includes(e.status)).length;
  const archived = buku.status === 'arsip';
  mount(main, html`<div class="page">
    ${pageHead({ crumb: html`<a href="#/modul/buku">Data Buku</a> ›`, title: buku.judul, subtitle: archived ? 'Buku ini diarsipkan.' : '',
      actions: html`<button class="btn ${archived ? '' : 'btn-danger-ghost'}" id="archive">${archived ? 'Pulihkan' : 'Arsipkan'}</button>
        <button class="btn" id="edit">Ubah data buku</button>${archived ? '' : html`<button class="btn btn-primary" id="addCopy">+ Tambah eksemplar</button>`}` })}
    <div class="side-l">
      <section class="card"><h2>Bibliografi</h2>
        <dl class="kv">
          <dt>Pengarang</dt><dd>${buku.pengarang}</dd>
          ${buku.editorPenerjemah ? html`<dt>Editor/penerjemah</dt><dd>${buku.editorPenerjemah}</dd>` : ''}
          <dt>Penerbit</dt><dd>${buku.penerbit}${buku.kotaTerbit ? `, ${buku.kotaTerbit}` : ''}</dd>
          <dt>Tahun</dt><dd>${buku.tahunTerbit}${buku.edisi ? ` · ${buku.edisi}` : ''}</dd>
          <dt>ISBN</dt><dd>${buku.isbn || '—'}</dd>
          <dt>Klasifikasi</dt><dd>${buku.nomorKlasifikasi || '—'}</dd>
          <dt>No. panggil</dt><dd><code>${buku.nomorPanggil || '—'}</code></dd>
          <dt>Kategori</dt><dd>${buku.kategoriNama}</dd>
          <dt>Jenis koleksi</dt><dd>${buku.jenisNama}</dd>
          <dt>Bahasa</dt><dd>${buku.bahasa || '—'}</dd>
          <dt>Jenjang</dt><dd>${buku.jenjangPembaca || '—'}</dd>
        </dl>
        ${buku.deskripsi ? html`<p class="small mt">${buku.deskripsi}</p>` : ''}
      </section>
      <div class="stack">
        <div class="mini-stats">
          <div><b>${aktif.length}</b><span>Eksemplar</span></div>
          <div><b>${n(['tersedia'])}</b><span>Tersedia</span></div>
          <div><b>${n(['dipinjam', 'di_kelas'])}</b><span>Dipinjam</span></div>
          <div><b>${n(['rusak', 'hilang', 'perbaikan'])}</b><span>Rusak / hilang / perbaikan</span></div>
        </div>
        <section class="card card-flush">
          <div class="table-wrap"><table class="table">
            <thead><tr><th>No. induk</th><th>Barcode</th><th>Perolehan</th><th>Sumber</th><th class="num">Harga</th><th>Rak</th><th>Kondisi</th><th>Status</th><th><span class="sr-only">Aksi</span></th></tr></thead>
            <tbody>${eksemplar.length ? eksemplar.map((e) => html`<tr>
              <td data-label="No. induk" class="mono">${e.nomorInduk}</td><td data-label="Barcode" class="mono">${e.kodeBarcode || '—'}</td>
              <td data-label="Perolehan">${tanggal(e.tanggalPerolehan)}</td><td data-label="Sumber">${e.sumberPerolehan || '—'}</td>
              <td data-label="Harga" class="num">${rupiah(e.hargaPerolehan)}</td><td data-label="Rak">${e.lokasiRak || '—'}</td>
              <td data-label="Kondisi">${pill(e.kondisi)}</td><td data-label="Status">${pill(e.status)}</td>
              <td class="row-actions"><button class="btn btn-small" data-copy="${e.eksemplarId}">Ubah</button></td></tr>`)
              : html`<tr><td colspan="9" class="muted">Belum ada eksemplar. Klik “+ Tambah eksemplar”.</td></tr>`}</tbody>
          </table></div>
        </section>
        <section class="card"><h2>Riwayat kondisi & status</h2>
          ${riwayat.length ? html`<ul class="timeline">${riwayat.map((r) => html`<li><span class="muted small">${formatDateTime(r.createdAt)}</span>
            <b class="mono">${r.nomorInduk}</b> ${r.kondisiLama !== r.kondisiBaru ? html`kondisi ${r.kondisiLama} → <b>${r.kondisiBaru}</b>` : ''}
            ${r.statusLama !== r.statusBaru ? html`status ${r.statusLama} → <b>${r.statusBaru}</b>` : ''} — ${r.alasan}</li>`)}</ul>`
            : html`<p class="muted small m0">Belum ada perubahan kondisi atau status.</p>`}
        </section>
      </div>
    </div></div>`);

  const reload = () => renderBookDetail(main, { path, navigate });
  $('#edit', main).addEventListener('click', async () => { if (await editBook(buku)) { toast('Data buku tersimpan.', 'success'); reload(); } });
  $('#archive', main).addEventListener('click', async () => {
    const ok = await dialog({
      title: archived ? 'Pulihkan buku?' : 'Arsipkan buku?',
      body: archived ? 'Buku akan tampil lagi di daftar dan bisa dipinjam.' : 'Buku disembunyikan dari daftar aktif. Riwayat dan eksemplar tetap tersimpan; buku tidak dihapus permanen.',
      confirmText: archived ? 'Pulihkan' : 'Arsipkan', danger: !archived,
    });
    if (!ok) return;
    try { await save('books.setStatus', { bukuId: buku.bukuId, status: archived ? 'aktif' : 'arsip' }); toast('Status buku diperbarui.', 'success'); reload(); }
    catch (err) { toast(err.message, 'error'); }
  });
  $('#addCopy', main)?.addEventListener('click', async () => {
    const res = await formDialog({
      title: 'Tambah eksemplar', intro: html`Untuk <b>${buku.judul}</b>. Nomor induk dibuat berurutan otomatis.`, fields: copyBatchFields(false),
      onSubmit: (v, o) => save('copies.create', { ...v, bukuId: buku.bukuId }, o.requestId),
    });
    if (res) { toast(`${res.items.length} eksemplar ditambahkan: ${res.items[0].nomorInduk}${res.items.length > 1 ? ` – ${res.items[res.items.length - 1].nomorInduk}` : ''}.`, 'success'); reload(); }
  });
  $all('[data-copy]', main).forEach((b) => b.addEventListener('click', async () => {
    if (await editCopy(eksemplar.find((e) => e.eksemplarId === b.dataset.copy))) reload();
  }));
}

/** Dialog ubah eksemplar (dipakai di detail buku dan daftar eksemplar). */
export async function editCopy(e) {
  const locked = ['dipinjam', 'di_kelas', 'dihapus'].includes(e.status);
  const res = await formDialog({
    title: `Ubah eksemplar ${e.nomorInduk}`,
    intro: locked ? html`<div class="alert alert-info">Status <b>${e.status}</b> diubah lewat transaksi; di sini hanya data lain yang bisa diubah.</div>` : '',
    fields: [
      { name: 'kodeBarcode', label: 'Kode barcode', hint: 'Dicetak pada label buku' },
      { name: 'lokasiRak', label: 'Lokasi rak' },
      { name: 'kondisi', label: 'Kondisi', type: 'select', options: KONDISI, placeholderOption: false },
      ...(locked ? [] : [{ name: 'status', label: 'Status', type: 'select', options: STATUS_MANUAL, placeholderOption: false }]),
      { name: 'alasan', label: 'Alasan perubahan kondisi/status', full: true, hint: 'Wajib bila kondisi atau status diubah — tercatat di riwayat' },
      { name: 'sumberPerolehan', label: 'Sumber perolehan' },
      { name: 'hargaPerolehan', label: 'Harga perolehan (Rp)', type: 'number', min: 0 },
      { name: 'tanggalPerolehan', label: 'Tanggal perolehan', type: 'date' },
      { name: 'catatan', label: 'Catatan', full: true },
    ],
    values: e,
    onSubmit: (v, o) => {
      if (locked) delete v.status;
      return save('copies.update', { ...v, eksemplarId: e.eksemplarId }, o.requestId);
    },
  });
  if (res) toast('Eksemplar tersimpan.', 'success');
  return res;
}

// ---------------- Daftar eksemplar ----------------
export function renderCopies(main, { navigate }) {
  document.title = `Data Eksemplar — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Data Master', title: 'Data Eksemplar', subtitle: 'Semua salinan fisik buku beserta nomor induk, lokasi, kondisi, dan statusnya.',
      actions: html`<a class="btn btn-primary" href="#/modul/buku">Tambah lewat Data Buku</a>` })}
    <div id="list"></div></div>`);
  const list = createListView($('#list', main), {
    action: 'copies.list', searchPlaceholder: 'Cari nomor induk, barcode, judul, rak…', pageSize: 25,
    filters: [
      { name: 'status', label: 'Status', options: STATUS_EKS },
      { name: 'kondisi', label: 'Kondisi', options: [{ value: '', label: 'Semua kondisi' }, ...KONDISI] },
    ],
    columns: [
      { label: 'No. induk', cls: 'mono', render: (r) => r.nomorInduk },
      { label: 'Judul', render: (r) => html`<a href="#/buku/${encodeURIComponent(r.bukuId)}">${r.judul}</a><span class="cell-sub">${r.pengarang} · ${r.nomorPanggil}</span>` },
      { label: 'Rak', render: (r) => r.lokasiRak || '—' },
      { label: 'Perolehan', render: (r) => html`${tanggal(r.tanggalPerolehan)}<span class="cell-sub">${r.sumberPerolehan || ''}</span>` },
      { label: 'Kondisi', render: (r) => pill(r.kondisi) },
      { label: 'Status', render: (r) => pill(r.status) },
    ],
    rowActions: (r) => html`<button class="btn btn-small" data-copy="${r.eksemplarId}">Ubah</button>`,
    bindActions: (root, items) => root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
      if (await editCopy(items.find((i) => i.eksemplarId === b.dataset.copy))) list.reload();
    })),
    emptyText: 'Belum ada eksemplar',
  });
}
