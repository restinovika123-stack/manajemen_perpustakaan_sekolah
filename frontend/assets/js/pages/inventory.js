// Tahap 2B — stock opname, kondisi & perawatan, buku hilang/rusak, usulan penghapusan.
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { html, mount, $, $all, toast, dialog, withBusy, formatDateTime } from '../ui.js';
import { pageHead, createListView, formDialog, save, tanggal, rupiah, downloadCsv } from '../components.js';
import { tombolKamera } from '../kamera.js';
import { printReceipt } from '../print.js';

const tone = (t, text) => html`<span class="pill pill-${t}">${text}</span>`;
const HASIL = { sesuai: ['ok', 'Sesuai'], tidak_ditemukan: ['danger', 'Tidak ditemukan'], rusak: ['warn', 'Rusak'], perlu_verifikasi: ['info', 'Perlu verifikasi'], '': ['muted', 'Belum diperiksa'] };
const KONDISI = [['baik', 'Baik'], ['rusak_ringan', 'Rusak ringan'], ['rusak_berat', 'Rusak berat']];
const JENIS_PRW = [['perbaikan', 'Perbaikan'], ['penjilidan_ulang', 'Penjilidan ulang'], ['penyampulan', 'Penyampulan'], ['pembersihan', 'Pembersihan'], ['fumigasi', 'Fumigasi'], ['pengendalian_kelembapan', 'Pengendalian kelembapan'], ['alih_media', 'Alih media'], ['lainnya', 'Lainnya']];
const jenisLabel = (v) => (JENIS_PRW.find((x) => x[0] === v) || [v, v])[1];
const askAlasan = (title, label = 'Alasan', extra = []) => formDialog({ title, fields: [...extra, { name: 'alasan', label, req: true, full: true, type: 'textarea', rows: 2 }], onSubmit: async (v) => v });

// =============================================================== Stock opname
export function renderOpname(main, { path }) {
  const id = decodeURIComponent(path.split('/')[3] || '');
  if (id) return renderOpnameDetail(main, id);
  document.title = `Stock Opname — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Inventaris dan Pengadaan', title: 'Stock Opname', subtitle: 'Cocokkan catatan sistem dengan fisik buku di rak. Pindai setiap eksemplar; yang tidak terpindai sampai sesi selesai tercatat tidak ditemukan.',
      actions: html`<button class="btn btn-primary" id="add">+ Mulai sesi</button>` })}
    <div id="list"></div></div>`);
  createListView($('#list', main), {
    action: 'opname.list', searchPlaceholder: 'Cari nama sesi…',
    columns: [
      { label: 'Sesi', render: (r) => html`<a href="#/modul/stock-opname/${r.opnameId}"><b>${r.nama}</b></a><br><span class="muted small">${r.catatan || ''}</span>` },
      { label: 'Tanggal', render: (r) => `${tanggal(r.tanggalMulai)}${r.tanggalSelesai ? ` – ${tanggal(r.tanggalSelesai)}` : ''}` },
      { label: 'Pemeriksa', render: (r) => r.pemeriksa },
      { label: 'Diperiksa', cls: 'num', render: (r) => `${r.ringkasan.total - r.ringkasan.belum} / ${r.ringkasan.total}` },
      { label: 'Selisih', cls: 'num', render: (r) => r.ringkasan.tidak_ditemukan + r.ringkasan.rusak + r.ringkasan.perlu_verifikasi },
      { label: 'Status', render: (r) => r.status === 'berjalan' ? tone('info', 'Berjalan') : tone('ok', 'Selesai') },
    ],
    emptyText: 'Belum ada sesi stock opname',
  });
  $('#add', main).addEventListener('click', async () => {
    const r = await formDialog({
      title: 'Mulai stock opname', intro: 'Sistem membuat daftar seluruh eksemplar (kecuali yang sudah dihapus) saat sesi dimulai.',
      fields: [
        { name: 'nama', label: 'Nama sesi', req: true, default: `Stock opname ${new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}` },
        { name: 'lokasiRak', label: 'Batasi ke rak (opsional)', placeholder: 'mis. A — semua rak berawalan A', hint: 'Kosongkan untuk seluruh koleksi' },
        { name: 'pemeriksa', label: 'Pemeriksa', placeholder: 'Nama petugas/tim' },
      ],
      onSubmit: (v, o) => save('opname.create', v, o.requestId),
    });
    if (r) location.hash = `#/modul/stock-opname/${r.item.opnameId}`;
  });
}

async function renderOpnameDetail(main, id) {
  let filter = 'belum';
  let q = '';
  const first = await api('opname.get', { opnameId: id, hasil: filter });
  const h = first.item;
  const running = h.status === 'berjalan';
  document.title = `${h.nama} — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: html`<a href="#/modul/stock-opname">Stock Opname</a>`, title: html`${h.nama} ${running ? tone('info', 'Berjalan') : tone('ok', 'Selesai')}`,
      subtitle: `Mulai ${tanggal(h.tanggalMulai)}${h.tanggalSelesai ? ` · selesai ${tanggal(h.tanggalSelesai)}` : ''} · pemeriksa ${h.pemeriksa || '-'}`,
      actions: html`<button class="btn" id="csv">Unduh Excel</button><button class="btn" id="print">Cetak laporan selisih</button>${running ? html`<button class="btn btn-primary" id="finish">Selesaikan sesi</button>` : html`<button class="btn btn-primary" id="adjust">Sesuaikan inventaris</button>`}` })}
    ${running ? html`<div class="fbar"><label class="scan grow"><b>PINDAI</b><input id="code" placeholder="Pindai barcode / ketik nomor induk, lalu Enter" autocomplete="off" aria-label="Kode eksemplar">${tombolKamera('opname')}</label>
      <select id="kf" aria-label="Kondisi fisik">${KONDISI.map(([v, l]) => html`<option value="${v}">Kondisi: ${l}</option>`)}</select></div><div id="msg"></div>` : ''}
    <section class="stats" id="stats"></section>
    <nav class="tabs" id="tabs"></nav>
    <div class="fbar mt"><input type="search" id="q" class="fbar-search" placeholder="Cari nomor induk / judul…" aria-label="Cari"></div>
    <section class="card card-flush"><div id="rows"></div></section></div>`);
  const TABS = [['belum', 'Belum diperiksa'], ['selisih', 'Selisih'], ['sesuai', 'Sesuai'], ['', 'Semua']];
  async function load(data) {
    const g = data || await api('opname.get', { opnameId: id, hasil: filter, q });
    const c = g.ringkasan;
    mount($('#stats', main), html`
      <div class="stat"><div class="stat-value">${c.total - c.belum} / ${c.total}</div><div class="stat-label">Diperiksa</div></div>
      <div class="stat"><div class="stat-value">${c.sesuai}</div><div class="stat-label">Sesuai</div></div>
      <div class="stat"><div class="stat-value text-danger">${c.tidak_ditemukan}</div><div class="stat-label">Tidak ditemukan</div></div>
      <div class="stat"><div class="stat-value">${c.rusak + c.perlu_verifikasi}</div><div class="stat-label">Rusak / perlu verifikasi</div></div>`);
    mount($('#tabs', main), html`${TABS.map(([v, l]) => html`<button type="button" class="${v === filter ? 'is-active' : ''}" data-f="${v}">${l}</button>`)}`);
    $all('[data-f]', main).forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; load(); }));
    mount($('#rows', main), g.items.length ? html`<div class="table-wrap"><table class="table"><thead><tr>${!running ? html`<th><span class="sr-only">Pilih</span></th>` : ''}<th>Nomor induk</th><th>Judul</th><th>Status sistem</th><th>Hasil</th><th>Kondisi fisik</th><th>Catatan</th>${running ? html`<th><span class="sr-only">Aksi</span></th>` : ''}</tr></thead>
      <tbody>${g.items.map((d) => html`<tr>
        ${!running ? html`<td>${(d.hasil === 'tidak_ditemukan' || d.hasil === 'rusak') && !d.penyesuaianDilakukan ? html`<input type="checkbox" name="adj" value="${d.detailId}" aria-label="Pilih">` : ''}</td>` : ''}
        <td>${d.nomorIndukSnapshot}</td><td>${d.judulSnapshot}</td><td>${d.statusSistem}</td>
        <td>${tone(...HASIL[d.hasil || ''])}${d.penyesuaianDilakukan ? html` ${tone('muted', 'disesuaikan')}` : ''}</td><td>${d.kondisiFisik || '—'}</td><td class="small">${d.catatan || ''}</td>
        ${running ? html`<td class="row-actions"><select data-mark="${d.detailId}" aria-label="Ubah hasil"><option value="">Tandai…</option>${Object.entries(HASIL).filter(([k]) => k).map(([k, [, l]]) => html`<option value="${k}">${l}</option>`)}</select></td>` : ''}</tr>`)}</tbody></table></div>
      ${g.totalFilter > g.items.length ? html`<p class="pad small muted">Menampilkan ${g.items.length} dari ${g.totalFilter}. Gunakan pencarian untuk mempersempit.</p>` : ''}`
      : html`<p class="pad muted">Tidak ada baris pada tab ini.</p>`);
    $all('[data-mark]', main).forEach((s) => s.addEventListener('change', async () => {
      if (!s.value) return;
      try { await save('opname.mark', { opnameId: id, detailId: s.dataset.mark, hasil: s.value }); load(); } catch (ex) { toast(ex.message, 'error'); }
    }));
  }
  let t;
  $('#q', main).addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value.trim(); load(); }, 300); });
  if (running) {
    const code = $('#code', main);
    code.focus();
    code.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || !code.value.trim()) return;
      e.preventDefault();
      try {
        const r = await api('opname.scan', { opnameId: id, code: code.value.trim(), kondisiFisik: $('#kf', main).value });
        mount($('#msg', main), r.terdaftar
          ? html`<div class="alert alert-${r.hasil === 'sesuai' ? 'success' : 'warn'}">${r.nomorInduk} · ${r.judul} — ${HASIL[r.hasil][1]}${r.catatan ? ` (${r.catatan})` : ''}${r.sudahDipindai ? ' · sudah pernah dipindai' : ''}</div>`
          : html`<div class="alert alert-warn">${r.pesan}</div>`);
        code.value = '';
        load();
      } catch (ex) { mount($('#msg', main), html`<div class="alert alert-error">${ex.message}</div>`); code.select(); }
    });
    $('#finish', main).addEventListener('click', async () => {
      const g = await api('opname.get', { opnameId: id, hasil: 'belum' });
      if (!(await dialog({ title: 'Selesaikan sesi?', body: html`<p>${g.ringkasan.belum} eksemplar belum dipindai. Yang tercatat <b>tersedia</b> akan ditandai <b>tidak ditemukan</b>; yang sedang dipinjam/di kelas dianggap sesuai.</p><p class="muted">Status eksemplar belum berubah — penyesuaian dilakukan terpisah dengan alasan.</p>`, confirmText: 'Selesaikan' }))) return;
      try { await save('opname.finish', { opnameId: id }); renderOpnameDetail(main, id); } catch (ex) { toast(ex.message, 'error'); }
    });
  } else {
    $('#adjust', main).addEventListener('click', async () => {
      const ids = $all('[name=adj]:checked', main).map((c) => c.value);
      if (!ids.length) { filter = 'selisih'; await load(); toast('Centang baris "tidak ditemukan"/"rusak" yang akan disesuaikan.', 'info'); return; }
      const v = await askAlasan(`Sesuaikan ${ids.length} eksemplar?`, 'Alasan penyesuaian');
      if (!v) return;
      try { const r = await save('opname.adjust', { opnameId: id, detailIds: ids, alasan: v.alasan }); toast(`${r.disesuaikan} eksemplar disesuaikan (hilang/rusak).`, 'success'); load(); } catch (ex) { toast(ex.message, 'error'); }
    });
  }
  const all = async (hasil) => (await api('opname.get', { opnameId: id, hasil })).items;
  $('#csv', main).addEventListener('click', async () => {
    const rows = await all('');
    downloadCsv(`stock-opname-${h.tanggalMulai}.csv`, [['Nomor induk', 'Judul', 'Status sistem', 'Hasil', 'Kondisi fisik', 'Catatan', 'Diperiksa oleh', 'Disesuaikan'],
      ...rows.map((d) => [d.nomorIndukSnapshot, d.judulSnapshot, d.statusSistem, d.hasil, d.kondisiFisik, d.catatan, d.diperiksaOleh, d.penyesuaianDilakukan ? 'ya' : ''])]);
  });
  $('#print', main).addEventListener('click', async () => {
    const rows = await all('selisih');
    const s = store.getSchool() || {};
    printReceipt(html`<div class="doc letter"><div class="kop"><b>${(s.namaSekolah || '').toUpperCase()}</b><br>${s.namaPerpustakaan || 'Perpustakaan'}</div>
      <h2 class="center">LAPORAN SELISIH STOCK OPNAME</h2><p class="center">${h.nama} · ${tanggal(h.tanggalMulai)}${h.tanggalSelesai ? ` s.d. ${tanggal(h.tanggalSelesai)}` : ''}</p>
      <table class="doc-table"><thead><tr><th>No</th><th>Nomor induk</th><th>Judul</th><th>Status sistem</th><th>Hasil</th><th>Keterangan</th></tr></thead>
      <tbody>${rows.map((d, i) => html`<tr><td>${i + 1}</td><td>${d.nomorIndukSnapshot}</td><td>${d.judulSnapshot}</td><td>${d.statusSistem}</td><td>${HASIL[d.hasil || ''][1]}</td><td>${d.catatan || ''}${d.penyesuaianDilakukan ? ` · disesuaikan: ${d.alasanPenyesuaian}` : ''}</td></tr>`)}</tbody></table>
      <div class="sign">Pemeriksa,<br><br><br><br><b>${h.pemeriksa || '................................'}</b></div></div>`);
  });
  load(first);
}

// =============================================================== Kondisi & perawatan
export function renderConditions(main) {
  document.title = `Kondisi & Perawatan — ${CONFIG.APP_NAME}`;
  let tab = 'perawatan';
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Inventaris dan Pengadaan', title: 'Kondisi & Perawatan', subtitle: 'Perbaikan, penjilidan, fumigasi, dan perawatan lain beserta riwayat perubahan kondisi setiap eksemplar.',
      actions: html`<button class="btn btn-primary" id="add">+ Catat perawatan</button>` })}
    <div id="remind"></div>
    <nav class="tabs"><button type="button" class="is-active" data-t="perawatan">Perawatan</button><button type="button" data-t="riwayat">Riwayat kondisi</button></nav>
    <div id="body" class="mt"></div></div>`);
  let list;
  const show = () => {
    $all('[data-t]', main).forEach((b) => b.classList.toggle('is-active', b.dataset.t === tab));
    if (tab === 'riwayat') {
      list = createListView($('#body', main), {
        action: 'conditions.history', searchPlaceholder: 'Cari nomor induk, judul, alasan…',
        filters: [{ name: 'sumber', label: 'Sumber', value: '', options: [{ value: '', label: 'Semua sumber' }, ...['manual', 'pengembalian', 'pinjam_kelas', 'stock_opname', 'perawatan', 'kehilangan', 'penghapusan'].map((v) => ({ value: v, label: v.replace('_', ' ') }))] }],
        columns: [
          { label: 'Waktu', render: (r) => formatDateTime(r.createdAt) },
          { label: 'Eksemplar', render: (r) => html`<b>${r.nomorInduk}</b><br><span class="muted small">${r.judul}</span>` },
          { label: 'Kondisi', render: (r) => r.kondisiLama === r.kondisiBaru ? r.kondisiBaru : `${r.kondisiLama} → ${r.kondisiBaru}` },
          { label: 'Status', render: (r) => r.statusLama === r.statusBaru ? r.statusBaru : `${r.statusLama} → ${r.statusBaru}` },
          { label: 'Alasan', render: (r) => html`${r.alasan}<br><span class="muted small">${r.sumber}</span>` },
        ],
        emptyText: 'Belum ada perubahan kondisi',
      });
      mount($('#remind', main), '');
      return;
    }
    list = createListView($('#body', main), {
      action: 'maintenance.list', searchPlaceholder: 'Cari nomor induk, judul, rak…',
      filters: [{ name: 'status', label: 'Status', value: '', options: [{ value: '', label: 'Semua' }, { value: 'proses', label: 'Dalam perbaikan' }, { value: 'selesai', label: 'Selesai' }] }],
      columns: [
        { label: 'Tanggal', render: (r) => tanggal(r.tanggal) },
        { label: 'Tindakan', render: (r) => html`<b>${jenisLabel(r.jenisTindakan)}</b>${r.uraian ? html`<br><span class="muted small">${r.uraian}</span>` : ''}` },
        { label: 'Sasaran', render: (r) => r.nomorInduk ? html`${r.nomorInduk}<br><span class="muted small">${r.judul}</span>` : r.lokasi },
        { label: 'Biaya', cls: 'num', render: (r) => r.biaya === '' ? '—' : rupiah(r.biaya) },
        { label: 'Jadwal berikut', render: (r) => r.jadwalBerikut ? tanggal(r.jadwalBerikut) : '—' },
        { label: 'Status', render: (r) => r.status === 'proses' ? tone('warn', 'Dalam perbaikan') : tone('ok', 'Selesai') },
      ],
      rowActions: (r) => r.status === 'proses' ? html`<button class="btn btn-small" data-done="${r.perawatanId}">Selesai</button>` : '',
      bindActions: (root, items) => $all('[data-done]', root).forEach((b) => b.addEventListener('click', async () => {
        const v = await formDialog({ title: 'Perbaikan selesai', fields: [{ name: 'kondisi', label: 'Kondisi setelah perbaikan', type: 'select', placeholderOption: false, options: KONDISI.map(([value, label]) => ({ value, label })) }],
          onSubmit: (x, o) => save('maintenance.complete', { perawatanId: b.dataset.done, ...x }, o.requestId) });
        if (v) { toast('Eksemplar kembali tersedia.', 'success'); list.reload(); }
      })),
      emptyText: 'Belum ada catatan perawatan',
    });
    api('maintenance.list', { pageSize: 1 }).then((r) => mount($('#remind', main), r.pengingat.length
      ? html`<div class="alert alert-warn"><b>Jadwal perawatan berkala:</b> ${r.pengingat.map((p, i) => html`${i ? ' · ' : ''}${jenisLabel(p.jenisTindakan)} ${p.lokasi} — ${tanggal(p.jadwal)}${p.terlewat ? ' (terlewat)' : ''}`)}</div>` : ''));
  };
  $all('[data-t]', main).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.t; show(); }));
  $('#add', main).addEventListener('click', async () => {
    const r = await formDialog({
      title: 'Catat perawatan', wide: true,
      intro: 'Perbaikan/penjilidan ulang satu eksemplar membuat statusnya "dalam perbaikan" (tidak bisa dipinjam) sampai ditandai selesai.',
      fields: [
        { name: 'jenisTindakan', label: 'Tindakan', type: 'select', req: true, options: JENIS_PRW.map(([value, label]) => ({ value, label })) },
        { name: 'tanggal', label: 'Tanggal', type: 'date', default: new Date().toISOString().slice(0, 10) },
        { name: 'code', label: 'Eksemplar (nomor induk/barcode)', placeholder: 'kosongkan bila untuk rak/ruang' },
        { name: 'lokasi', label: 'Rak / ruang', placeholder: 'mis. Ruang baca, rak A' },
        { name: 'biaya', label: 'Biaya (Rp)', type: 'number', min: 0, hint: 'Opsional' },
        { name: 'jadwalBerikut', label: 'Jadwal berikutnya', type: 'date', hint: 'Untuk pengingat berkala, mis. fumigasi tahunan' },
        { name: 'uraian', label: 'Uraian', type: 'textarea', full: true },
      ],
      onSubmit: (v, o) => save('maintenance.create', v, o.requestId),
    });
    if (r) { toast('Perawatan dicatat.', 'success'); tab = 'perawatan'; show(); }
  });
  show();
}

// =============================================================== Buku hilang/rusak
export function renderLosses(main) {
  document.title = `Buku Hilang/Rusak — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Transaksi', title: 'Buku Hilang/Rusak', subtitle: 'Buku pinjaman yang dilaporkan hilang atau rusak berat oleh peminjam. Kewajiban yang belum diselesaikan menahan surat bebas pustaka.',
      actions: html`<button class="btn btn-primary" id="add">+ Laporkan</button>` })}
    <div id="list"></div></div>`);
  const PNY = [{ value: 'ganti_buku', label: 'Ganti buku (judul sama)' }, { value: 'ganti_uang', label: 'Ganti uang' }, { value: 'dibebaskan', label: 'Dibebaskan' }];
  const list = createListView($('#list', main), {
    action: 'losses.list', searchPlaceholder: 'Cari nama, judul, nomor induk…',
    filters: [{ name: 'status', label: 'Status', value: 'belum', options: [{ value: 'belum', label: 'Belum diselesaikan' }, { value: 'selesai', label: 'Selesai' }, { value: '', label: 'Semua' }] }],
    columns: [
      { label: 'Tanggal', render: (r) => tanggal(r.tanggal) },
      { label: 'Peminjam', render: (r) => html`<b>${r.namaSnapshot}</b>` },
      { label: 'Buku', render: (r) => html`${r.nomorIndukSnapshot}<br><span class="muted small">${r.judulSnapshot}</span>` },
      { label: 'Jenis', render: (r) => tone(r.jenis === 'hilang' ? 'danger' : 'warn', r.jenis) },
      { label: 'Penyelesaian', render: (r) => r.status === 'belum' ? tone('danger', 'Belum') : html`${tone('ok', (PNY.find((p) => p.value === r.penyelesaian) || {}).label || r.penyelesaian)}${r.nominal ? html`<br>${rupiah(r.nominal)}` : ''}` },
    ],
    rowActions: (r) => r.status === 'belum' ? html`<button class="btn btn-small" data-s="${r.kehilanganId}">Selesaikan</button>` : '',
    bindActions: (root) => $all('[data-s]', root).forEach((b) => b.addEventListener('click', async () => {
      const v = await formDialog({
        title: 'Selesaikan kewajiban', intro: 'Ganti buku: eksemplar baru dibuat otomatis untuk judul yang sama.',
        fields: [{ name: 'penyelesaian', label: 'Penyelesaian', type: 'select', req: true, options: PNY }, { name: 'nominal', label: 'Nominal (Rp) — bila ganti uang', type: 'number', min: 0 },
          { name: 'catatan', label: 'Catatan / alasan pembebasan', full: true }],
        onSubmit: (x, o) => save('losses.settle', { kehilanganId: b.dataset.s, ...x }, o.requestId),
      });
      if (v) { toast(v.pengganti ? `Eksemplar pengganti ${v.pengganti.nomorInduk} ditambahkan.` : 'Kewajiban diselesaikan.', 'success'); list.reload(); }
    })),
    emptyText: 'Tidak ada laporan buku hilang/rusak',
  });
  $('#add', main).addEventListener('click', async () => {
    const f = await formDialog({ title: 'Laporkan buku hilang/rusak', fields: [{ name: 'code', label: 'Nomor induk / barcode buku yang dipinjam', req: true, full: true }], submitText: 'Cari', onSubmit: (v) => api('returns.lookup', { code: v.code }) });
    if (!f) return;
    const it = f.detail.find((d) => d.detailId === f.focusDetailId) || f.detail.find((d) => d.status === 'dipinjam');
    const r = await formDialog({
      title: `${it.nomorIndukSnapshot} · ${it.judulSnapshot}`, intro: `Dipinjam oleh ${f.anggota.nama} (${f.anggota.kelas || '-'}) · ${f.pinjaman.nomorTransaksi}`,
      fields: [{ name: 'jenis', label: 'Jenis', type: 'select', placeholderOption: false, options: [{ value: 'hilang', label: 'Hilang' }, { value: 'rusak', label: 'Rusak berat (tidak layak pakai)' }] },
        { name: 'catatan', label: 'Keterangan', full: true }],
      submitText: 'Laporkan', danger: true,
      onSubmit: (v, o) => save('losses.create', { detailId: it.detailId, ...v }, o.requestId),
    });
    if (r) { toast('Dilaporkan. Pinjaman buku ini ditutup.', 'success'); list.reload(); }
  });
}

// =============================================================== Usulan penghapusan
export function renderDeletions(main) {
  document.title = `Usulan Penghapusan — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Inventaris dan Pengadaan', title: 'Usulan Penghapusan', subtitle: 'Aplikasi hanya mencatat usulan. Penghapusan final dilakukan setelah ada persetujuan resmi sekolah/instansi (SK atau berita acara).',
      actions: html`<button class="btn" id="print">Cetak daftar usulan</button><button class="btn btn-primary" id="add">+ Usulkan</button>` })}
    <div id="list"></div></div>`);
  const ST = { diusulkan: ['info', 'Diusulkan'], disetujui: ['ok', 'Dihapus'], ditolak: ['muted', 'Ditolak'] };
  const list = createListView($('#list', main), {
    action: 'deletions.list', searchPlaceholder: 'Cari nomor induk, judul, nomor SK…',
    filters: [{ name: 'status', label: 'Status', value: 'diusulkan', options: [{ value: 'diusulkan', label: 'Diusulkan' }, { value: 'disetujui', label: 'Disetujui (dihapus)' }, { value: 'ditolak', label: 'Ditolak' }, { value: '', label: 'Semua' }] }],
    columns: [
      { label: '', render: (r) => r.status === 'diusulkan' ? html`<input type="checkbox" name="pick" value="${r.penghapusanId}" aria-label="Pilih">` : '' },
      { label: 'Eksemplar', render: (r) => html`<b>${r.nomorInduk}</b><br><span class="muted small">${r.judul}</span>` },
      { label: 'Kondisi', render: (r) => r.statusEksemplar },
      { label: 'Perolehan', render: (r) => html`${tanggal(r.tanggalPerolehan)}${r.hargaPerolehan ? html`<br><span class="small">${rupiah(r.hargaPerolehan)}</span>` : ''}` },
      { label: 'Alasan', render: (r) => html`${r.alasan}<br><span class="muted small">diusulkan ${tanggal(r.tanggalUsulan)}</span>` },
      { label: 'Keputusan', render: (r) => html`${tone(...ST[r.status])}${r.nomorDokumenPersetujuan ? html`<br><span class="small">${r.nomorDokumenPersetujuan} · ${tanggal(r.tanggalKeputusan)}</span>` : ''}` },
    ],
    emptyText: 'Tidak ada usulan pada status ini',
  });
  const bar = document.createElement('div');
  bar.className = 'page-actions mt';
  bar.innerHTML = String(html`<button class="btn" data-k="ditolak">Tandai ditolak</button><button class="btn btn-danger" data-k="disetujui">Catat persetujuan & hapus</button>`);
  $('#list', main).after(bar);
  $all('[data-k]', bar).forEach((b) => b.addEventListener('click', async () => {
    const ids = $all('[name=pick]:checked', main).map((c) => c.value);
    if (!ids.length) { toast('Centang usulan terlebih dahulu.', 'info'); return; }
    const setuju = b.dataset.k === 'disetujui';
    const v = await formDialog({
      title: setuju ? `Catat persetujuan penghapusan ${ids.length} eksemplar` : `Tolak ${ids.length} usulan`, danger: setuju,
      intro: setuju ? 'Eksemplar akan berstatus "dihapus" dan tidak tampil di koleksi. Riwayatnya tetap tersimpan.' : '',
      fields: [{ name: 'nomorDokumenPersetujuan', label: 'Nomor SK / berita acara', req: setuju }, { name: 'tanggalKeputusan', label: 'Tanggal keputusan', type: 'date', default: new Date().toISOString().slice(0, 10) }],
      submitText: setuju ? 'Hapus dari koleksi' : 'Tolak',
      onSubmit: (x, o) => save('deletions.decide', { penghapusanIds: ids, keputusan: b.dataset.k, ...x }, o.requestId),
    });
    if (v) { toast(`${v.jumlah} usulan ${b.dataset.k}.`, 'success'); list.reload(); }
  }));
  $('#add', main).addEventListener('click', async () => {
    const c = await api('deletions.candidates');
    if (!c.items.length) { toast('Tidak ada eksemplar berstatus rusak/hilang yang belum diusulkan.', 'info'); return; }
    const d = document.createElement('dialog');
    d.className = 'dialog dialog-wide';
    d.innerHTML = String(html`<form novalidate><h2 class="dialog-title">Usulkan penghapusan</h2><p class="muted small">Eksemplar berstatus rusak/hilang yang belum diusulkan.</p>
      <div class="form-alert alert alert-error" hidden></div>
      <div class="table-wrap"><table class="table"><thead><tr><th><input type="checkbox" id="all" aria-label="Pilih semua"></th><th>Nomor induk</th><th>Judul</th><th>Status</th></tr></thead>
      <tbody>${c.items.map((e) => html`<tr><td><input type="checkbox" name="e" value="${e.eksemplarId}" aria-label="Pilih"></td><td>${e.nomorInduk}</td><td>${e.judul}</td><td>${e.status}</td></tr>`)}</tbody></table></div>
      <label class="field mt"><span>Alasan <em class="req">*</em></span><input name="alasan" required placeholder="mis. Rusak berat tidak dapat diperbaiki; hilang hasil stock opname"></label>
      <div class="dialog-actions"><button type="button" class="btn btn-ghost" data-cancel>Batal</button><button type="submit" class="btn btn-primary">Usulkan</button></div></form>`);
    document.body.appendChild(d);
    $('#all', d).addEventListener('change', (e) => $all('[name=e]', d).forEach((x) => { x.checked = e.target.checked; }));
    $('[data-cancel]', d).addEventListener('click', () => d.close());
    d.addEventListener('close', () => d.remove());
    const requestId = crypto.randomUUID();
    $('form', d).addEventListener('submit', (e) => {
      e.preventDefault();
      withBusy($('[type=submit]', d), async () => {
        try {
          const r = await save('deletions.propose', { eksemplarIds: $all('[name=e]:checked', d).map((x) => x.value), alasan: e.target.elements.alasan.value.trim() }, requestId);
          d.close(); toast(`${r.jumlah} eksemplar diusulkan.`, 'success'); list.reload();
        } catch (ex) { const a = $('.form-alert', d); a.textContent = ex.message; a.hidden = false; }
      });
    });
    d.showModal();
  });
  $('#print', main).addEventListener('click', async () => {
    const r = await api('deletions.list', { filters: { status: 'diusulkan' }, pageSize: 1000 });
    const s = store.getSchool() || {};
    printReceipt(html`<div class="doc letter"><div class="kop"><b>${(s.namaSekolah || '').toUpperCase()}</b><br>${s.namaPerpustakaan || 'Perpustakaan'}</div>
      <h2 class="center">DAFTAR USULAN PENGHAPUSAN KOLEKSI</h2><p class="center">Per ${tanggal(new Date().toISOString())} · ${r.total} eksemplar</p>
      <table class="doc-table"><thead><tr><th>No</th><th>Nomor induk</th><th>Judul</th><th>Kondisi</th><th>Tgl perolehan</th><th>Harga</th><th>Alasan</th></tr></thead>
      <tbody>${r.items.map((x, i) => html`<tr><td>${i + 1}</td><td>${x.nomorInduk}</td><td>${x.judul}</td><td>${x.statusEksemplar}</td><td>${tanggal(x.tanggalPerolehan)}</td><td>${x.hargaPerolehan ? rupiah(x.hargaPerolehan) : '-'}</td><td>${x.alasan}</td></tr>`)}</tbody></table>
      <p>Daftar ini merupakan usulan dan memerlukan persetujuan sesuai prosedur resmi sekolah/instansi.</p>
      <div class="sign">${s.kabupatenKota || ''}, ${tanggal(new Date().toISOString())}<br>Kepala Perpustakaan,<br><br><br><br><b>${s.kepalaPerpustakaan || '................................'}</b></div></div>`);
  });
}
