// Tahap 2C — terbitan berseri, laporan inventaris, laporan pelayanan.
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { html, mount, $, $all, toast } from '../ui.js';
import { pageHead, createListView, formDialog, save, tanggal, rupiah, downloadCsv, applyBars } from '../components.js';
import { printReceipt } from '../print.js';

const tone = (t, text) => html`<span class="pill pill-${t}">${text}</span>`;
const FREK = [['harian', 'Harian'], ['mingguan', 'Mingguan'], ['dwimingguan', 'Dua mingguan'], ['bulanan', 'Bulanan'], ['dwibulanan', 'Dua bulanan'], ['triwulanan', 'Triwulanan'], ['semesteran', 'Semesteran'], ['tahunan', 'Tahunan'], ['tidak_tentu', 'Tidak tentu']];
const frekLabel = (v) => (FREK.find((f) => f[0] === v) || [v, v])[1];
const today = () => new Date().toISOString().slice(0, 10);
const angka = (n) => Number(n || 0).toLocaleString('id-ID');

// =============================================================== Terbitan berseri
export async function renderSerials(main, { path }) {
  const id = decodeURIComponent(path.split('/')[3] || '');
  if (id) return renderSerialDetail(main, id);
  document.title = `Terbitan Berseri — ${CONFIG.APP_NAME}`;
  const opts = await api('master.options');
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Data Master', title: 'Terbitan Berseri', subtitle: 'Majalah, koran, buletin, dan jurnal. Catat kedatangan per edisi; edisi yang terlambat datang ditandai otomatis menurut frekuensi terbit.',
      actions: html`<button class="btn btn-primary" id="add">+ Judul berseri</button>` })}
    <div id="list"></div></div>`);
  const fields = serialFields(opts);
  const list = createListView($('#list', main), {
    action: 'serials.list', searchPlaceholder: 'Cari judul, penerbit, ISSN…',
    filters: [{ name: 'status', label: 'Status', value: 'aktif', options: [{ value: 'aktif', label: 'Aktif' }, { value: 'berhenti', label: 'Berhenti' }, { value: 'semua', label: 'Semua' }] }],
    columns: [
      { label: 'Judul', render: (r) => html`<a href="#/modul/berseri/${r.berseriId}"><b>${r.judul}</b></a><br><span class="muted small">${r.penerbit || ''}${r.issn ? ` · ISSN ${r.issn}` : ''}</span>` },
      { label: 'Frekuensi', render: (r) => frekLabel(r.frekuensi) },
      { label: 'Edisi terakhir', render: (r) => r.edisiTerakhir ? html`${r.edisiTerakhir.volume ? `Vol. ${r.edisiTerakhir.volume} ` : ''}No. ${r.edisiTerakhir.nomor}<br><span class="muted small">${tanggal(r.edisiTerakhir.tanggalTerbit || r.edisiTerakhir.tanggalTerima)}</span>` : '—' },
      { label: 'Perkiraan berikut', render: (r) => r.perkiraanBerikut ? html`${tanggal(r.perkiraanBerikut)} ${r.terlambat ? tone('danger', 'terlambat') : ''}` : '—' },
      { label: 'Edisi', cls: 'num', render: (r) => r.jumlahEdisi },
      { label: 'Layanan', render: (r) => r.bolehDipinjam ? 'Boleh dipinjam' : 'Baca di tempat' },
    ],
    emptyText: 'Belum ada terbitan berseri',
  });
  $('#add', main).addEventListener('click', async () => {
    if (await formDialog({ title: 'Judul berseri', fields, wide: true, onSubmit: (v, o) => save('serials.create', v, o.requestId) })) list.reload();
  });
}

function serialFields(opts) {
  return [
    { name: 'judul', label: 'Judul', req: true, full: true },
    { name: 'penerbit', label: 'Penerbit' },
    { name: 'issn', label: 'ISSN', placeholder: '1234-567X' },
    { name: 'frekuensi', label: 'Frekuensi terbit', type: 'select', req: true, options: FREK.map(([value, label]) => ({ value, label })) },
    { name: 'sumber', label: 'Sumber', placeholder: 'Langganan, hibah, …' },
    { name: 'kategoriId', label: 'Kategori (DDC)', type: 'select', options: opts.kategori, hint: 'Wajib bila edisi akan dijadikan eksemplar' },
    { name: 'bolehDipinjam', label: 'Layanan', type: 'select', placeholderOption: false, options: [{ value: 'true', label: 'Boleh dipinjam' }, { value: 'false', label: 'Baca di tempat saja' }], default: 'false' },
    { name: 'status', label: 'Status', type: 'select', placeholderOption: false, options: [{ value: 'aktif', label: 'Aktif' }, { value: 'berhenti', label: 'Berhenti berlangganan' }], default: 'aktif' },
    { name: 'catatan', label: 'Catatan', full: true },
  ];
}

async function renderSerialDetail(main, id) {
  const [g, opts] = await Promise.all([api('serials.issues', { berseriId: id }), api('master.options')]);
  const s = g.item;
  document.title = `${s.judul} — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: html`<a href="#/modul/berseri">Terbitan Berseri</a>`, title: s.judul,
      subtitle: `${frekLabel(s.frekuensi)}${s.penerbit ? ` · ${s.penerbit}` : ''}${s.issn ? ` · ISSN ${s.issn}` : ''} · ${s.bolehDipinjam ? 'boleh dipinjam' : 'baca di tempat'}`,
      actions: html`<button class="btn" id="edit">Ubah</button><button class="btn" id="miss">Catat edisi tidak datang</button><button class="btn btn-primary" id="recv">+ Edisi diterima</button>` })}
    ${s.terlambat ? html`<div class="alert alert-warn">Edisi berikutnya diperkirakan terbit ${tanggal(s.perkiraanBerikut)} dan belum tercatat diterima.</div>` : ''}
    <section class="card card-flush"><div class="table-wrap"><table class="table"><thead><tr><th>Volume</th><th>Nomor</th><th>Tgl terbit</th><th>Tgl terima</th><th>Status</th><th>Eksemplar</th><th>Catatan</th></tr></thead>
      <tbody>${g.items.length ? g.items.map((e) => html`<tr><td>${e.volume || '—'}</td><td><b>${e.nomor}</b></td><td>${tanggal(e.tanggalTerbit)}</td><td>${tanggal(e.tanggalTerima)}</td>
        <td>${e.status === 'diterima' ? tone('ok', 'Diterima') : tone('danger', 'Tidak datang')}</td><td>${e.nomorInduk ? html`${e.nomorInduk} <span class="muted small">${e.statusEksemplar}</span>` : '—'}</td><td class="small">${e.catatan || ''}</td></tr>`)
        : html`<tr><td colspan="7" class="muted">Belum ada edisi.</td></tr>`}</tbody></table></div></section></div>`);
  const reload = () => renderSerialDetail(main, id);
  $('#edit', main).addEventListener('click', async () => {
    if (await formDialog({ title: 'Ubah judul berseri', wide: true, fields: serialFields(opts), values: { ...s, bolehDipinjam: String(!!s.bolehDipinjam) }, onSubmit: (v, o) => save('serials.update', { ...v, berseriId: id }, o.requestId) })) reload();
  });
  $('#recv', main).addEventListener('click', async () => {
    const r = await formDialog({
      title: 'Edisi diterima',
      fields: [
        { name: 'volume', label: 'Volume / tahun ke-' }, { name: 'nomor', label: 'Nomor / edisi', req: true },
        { name: 'tanggalTerbit', label: 'Tanggal terbit', type: 'date' }, { name: 'tanggalTerima', label: 'Tanggal terima', type: 'date', default: today() },
        { name: 'jadikanEksemplar', label: 'Jadikan eksemplar (punya nomor induk & barcode)', type: 'select', placeholderOption: false, options: [{ value: 'true', label: 'Ya' }, { value: '', label: 'Tidak' }], default: 'true' },
        { name: 'lokasiRak', label: 'Lokasi rak', placeholder: 'Rak majalah' }, { name: 'catatan', label: 'Catatan', full: true },
      ],
      onSubmit: (v, o) => save('serials.receive', { ...v, berseriId: id, jadikanEksemplar: v.jadikanEksemplar === 'true' }, o.requestId),
    });
    if (r) { toast(r.eksemplar ? `Edisi dicatat sebagai ${r.eksemplar.nomorInduk}.` : 'Edisi dicatat.', 'success'); reload(); }
  });
  $('#miss', main).addEventListener('click', async () => {
    if (await formDialog({ title: 'Edisi tidak datang', fields: [{ name: 'volume', label: 'Volume' }, { name: 'nomor', label: 'Nomor / edisi', req: true }, { name: 'tanggalTerbit', label: 'Seharusnya terbit', type: 'date' }, { name: 'catatan', label: 'Catatan (mis. sudah diklaim ke agen)', full: true }],
      onSubmit: (v, o) => save('serials.missing', { ...v, berseriId: id }, o.requestId) })) reload();
  });
}

// =============================================================== Bantuan laporan
function rangeBar(main, onChange) {
  const y = new Date().getFullYear();
  const presets = [['tahun', `Tahun ${y}`, `${y}-01-01`, today()], ['sem', 'Semester ini', new Date().getMonth() >= 6 ? `${y}-07-01` : `${y}-01-01`, today()],
    ['bulan', 'Bulan ini', today().slice(0, 8) + '01', today()], ['tp', `TP ${y - (new Date().getMonth() < 6 ? 1 : 0)}/${y + (new Date().getMonth() < 6 ? 0 : 1)}`, `${y - (new Date().getMonth() < 6 ? 1 : 0)}-07-01`, today()]];
  mount($('#range', main), html`<div class="fbar">${presets.map(([k, l]) => html`<button type="button" class="btn btn-small" data-p="${k}">${l}</button>`)}
    <input type="date" id="dari" aria-label="Dari"> <span class="muted">s.d.</span> <input type="date" id="sampai" aria-label="Sampai"> <button class="btn btn-small" id="go">Tampilkan</button></div>`);
  const set = (d, s) => { $('#dari', main).value = d; $('#sampai', main).value = s; onChange(d, s); };
  $all('[data-p]', main).forEach((b) => b.addEventListener('click', () => { const p = presets.find((x) => x[0] === b.dataset.p); set(p[2], p[3]); }));
  $('#go', main).addEventListener('click', () => onChange($('#dari', main).value, $('#sampai', main).value));
  set(presets[0][2], presets[0][3]);
}
const bars = (rows, total) => html`${rows.map((r) => html`<div class="hbar"><span title="${r.label}">${r.label}</span><div><i class="c-blue" data-w="${total ? Math.round((r.jumlah / total) * 100) : 0}"></i></div><b>${angka(r.jumlah)}</b></div>`)}`;
const kop = (title, dari, sampai) => { const s = store.getSchool() || {}; return html`<div class="kop"><b>${(s.namaSekolah || '').toUpperCase()}</b><br>${s.namaPerpustakaan || 'Perpustakaan'}</div><h2 class="center">${title}</h2><p class="center">Periode ${tanggal(dari)} s.d. ${tanggal(sampai)}</p>`; };
const ttd = () => { const s = store.getSchool() || {}; return html`<div class="sign">${s.kabupatenKota || ''}, ${tanggal(new Date().toISOString())}<br>Kepala Perpustakaan,<br><br><br><br><b>${s.kepalaPerpustakaan || '................................'}</b></div>`; };
const tbl = (head, rows) => html`<table class="doc-table"><thead><tr>${head.map((h) => html`<th>${h}</th>`)}</tr></thead><tbody>${rows.map((r) => html`<tr>${r.map((c) => html`<td>${c}</td>`)}</tr>`)}</tbody></table>`;

// =============================================================== Laporan inventaris
export function renderReportInventory(main) {
  document.title = `Laporan Inventaris — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pusat Laporan', title: 'Laporan Inventaris', subtitle: 'Posisi koleksi saat ini, komposisi per jenis koleksi, dan mutasi (masuk, rusak, hilang, dihapus) dalam periode.',
      actions: html`<button class="btn" id="csv">Unduh Excel</button><button class="btn btn-primary" id="print">Cetak</button>` })}
    <div id="range"></div><div id="out" class="stack"><div class="boot">Memuat…</div></div></div>`);
  let d = null;
  rangeBar(main, async (dari, sampai) => {
    try { d = await api('reports.inventory', { dari, sampai }); } catch (ex) { toast(ex.message, 'error'); return; }
    const m = d.mutasi;
    mount($('#out', main), html`
      <section class="stats"><div class="stat"><div class="stat-value">${angka(d.ringkasan.judul)}</div><div class="stat-label">Judul</div></div>
        <div class="stat"><div class="stat-value">${angka(d.ringkasan.eksemplar)}</div><div class="stat-label">Eksemplar</div></div>
        <div class="stat"><div class="stat-value">${angka(d.ringkasan.tersedia)}</div><div class="stat-label">Tersedia di rak</div></div>
        <div class="stat"><div class="stat-value">${rupiah(d.ringkasan.nilaiPerolehan)}</div><div class="stat-label">Nilai perolehan tercatat</div></div></section>
      <section class="card card-flush"><div class="list-head pad"><h2>Komposisi koleksi per jenis</h2></div><div class="table-wrap"><table class="table"><thead><tr><th>Jenis koleksi</th><th>Kelompok</th><th class="num">Judul</th><th class="num">Eksemplar</th><th class="num">%</th></tr></thead>
        <tbody>${d.komposisi.map((k) => html`<tr><td>${k.label}</td><td>${k.kelompok || ''}</td><td class="num">${angka(k.judul)}</td><td class="num">${angka(k.eksemplar)}</td><td class="num">${d.ringkasan.eksemplar ? Math.round((k.eksemplar / d.ringkasan.eksemplar) * 100) : 0}%</td></tr>`)}</tbody></table></div></section>
      <div class="grid-3 align-start">
        <section class="card"><h2>Status eksemplar</h2>${bars(d.perStatus, d.ringkasan.eksemplar)}</section>
        <section class="card"><h2>Kondisi</h2>${bars(d.perKondisi, d.ringkasan.eksemplar)}</section>
        <section class="card"><h2>Mutasi periode</h2><table class="kv"><tr><td>Eksemplar masuk</td><td><b>${angka(m.masuk)}</b> (${rupiah(m.nilaiMasuk)})</td></tr><tr><td>Menjadi rusak</td><td><b>${m.rusak}</b></td></tr>
          <tr><td>Menjadi hilang</td><td><b>${m.hilang}</b></td></tr><tr><td>Dihapus</td><td><b>${m.dihapus}</b></td></tr><tr><td>Pengadaan</td><td><b>${m.pengadaan}</b> (${angka(m.eksemplarDipesan)} eks dipesan)</td></tr></table>
          ${m.masukPerSumber.length ? html`<h3 class="mt">Masuk per sumber</h3>${bars(m.masukPerSumber, m.masuk)}` : ''}</section>
      </div>
      <div class="grid-3 align-start">
        <section class="card"><h2>Per kategori (eksemplar)</h2>${bars(d.perKategori.slice(0, 12), d.ringkasan.eksemplar)}</section>
        <section class="card"><h2>Per tahun terbit (judul)</h2>${bars(d.perTahunTerbit, d.ringkasan.judul)}</section>
        <section class="card"><h2>Per bahasa / jenjang (judul)</h2>${bars(d.perBahasa, d.ringkasan.judul)}<h3 class="mt">Jenjang pembaca</h3>${bars(d.perJenjang, d.ringkasan.judul)}</section>
      </div>
      ${d.opname.length ? html`<section class="card"><h2>Stock opname dalam periode</h2>${d.opname.map((o) => html`<p>${o.nama} (${tanggal(o.tanggal)}) — ${o.status === 'selesai' ? `${o.sesuai} sesuai, ${o.selisih} selisih dari ${o.total}` : 'masih berjalan'}</p>`)}</section>` : ''}`);
    applyBars(main);
  });
  $('#csv', main).addEventListener('click', () => {
    if (!d) return;
    const sec = (t, rows) => [[t], ...rows.map((r) => [r.label, r.jumlah]), []];
    downloadCsv(`laporan-inventaris-${d.dari}-sd-${d.sampai}.csv`, [['Laporan inventaris', `${d.dari} s.d. ${d.sampai}`], [],
      ['Judul', d.ringkasan.judul], ['Eksemplar', d.ringkasan.eksemplar], ['Nilai perolehan', d.ringkasan.nilaiPerolehan], [],
      ['Jenis koleksi', 'Kelompok', 'Judul', 'Eksemplar'], ...d.komposisi.map((k) => [k.label, k.kelompok, k.judul, k.eksemplar]), [],
      ...sec('Status', d.perStatus), ...sec('Kondisi', d.perKondisi), ...sec('Kategori', d.perKategori), ...sec('Tahun terbit', d.perTahunTerbit),
      ['Mutasi'], ['Masuk', d.mutasi.masuk], ['Nilai masuk', d.mutasi.nilaiMasuk], ['Rusak', d.mutasi.rusak], ['Hilang', d.mutasi.hilang], ['Dihapus', d.mutasi.dihapus]]);
  });
  $('#print', main).addEventListener('click', () => {
    if (!d) return;
    printReceipt(html`<div class="doc letter">${kop('LAPORAN INVENTARIS PERPUSTAKAAN', d.dari, d.sampai)}
      <p>Jumlah koleksi: <b>${angka(d.ringkasan.judul)}</b> judul, <b>${angka(d.ringkasan.eksemplar)}</b> eksemplar (nilai perolehan tercatat ${rupiah(d.ringkasan.nilaiPerolehan)}).</p>
      <h3>A. Komposisi koleksi</h3>${tbl(['Jenis koleksi', 'Judul', 'Eksemplar'], d.komposisi.map((k) => [k.label, angka(k.judul), angka(k.eksemplar)]))}
      <h3>B. Status & kondisi</h3>${tbl(['Status', 'Eksemplar'], d.perStatus.map((x) => [x.label, angka(x.jumlah)]))}${tbl(['Kondisi', 'Eksemplar'], d.perKondisi.map((x) => [x.label, angka(x.jumlah)]))}
      <h3>C. Mutasi periode</h3>${tbl(['Uraian', 'Jumlah'], [['Eksemplar masuk', angka(d.mutasi.masuk)], ['Menjadi rusak', d.mutasi.rusak], ['Menjadi hilang', d.mutasi.hilang], ['Dihapus dari koleksi', d.mutasi.dihapus]])}
      ${ttd()}</div>`);
  });
}

// =============================================================== Laporan pelayanan
export function renderReportService(main) {
  document.title = `Laporan Pelayanan — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pusat Laporan', title: 'Laporan Pelayanan', subtitle: 'Peminjaman, pengembalian, ketepatan waktu, denda, kunjungan, serta buku dan peminjam terpopuler.',
      actions: html`<button class="btn" id="csv">Unduh Excel</button><button class="btn btn-primary" id="print">Cetak</button>` })}
    <div id="range"></div><div id="out" class="stack"><div class="boot">Memuat…</div></div></div>`);
  let d = null;
  rangeBar(main, async (dari, sampai) => {
    try { d = await api('reports.service', { dari, sampai }); } catch (ex) { toast(ex.message, 'error'); return; }
    const c = d.sirkulasi; const k = d.kunjungan;
    const rank = (rows, head) => html`<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>${head}</th><th class="num">Pinjam</th></tr></thead><tbody>${rows.length ? rows.map((r, i) => html`<tr><td>${i + 1}</td><td>${r.label}</td><td class="num">${r.jumlah}</td></tr>`) : html`<tr><td colspan="3" class="muted">Belum ada data.</td></tr>`}</tbody></table></div>`;
    mount($('#out', main), html`
      <section class="stats"><div class="stat"><div class="stat-value">${angka(c.eksemplarDipinjam)}</div><div class="stat-label">Buku dipinjam (${angka(c.transaksi)} transaksi)</div></div>
        <div class="stat"><div class="stat-value">${angka(c.peminjamBerbeda)}</div><div class="stat-label">Peminjam berbeda</div></div>
        <div class="stat"><div class="stat-value">${c.persenTepatWaktu}%</div><div class="stat-label">Kembali tepat waktu (${angka(c.dikembalikan)} kembali)</div></div>
        <div class="stat"><div class="stat-value">${angka(k.total + k.tamu)}</div><div class="stat-label">Kunjungan (rata-rata ${k.rataPerHari}/hari)</div></div></section>
      <div class="grid-3 align-start">
        <section class="card"><h2>Sirkulasi</h2><table class="kv"><tr><td>Transaksi peminjaman</td><td><b>${angka(c.transaksi)}</b></td></tr><tr><td>Eksemplar dipinjam</td><td><b>${angka(c.eksemplarDipinjam)}</b></td></tr>
          <tr><td>Dikembalikan</td><td><b>${angka(c.dikembalikan)}</b></td></tr><tr><td>Terlambat</td><td><b>${angka(c.terlambat)}</b></td></tr><tr><td>Masih dipinjam (saat ini)</td><td><b>${angka(c.masihDipinjam)}</b></td></tr>
          <tr><td>Buku paket dibagikan</td><td><b>${angka(c.bukuPaketDibagikan)}</b></td></tr><tr><td>Hilang/rusak oleh peminjam</td><td><b>${c.hilangRusak}</b></td></tr></table></section>
        <section class="card"><h2>Denda</h2><table class="kv"><tr><td>Total denda</td><td><b>${rupiah(d.denda.total)}</b></td></tr><tr><td>Lunas</td><td>${rupiah(d.denda.lunas)}</td></tr><tr><td>Dibebaskan</td><td>${rupiah(d.denda.dibebaskan)}</td></tr><tr><td>Belum dibayar</td><td class="text-danger">${rupiah(d.denda.belum)}</td></tr></table></section>
        <section class="card"><h2>Kunjungan</h2><table class="kv"><tr><td>Kunjungan anggota</td><td><b>${angka(k.total)}</b></td></tr><tr><td>Pengunjung berbeda</td><td>${angka(k.pengunjungUnik)}</td></tr><tr><td>Tamu</td><td>${angka(k.tamu)}</td></tr>
          <tr><td>Hari layanan</td><td>${k.hariLayanan}</td></tr><tr><td>Baca di tempat</td><td>${angka(k.bacaDiTempat)} buku</td></tr></table></section>
      </div>
      <section class="card"><h2>Peminjaman per bulan</h2>${bars(d.pinjamPerBulan, Math.max(1, ...d.pinjamPerBulan.map((x) => x.jumlah)))}</section>
      <div class="grid-2 align-start">
        <section class="card card-flush"><div class="list-head pad"><h2>10 buku terpopuler</h2></div>${rank(d.bukuTerpopuler, 'Judul')}</section>
        <section class="card card-flush"><div class="list-head pad"><h2>10 peminjam teraktif</h2></div>${rank(d.peminjamTeraktif, 'Nama')}</section>
      </div>
      <div class="grid-2 align-start">
        <section class="card"><h2>Peminjaman per kelas</h2>${bars(d.pinjamPerKelas, c.eksemplarDipinjam)}</section>
        <section class="card"><h2>Peminjaman per jenis koleksi</h2>${bars(d.pinjamPerJenis, c.eksemplarDipinjam)}</section>
      </div>`);
    applyBars(main);
  });
  $('#csv', main).addEventListener('click', () => {
    if (!d) return;
    const sec = (t, rows) => [[t, 'Jumlah'], ...rows.map((r) => [r.label, r.jumlah]), []];
    const c = d.sirkulasi;
    downloadCsv(`laporan-pelayanan-${d.dari}-sd-${d.sampai}.csv`, [['Laporan pelayanan', `${d.dari} s.d. ${d.sampai}`], [],
      ['Transaksi', c.transaksi], ['Eksemplar dipinjam', c.eksemplarDipinjam], ['Peminjam berbeda', c.peminjamBerbeda], ['Dikembalikan', c.dikembalikan], ['Terlambat', c.terlambat], ['% tepat waktu', c.persenTepatWaktu],
      ['Denda total', d.denda.total], ['Denda lunas', d.denda.lunas], ['Denda belum', d.denda.belum], ['Kunjungan anggota', d.kunjungan.total], ['Tamu', d.kunjungan.tamu], [],
      ...sec('Bulan', d.pinjamPerBulan), ...sec('Buku terpopuler', d.bukuTerpopuler), ...sec('Peminjam teraktif', d.peminjamTeraktif), ...sec('Kelas', d.pinjamPerKelas), ...sec('Jenis koleksi', d.pinjamPerJenis)]);
  });
  $('#print', main).addEventListener('click', () => {
    if (!d) return;
    const c = d.sirkulasi;
    printReceipt(html`<div class="doc letter">${kop('LAPORAN PELAYANAN PERPUSTAKAAN', d.dari, d.sampai)}
      <h3>A. Sirkulasi</h3>${tbl(['Uraian', 'Jumlah'], [['Transaksi peminjaman', angka(c.transaksi)], ['Eksemplar dipinjam', angka(c.eksemplarDipinjam)], ['Peminjam berbeda', angka(c.peminjamBerbeda)],
        ['Dikembalikan', angka(c.dikembalikan)], ['Terlambat', angka(c.terlambat)], ['Ketepatan waktu', `${c.persenTepatWaktu}%`], ['Denda (lunas / belum)', `${rupiah(d.denda.lunas)} / ${rupiah(d.denda.belum)}`]])}
      <h3>B. Kunjungan</h3>${tbl(['Uraian', 'Jumlah'], [['Kunjungan anggota', angka(d.kunjungan.total)], ['Pengunjung berbeda', angka(d.kunjungan.pengunjungUnik)], ['Tamu', angka(d.kunjungan.tamu)], ['Rata-rata per hari layanan', d.kunjungan.rataPerHari]])}
      <h3>C. Buku terpopuler</h3>${tbl(['No', 'Judul', 'Dipinjam'], d.bukuTerpopuler.map((r, i) => [i + 1, r.label, r.jumlah]))}
      <h3>D. Peminjam teraktif</h3>${tbl(['No', 'Nama', 'Dipinjam'], d.peminjamTeraktif.map((r, i) => [i + 1, r.label, r.jumlah]))}
      ${ttd()}</div>`);
  });
}
