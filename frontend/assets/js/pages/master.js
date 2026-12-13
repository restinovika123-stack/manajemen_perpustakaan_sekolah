// Data master: kategori & jenis koleksi, tahun pelajaran & kelas.
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { html, mount, $, toast } from '../ui.js';
import { pageHead, pill, createListView, formDialog, save, tanggal } from '../components.js';

const STATUS_OPTS = [{ value: 'aktif', label: 'Aktif' }, { value: 'arsip', label: 'Arsip' }];

function tabs(items, active) {
  return html`<nav class="tabs" aria-label="Bagian">${items.map(([href, label]) =>
    html`<a href="#${href}" class="${href === active ? 'is-active' : ''}">${label}</a>`)}</nav>`;
}

// ---------------- Kategori & jenis koleksi ----------------
export function renderKategori(main, ctx) {
  const jenisTab = ctx.path === '/modul/jenis-koleksi';
  document.title = `Kategori & Jenis Koleksi — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Data Master', title: 'Kategori & Jenis Koleksi',
      subtitle: jenisTab ? 'Jenis koleksi dipakai untuk komposisi koleksi dan akreditasi (buku teks, pengayaan, referensi, fiksi, …).' : 'Kategori mengikuti kelas DDC dan dapat disesuaikan sekolah.',
      actions: html`<button class="btn btn-primary" id="add">+ ${jenisTab ? 'Jenis koleksi' : 'Kategori'}</button>` })}
    ${tabs([['/modul/kategori', 'Kategori DDC'], ['/modul/jenis-koleksi', 'Jenis koleksi']], ctx.path)}
    <div id="list"></div></div>`);

  const kFields = [
    { name: 'kode', label: 'Kode', req: true, placeholder: 'mis. 500 atau BP' },
    { name: 'nama', label: 'Nama kategori', req: true },
    { name: 'nomorKlasifikasi', label: 'Rentang DDC', placeholder: 'mis. 500–599', hint: 'Opsional' },
    { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTS, placeholderOption: false, default: 'aktif' },
    { name: 'deskripsi', label: 'Deskripsi', type: 'textarea', full: true },
  ];
  const jFields = [
    { name: 'kode', label: 'Kode', req: true, placeholder: 'mis. NONTEKS' },
    { name: 'nama', label: 'Nama jenis', req: true },
    { name: 'kelompok', label: 'Kelompok', type: 'select', options: ['Buku teks', 'Buku nonteks', 'Nonbuku'].map((v) => ({ value: v, label: v })) },
    { name: 'urutan', label: 'Urutan tampil', type: 'number', min: 0 },
    { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTS, placeholderOption: false, default: 'aktif' },
  ];
  const cfg = jenisTab
    ? { action: 'jenisKoleksi.list', id: 'jenisKoleksiId', create: 'jenisKoleksi.create', update: 'jenisKoleksi.update', fields: jFields, label: 'jenis koleksi',
        columns: [{ label: 'Kode', render: (r) => html`<code>${r.kode}</code>` }, { label: 'Jenis', render: (r) => r.nama }, { label: 'Kelompok', render: (r) => r.kelompok || '—' },
          { label: 'Judul', cls: 'num', render: (r) => r.jumlahJudul }, { label: 'Status', render: (r) => pill(r.status) }] }
    : { action: 'kategori.list', id: 'kategoriId', create: 'kategori.create', update: 'kategori.update', fields: kFields, label: 'kategori',
        columns: [{ label: 'Kode', render: (r) => html`<code>${r.kode}</code>` }, { label: 'Nama kategori', render: (r) => r.nama },
          { label: 'DDC', render: (r) => r.nomorKlasifikasi || '—' }, { label: 'Judul', cls: 'num', render: (r) => r.jumlahJudul }, { label: 'Status', render: (r) => pill(r.status) }] };

  const list = createListView($('#list', main), {
    action: cfg.action, columns: cfg.columns, searchPlaceholder: 'Cari kode atau nama…', pageSize: 50,
    filters: [{ name: 'status', label: 'Status', options: [{ value: '', label: 'Semua status' }, ...STATUS_OPTS] }],
    emptyText: `Belum ada ${cfg.label}`,
    onRowClick: (r) => edit(r),
  });
  const edit = async (item) => {
    const res = await formDialog({
      title: item ? `Ubah ${cfg.label}` : `Tambah ${cfg.label}`, fields: cfg.fields, values: item || {},
      onSubmit: (v, o) => save(item ? cfg.update : cfg.create, item ? { ...v, [cfg.id]: item[cfg.id] } : v, o.requestId),
    });
    if (res) { toast('Tersimpan.', 'success'); list.reload(); }
  };
  $('#add', main).addEventListener('click', () => edit(null));
}

// ---------------- Tahun pelajaran & kelas ----------------
export async function renderKelas(main, ctx) {
  const tahunTab = ctx.path === '/modul/tahun-pelajaran';
  document.title = `Kelas & Tahun Pelajaran — ${CONFIG.APP_NAME}`;
  const opts = await api('master.options');
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Data Master', title: 'Kelas & Tahun Pelajaran',
      subtitle: tahunTab ? 'Tahun pelajaran aktif menentukan daftar kelas dan laporan.' : 'Rombongan belajar pada tahun pelajaran aktif.',
      actions: html`<button class="btn btn-primary" id="add">+ ${tahunTab ? 'Tahun pelajaran' : 'Kelas'}</button>` })}
    ${tabs([['/modul/kelas', 'Kelas'], ['/modul/tahun-pelajaran', 'Tahun pelajaran']], ctx.path)}
    ${!opts.tahun.length ? html`<div class="alert alert-info">Mulai dengan membuat <b>tahun pelajaran</b>, lalu tambahkan kelas di dalamnya.</div>` : ''}
    <div id="list"></div></div>`);

  if (tahunTab) {
    const list = createListView($('#list', main), {
      action: 'tahun.list', pageSize: 50, searchPlaceholder: 'Cari tahun pelajaran…',
      columns: [
        { label: 'Tahun pelajaran', render: (r) => html`<b>${r.nama}</b>` },
        { label: 'Periode', render: (r) => `${tanggal(r.tanggalMulai)} – ${tanggal(r.tanggalSelesai)}` },
        { label: 'Semester aktif', render: (r) => r.semesterAktif || '—' },
        { label: 'Status', render: (r) => (r.isAktif ? pill('aktif', 'Aktif') : pill('arsip', 'Tidak aktif')) },
      ],
      rowActions: (r) => html`<button class="btn btn-small" data-edit="${r.tahunId}">Ubah</button>
        ${r.isAktif ? '' : html`<button class="btn btn-small" data-active="${r.tahunId}">Jadikan aktif</button>`}`,
      bindActions: (root, items) => {
        root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => editTahun(items.find((i) => i.tahunId === b.dataset.edit))));
        root.querySelectorAll('[data-active]').forEach((b) => b.addEventListener('click', async () => {
          await save('tahun.setActive', { tahunId: b.dataset.active });
          toast('Tahun pelajaran aktif diganti.', 'success');
          list.reload();
        }));
      },
    });
    const fields = (item) => [
      { name: 'nama', label: 'Tahun pelajaran', req: true, placeholder: '2026/2027', readonly: !!item },
      { name: 'semesterAktif', label: 'Semester aktif', type: 'select', options: [{ value: 'Ganjil', label: 'Ganjil' }, { value: 'Genap', label: 'Genap' }], placeholderOption: false },
      { name: 'tanggalMulai', label: 'Tanggal mulai', type: 'date' },
      { name: 'tanggalSelesai', label: 'Tanggal selesai', type: 'date' },
    ];
    const editTahun = async (item) => {
      const res = await formDialog({
        title: item ? 'Ubah tahun pelajaran' : 'Tambah tahun pelajaran', fields: fields(item), values: item || {},
        onSubmit: (v, o) => save(item ? 'tahun.update' : 'tahun.create', item ? { ...v, tahunId: item.tahunId } : v, o.requestId),
      });
      if (res) { toast('Tersimpan.', 'success'); list.reload(); }
    };
    $('#add', main).addEventListener('click', () => editTahun(null));
    return;
  }

  const list = createListView($('#list', main), {
    action: 'kelas.list', pageSize: 100, searchPlaceholder: 'Cari rombel atau wali kelas…',
    filters: [{ name: 'tahunId', label: 'Tahun pelajaran', value: opts.tahunAktif, options: opts.tahun.length ? opts.tahun : [{ value: '', label: 'Belum ada tahun pelajaran' }] }],
    columns: [
      { label: 'Rombel', render: (r) => html`<b>${r.namaRombel}</b>` },
      { label: 'Tingkat', render: (r) => r.tingkat },
      { label: 'Wali kelas', render: (r) => r.waliKelas || '—' },
      { label: 'Siswa aktif', cls: 'num', render: (r) => r.jumlahSiswa },
      { label: 'Status', render: (r) => pill(r.status) },
    ],
    emptyText: 'Belum ada kelas pada tahun pelajaran ini',
    onRowClick: (r) => editKelas(r),
  });
  const editKelas = async (item) => {
    if (!opts.tahun.length) { toast('Buat tahun pelajaran terlebih dahulu.', 'warn'); return; }
    const res = await formDialog({
      title: item ? 'Ubah kelas' : 'Tambah kelas', values: item || { tahunId: list.state.filters.tahunId || opts.tahunAktif },
      fields: [
        { name: 'tahunId', label: 'Tahun pelajaran', type: 'select', options: opts.tahun, req: true, placeholderOption: false, readonly: !!item },
        { name: 'tingkat', label: 'Tingkat', req: true, placeholder: 'mis. 7, 8, X' },
        { name: 'namaRombel', label: 'Nama rombel', req: true, placeholder: 'mis. 7A' },
        { name: 'waliKelas', label: 'Wali kelas' },
        { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTS, placeholderOption: false, default: 'aktif' },
      ],
      onSubmit: (v, o) => save(item ? 'kelas.update' : 'kelas.create', item ? { ...v, kelasId: item.kelasId } : v, o.requestId),
    });
    if (res) { toast('Tersimpan.', 'success'); list.reload(); }
  };
  $('#add', main).addEventListener('click', () => editKelas(null));
}
