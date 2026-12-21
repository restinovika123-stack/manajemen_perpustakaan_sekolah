// Tahap 4 — akreditasi & standar, laporan kegiatan/pengelolaan/periodik, ekspor IPLM, arsip, pengaturan cetak, backup.
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { html, mount, $, $all, toast, dialog, withBusy, formatDateTime } from '../ui.js';
import { pageHead, createListView, formDialog, save, tanggal, rupiah, downloadCsv, applyBars, openFile } from '../components.js';
import { printSettings, invalidatePrintSettings, docPage, printDoc, bindDocButtons, docButtons, tbl, bars, rangeBar, periodeText, angka, today, sanitizeHtml, downloadWord } from '../doc.js';

const tone = (t, text) => html`<span class="pill pill-${t}">${text}</span>`;
const kv = (rows) => html`<table class="kv">${rows.map(([k, v]) => html`<tr><td>${k}</td><td><b>${v}</b></td></tr>`)}</table>`;
const stat = (v, l) => html`<div class="stat"><div class="stat-value">${v}</div><div class="stat-label">${l}</div></div>`;

// =============================================================== Bukti akreditasi (5.34)
const JENIS_BUKTI = [['laporan', 'Laporan aplikasi'], ['file', 'File dokumen'], ['foto', 'Foto'], ['catatan', 'Catatan']];

export async function renderAccreditation(main, { session }) {
  document.title = `Bukti Akreditasi — ${CONFIG.APP_NAME}`;
  const isAdmin = session.user.role === 'admin';
  let hanyaBelum = false;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Akreditasi', title: 'Bukti Akreditasi', subtitle: 'Kumpulkan bukti per indikator. Daftar indikator adalah template yang dapat disunting karena instrumen akreditasi dapat berubah; aplikasi tidak menjamin hasil akreditasi.',
      actions: html`<button class="btn" id="addInd">+ Indikator</button>${docButtons(false)}` })}
    <div id="out" class="stack"><div class="boot">Memuat…</div></div></div>`);
  const load = async () => {
    const s = await api('accreditation.summary');
    if (!s.total) {
      mount($('#out', main), html`<section class="card empty"><p><strong>Belum ada indikator akreditasi</strong></p>
        <p class="muted">Muat template indikator umum (komponen Koleksi, Sarana dan Prasarana, Pelayanan, Tenaga, Penyelenggaraan, Pengelolaan, Komponen Pendukung), lalu sesuaikan dengan instrumen terbaru.</p>
        ${isAdmin ? html`<button class="btn btn-primary" id="seed">Muat template indikator</button>` : html`<p class="muted">Minta admin memuat template.</p>`}</section>`);
      $('#seed', main)?.addEventListener('click', (e) => withBusy(e.target, async () => { const r = await save('accreditation.seed'); toast(`${r.ditambahkan} indikator ditambahkan.`, 'success'); load(); }));
      return;
    }
    const pct = Math.round((s.lengkap / s.total) * 100);
    mount($('#out', main), html`
      <section class="stats">${stat(`${s.lengkap} / ${s.total}`, 'Indikator sudah ada bukti')}${stat(`${pct}%`, 'Kelengkapan bukti')}${stat(s.belum, 'Belum ada bukti')}${stat(s.komponen.length, 'Komponen')}</section>
      <div class="fbar"><label class="small"><input type="checkbox" id="belum" ${hanyaBelum ? 'checked' : ''}> Tampilkan hanya indikator yang belum ada bukti</label></div>
      ${s.komponen.map((k) => html`<section class="card card-flush mt"><div class="list-head pad"><h2>${k.komponen}</h2><span class="muted small">${k.lengkap}/${k.indikator.length} lengkap</span></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Kode</th><th>Indikator</th><th>Bukti</th><th><span class="sr-only">Aksi</span></th></tr></thead><tbody>
        ${k.indikator.filter((i) => !hanyaBelum || !i.siap).map((i) => html`<tr>
          <td class="nw"><b>${i.kode}</b><br>${i.siap ? tone('ok', 'ada bukti') : tone('warn', 'belum')}</td>
          <td>${i.uraian}${i.buktiDisarankan ? html`<br><span class="muted small">Disarankan: ${i.buktiDisarankan}</span>` : ''}</td>
          <td class="small">${i.bukti.length ? i.bukti.map((b) => html`<div class="evidence">${tone(b.status === 'siap' ? 'info' : 'muted', (JENIS_BUKTI.find((j) => j[0] === b.jenisBukti) || [])[1] || b.jenisBukti)}
              ${b.referensi || b.keterangan || ''}${b.adaBerkas ? html` <button type="button" class="linklike" data-open="${b.buktiId}">buka berkas</button>` : ''}
              ${isAdmin ? html`<button type="button" class="linklike" data-rm="${b.buktiId}">hapus</button>` : ''}</div>`) : html`<span class="muted">—</span>`}</td>
          <td class="row-actions"><button class="btn btn-small" data-add="${i.indikatorId}">+ Bukti</button><button class="btn btn-small btn-ghost" data-ed="${i.indikatorId}">Ubah</button></td></tr>`)}
        </tbody></table></div></section>`)}`);
    const ind = s.komponen.flatMap((k) => k.indikator);
    $('#belum', main).addEventListener('change', (e) => { hanyaBelum = e.target.checked; load(); });
    $all('[data-add]', main).forEach((b) => b.addEventListener('click', () => evidenceForm(ind.find((i) => i.indikatorId === b.dataset.add))));
    $all('[data-ed]', main).forEach((b) => b.addEventListener('click', () => indicatorForm(ind.find((i) => i.indikatorId === b.dataset.ed))));
    $all('[data-open]', main).forEach((b) => b.addEventListener('click', () => openFile('accEvidence.file', { buktiId: b.dataset.open }).catch((e) => toast(e.message, 'error'))));
    $all('[data-rm]', main).forEach((b) => b.addEventListener('click', async () => {
      if (!(await dialog({ title: 'Hapus bukti?', body: html`<p>Bukti dan berkasnya (bila ada) akan dihapus.</p>`, confirmText: 'Hapus', danger: true }))) return;
      try { await save('accEvidence.delete', { buktiId: b.dataset.rm }); load(); } catch (ex) { toast(ex.message, 'error'); }
    }));
  };
  async function evidenceForm(i) {
    const r = await formDialog({ title: `Bukti ${i.kode}`, intro: i.uraian, wide: true, fields: [
      { name: 'jenisBukti', label: 'Jenis bukti', type: 'select', req: true, options: JENIS_BUKTI.map(([value, label]) => ({ value, label })) },
      { name: 'status', label: 'Status', type: 'select', placeholderOption: false, options: [{ value: 'siap', label: 'Siap' }, { value: 'draf', label: 'Draf / belum final' }] },
      { name: 'referensi', label: 'Referensi', full: true, placeholder: 'mis. Laporan Inventaris 2026 (Arsip Laporan), SK No. 421/…', hint: i.buktiDisarankan ? `Disarankan: ${i.buktiDisarankan}` : '' },
      { name: 'keterangan', label: 'Keterangan', type: 'textarea', full: true, rows: 2 },
      { name: 'berkas', label: 'Berkas (opsional)', type: 'file', full: true }],
      values: { status: 'siap' },
      onSubmit: (v, o) => { const p = { ...v, indikatorId: i.indikatorId }; if (!p.berkas) delete p.berkas; return save('accEvidence.create', p, o.requestId); } });
    if (r) { toast('Bukti ditambahkan.', 'success'); load(); }
  }
  async function indicatorForm(i) {
    const r = await formDialog({ title: i ? `Ubah indikator ${i.kode}` : 'Tambah indikator', wide: true, fields: [
      { name: 'komponen', label: 'Komponen', req: true }, { name: 'kode', label: 'Kode', req: true },
      { name: 'uraian', label: 'Uraian indikator', type: 'textarea', req: true, full: true, rows: 2 },
      { name: 'buktiDisarankan', label: 'Bukti yang disarankan', full: true },
      { name: 'urutan', label: 'Urutan', type: 'number', min: 0 },
      { name: 'status', label: 'Status', type: 'select', placeholderOption: false, options: [{ value: 'aktif', label: 'Aktif' }, { value: 'nonaktif', label: 'Nonaktif (sembunyikan)' }] },
      { name: 'instrumen', label: 'Instrumen', placeholder: 'mis. IASP 2020 / instrumen terbaru' }],
      values: i || { status: 'aktif', urutan: 999 },
      onSubmit: (v, o) => save(i ? 'accIndicators.update' : 'accIndicators.create', i ? { ...v, indikatorId: i.indikatorId } : v, o.requestId) });
    if (r) { toast('Indikator disimpan.', 'success'); load(); }
  }
  $('#addInd', main).addEventListener('click', () => indicatorForm(null));
  bindDocButtons(main, async () => {
    const s = await api('accreditation.summary');
    return { jenis: 'akreditasi', judul: 'Rekap Bukti Akreditasi per Komponen', content: await docPage({ title: 'REKAP BUKTI AKREDITASI PER KOMPONEN', periode: `Per ${tanggal(today())} — ${s.lengkap} dari ${s.total} indikator memiliki bukti`,
      sumber: 'menu Bukti Akreditasi (template indikator dapat berbeda dari instrumen resmi)',
      body: html`${s.komponen.map((k) => html`<h3>${k.komponen} (${k.lengkap}/${k.indikator.length})</h3>${tbl(['Kode', 'Indikator', 'Bukti', 'Status'],
        k.indikator.map((i) => [i.kode, i.uraian, i.bukti.map((b) => [b.referensi, b.keterangan].filter(Boolean).join(' — ') || b.jenisBukti).join('; ') || '-', i.siap ? 'Ada' : 'Belum']))}`)}` }) };
  });
  load();
}

// =============================================================== Cek pemenuhan standar (5.35)
const HASIL = { memenuhi: ['ok', 'Memenuhi'], belum_memenuhi: ['danger', 'Belum memenuhi'], data_belum_lengkap: ['warn', 'Data belum lengkap'], ambang_belum_diatur: ['muted', 'Ambang belum diatur'] };

export async function renderStandards(main, { session }) {
  document.title = `Cek Pemenuhan Standar — ${CONFIG.APP_NAME}`;
  const isAdmin = session.user.role === 'admin';
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Akreditasi', title: 'Cek Pemenuhan Standar', subtitle: 'Indikator dihitung otomatis dari data aplikasi dan dibandingkan dengan nilai ambang yang Anda tetapkan.',
      actions: html`<button class="btn" id="add">+ Indikator</button>${docButtons(false)}` })}
    <div class="alert alert-info">Nilai ambang tidak diisi otomatis. Isi dan verifikasi terhadap Standar Nasional Perpustakaan Sekolah/Madrasah yang berlaku (Peraturan Perpusnas No. 4 Tahun 2024) dan cantumkan sumbernya.</div>
    <div id="out" class="stack"><div class="boot">Memuat…</div></div></div>`);
  let data;
  const load = async () => {
    data = await api('standards.check');
    if (!data.items.length) {
      mount($('#out', main), html`<section class="card empty"><p><strong>Belum ada indikator standar</strong></p><p class="muted">Muat template indikator (rasio koleksi per siswa, pertumbuhan koleksi, komposisi, tenaga, kunjungan, luas ruang), lalu isi ambangnya.</p>
        ${isAdmin ? html`<button class="btn btn-primary" id="seed">Muat template indikator</button>` : ''}</section>`);
      $('#seed', main)?.addEventListener('click', (e) => withBusy(e.target, async () => { const r = await save('standards.seed'); toast(`${r.ditambahkan} indikator ditambahkan.`, 'success'); load(); }));
      return;
    }
    const c = data.ringkasan;
    mount($('#out', main), html`
      <section class="stats">${stat(c.memenuhi, 'Memenuhi')}${stat(c.belum_memenuhi, 'Belum memenuhi')}${stat(c.data_belum_lengkap, 'Data belum lengkap')}${stat(c.ambang_belum_diatur, 'Ambang belum diatur')}</section>
      <section class="card card-flush"><div class="table-wrap"><table class="table"><thead><tr><th>Kode</th><th>Indikator</th><th>Cara hitung</th><th class="num">Nilai</th><th class="num">Ambang</th><th>Hasil</th><th>Sumber aturan</th><th><span class="sr-only">Aksi</span></th></tr></thead><tbody>
      ${data.items.map((i) => html`<tr><td class="nw"><b>${i.kode}</b></td><td>${i.uraian}</td><td class="small muted">${i.caraHitung}</td>
        <td class="num">${i.nilai === null ? '—' : html`<b>${angka(i.nilai)}</b>`} <span class="muted small">${i.satuan}</span></td>
        <td class="num">${(i.ambang === '' || i.ambang === null) ? '—' : `≥ ${angka(i.ambang)}`}</td><td>${tone(...HASIL[i.hasil])}</td><td class="small">${i.sumberAturan || '—'}</td>
        <td class="row-actions"><button class="btn btn-small" data-ed="${i.standarId}">${i.rumus === 'manual' ? 'Isi nilai' : 'Atur'}</button></td></tr>`)}
      </tbody></table></div></section>
      <p class="muted small">Nilai dihitung ${tanggal(data.konteks.sampai)} dari data 12 bulan terakhir (sejak ${tanggal(data.konteks.dari)}); ${data.konteks.siswaAktif} siswa aktif.</p>`);
    $all('[data-ed]', main).forEach((b) => b.addEventListener('click', () => form(data.items.find((i) => i.standarId === b.dataset.ed))));
  };
  async function form(i) {
    const r = await formDialog({ title: i ? `Indikator ${i.kode}` : 'Tambah indikator', wide: true, fields: [
      { name: 'kode', label: 'Kode', req: true }, { name: 'rumus', label: 'Cara hitung', type: 'select', req: true, options: data.rumus.map((x) => ({ value: x.value, label: x.label })) },
      { name: 'uraian', label: 'Uraian', req: true, full: true },
      { name: 'ambang', label: 'Nilai ambang (minimal)', type: 'number', min: 0, step: 'any' }, { name: 'satuan', label: 'Satuan' },
      { name: 'nilaiManual', label: 'Nilai (untuk cara hitung manual)', placeholder: 'mis. 84' },
      { name: 'aktif', label: 'Tampilkan', type: 'select', placeholderOption: false, options: [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }] },
      { name: 'sumberAturan', label: 'Sumber aturan', full: true, placeholder: 'mis. Peraturan Perpusnas No. 4/2024, Lampiran …, butir …' }],
      values: i ? { ...i, aktif: String(i.aktif !== false) } : { aktif: 'true' },
      onSubmit: (v, o) => save(i ? 'standards.update' : 'standards.create', i ? { ...v, standarId: i.standarId } : v, o.requestId) });
    if (r) { toast('Disimpan.', 'success'); load(); }
  }
  $('#add', main).addEventListener('click', async () => { if (!data) data = await api('standards.check'); form(null); });
  bindDocButtons(main, async () => {
    const d = await api('standards.check');
    return { jenis: 'standar', judul: 'Hasil Cek Pemenuhan Standar', content: await docPage({ title: 'HASIL CEK PEMENUHAN STANDAR PERPUSTAKAAN', periode: `Per ${tanggal(d.konteks.sampai)} (data 12 bulan terakhir)`, sumber: 'perhitungan otomatis aplikasi; nilai ambang ditetapkan sekolah',
      body: tbl(['Kode', 'Indikator', 'Nilai', 'Ambang', 'Hasil', 'Sumber aturan'], d.items.map((i) => [i.kode, i.uraian, i.nilai === null ? '-' : `${angka(i.nilai)} ${i.satuan}`, (i.ambang === '' || i.ambang === null) ? '-' : `≥ ${angka(i.ambang)}`, HASIL[i.hasil][1], i.sumberAturan])) }) };
  });
  load();
}

// =============================================================== Laporan kegiatan (6.4)
export function renderReportActivities(main) {
  document.title = `Laporan Kegiatan — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pusat Laporan', title: 'Laporan Kegiatan', subtitle: 'Rekap kegiatan literasi, peserta, dokumentasi, dan pemanfaatan perpustakaan per bulan.', actions: docButtons() })}
    <div id="range"></div><div id="out" class="stack"><div class="boot">Memuat…</div></div></div>`);
  let d = null;
  rangeBar(main, async (dari, sampai) => {
    try { d = await api('reports.activities', { dari, sampai }); } catch (ex) { toast(ex.message, 'error'); return; }
    const r = d.ringkasan;
    mount($('#out', main), html`
      <section class="stats">${stat(r.terlaksana, `Kegiatan terlaksana (dari ${r.direncanakan} tercatat)`)}${stat(angka(r.peserta), 'Total peserta')}${stat(r.dokumentasi, 'Foto/dokumen')}${stat(r.batal, 'Batal')}</section>
      <div class="grid-2 align-start">
        <section class="card"><h2>Per jenis kegiatan</h2>${d.perJenis.length ? bars(d.perJenis, Math.max(...d.perJenis.map((x) => x.jumlah))) : html`<p class="muted">Belum ada kegiatan terlaksana.</p>`}</section>
        <section class="card card-flush"><div class="list-head pad"><h2>Pemanfaatan perpustakaan</h2></div><div class="table-wrap"><table class="table"><thead><tr><th>Bulan</th><th class="num">Kunjungan</th><th class="num">Buku dipinjam</th><th class="num">Kegiatan</th><th class="num">Peserta</th></tr></thead>
          <tbody>${d.pemanfaatan.map((b) => html`<tr><td>${new Date(b.bulan + '-01T00:00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</td><td class="num">${angka(b.kunjungan)}</td><td class="num">${angka(b.peminjaman)}</td><td class="num">${b.kegiatan}</td><td class="num">${angka(b.peserta)}</td></tr>`)}</tbody></table></div></section>
      </div>
      <section class="card card-flush"><div class="list-head pad"><h2>Daftar kegiatan</h2></div><div class="table-wrap"><table class="table"><thead><tr><th>Tanggal</th><th>Kegiatan</th><th>Jenis</th><th class="num">Peserta</th><th>Hasil / kendala</th><th class="num">Dok.</th><th>Status</th></tr></thead>
        <tbody>${d.kegiatan.length ? d.kegiatan.map((k) => html`<tr><td>${tanggal(k.tanggal)}</td><td><b>${k.nama}</b>${k.programNama ? html`<br><span class="muted small">${k.programNama}</span>` : ''}</td><td>${k.jenis}</td><td class="num">${k.jumlahPeserta === '' ? '—' : angka(k.jumlahPeserta)}</td><td class="small">${k.hasil || ''}${k.kendala ? html`<br><i>${k.kendala}</i>` : ''}</td><td class="num">${k.jumlahDokumentasi}</td><td>${k.status}</td></tr>`) : html`<tr><td colspan="7" class="muted">Tidak ada kegiatan pada periode ini.</td></tr>`}</tbody></table></div></section>`);
    applyBars(main);
  });
  $('#csv', main).addEventListener('click', () => {
    if (!d) return;
    downloadCsv(`laporan-kegiatan-${d.dari}-sd-${d.sampai}.csv`, [['Tanggal', 'Kegiatan', 'Jenis', 'Program', 'Lokasi', 'Sasaran', 'Peserta', 'Hasil', 'Kendala', 'Tindak lanjut', 'Dokumentasi', 'Status'],
      ...d.kegiatan.map((k) => [k.tanggal, k.nama, k.jenis, k.programNama, k.lokasi, k.sasaran, k.jumlahPeserta, k.hasil, k.kendala, k.tindakLanjut, k.jumlahDokumentasi, k.status]), [],
      ['Bulan', 'Kunjungan', 'Buku dipinjam', 'Kegiatan', 'Peserta'], ...d.pemanfaatan.map((b) => [b.bulan, b.kunjungan, b.peminjaman, b.kegiatan, b.peserta])]);
  });
  bindDocButtons(main, async () => {
    if (!d) return null;
    const done = d.kegiatan.filter((k) => k.status === 'terlaksana');
    return { jenis: 'kegiatan', judul: 'Laporan Kegiatan Perpustakaan', dari: d.dari, sampai: d.sampai, content: await docPage({ title: 'LAPORAN KEGIATAN PERPUSTAKAAN', periode: periodeText(d.dari, d.sampai), sumber: 'menu Kegiatan Literasi, Kunjungan, dan Peminjaman',
      body: html`<h3>A. Rekap kegiatan literasi</h3>${tbl(['Jenis kegiatan', 'Jumlah', 'Peserta'], d.perJenis.map((j) => [j.label, j.jumlah, angka(j.peserta)]), ['Jumlah', d.ringkasan.terlaksana, angka(d.ringkasan.peserta)])}
        <h3>B. Rincian kegiatan</h3>${tbl(['No', 'Tanggal', 'Kegiatan', 'Sasaran', 'Peserta', 'Hasil', 'Kendala / tindak lanjut'], done.map((k, i) => [i + 1, tanggal(k.tanggal), k.nama, k.sasaran, k.jumlahPeserta, k.hasil, [k.kendala, k.tindakLanjut].filter(Boolean).join(' — ')]))}
        <h3>C. Pemanfaatan perpustakaan</h3>${tbl(['Bulan', 'Kunjungan', 'Buku dipinjam', 'Kegiatan', 'Peserta'], d.pemanfaatan.map((b) => [new Date(b.bulan + '-01T00:00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }), angka(b.kunjungan), angka(b.peminjaman), b.kegiatan, angka(b.peserta)]))}` }) };
  });
}

// =============================================================== Laporan pengelolaan (6.3)
const BAGIAN = [['profil', 'Profil perpustakaan'], ['petugas', 'Data petugas & pembagian tugas'], ['program', 'Program kerja & pelaksanaan'], ['evaluasi', 'Evaluasi & tindak lanjut'],
  ['sarpras', 'Sarana-prasarana'], ['pelatihan', 'Pelatihan petugas'], ['kerjaSama', 'Kerja sama'], ['dokumen', 'Dokumen kelembagaan'], ['jurnal', 'Rekap jurnal harian']];

export function renderReportManagement(main) {
  document.title = `Laporan Pengelolaan — ${CONFIG.APP_NAME}`;
  const pilih = new Set(BAGIAN.map((b) => b[0]));
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pusat Laporan', title: 'Laporan Pengelolaan', subtitle: 'Profil, petugas, program kerja, evaluasi, sarana, pelatihan, kerja sama, dokumen kelembagaan, dan jurnal dalam satu dokumen.', actions: docButtons(false) })}
    <div id="range"></div>
    <section class="card"><h2>Bagian yang dicetak</h2><div class="check-grid">${BAGIAN.map(([k, l]) => html`<label class="small"><input type="checkbox" data-b="${k}" checked> ${l}</label>`)}</div></section>
    <div id="out" class="stack"><div class="boot">Memuat…</div></div></div>`);
  let d = null;
  $all('[data-b]', main).forEach((c) => c.addEventListener('change', () => { c.checked ? pilih.add(c.dataset.b) : pilih.delete(c.dataset.b); }));
  rangeBar(main, async (dari, sampai) => {
    try { d = await api('reports.management', { dari, sampai }); } catch (ex) { toast(ex.message, 'error'); return; }
    mount($('#out', main), html`
      <section class="stats">${stat(d.petugas.length, 'Petugas aktif')}${stat(d.program.length, 'Program pada periode')}${stat(d.evaluasi.length, 'Catatan evaluasi')}${stat(d.sarpras.length, 'Jenis sarana')}</section>
      <div class="grid-3 align-start">
        <section class="card"><h2>Profil</h2>${kv([['Sekolah', d.profil.namaSekolah || '—'], ['NPSN', d.profil.npsn || '—'], ['Perpustakaan', d.profil.namaPerpustakaan || '—'], ['Kepala perpustakaan', d.profil.kepalaPerpustakaan || '—']])}</section>
        <section class="card"><h2>Program kerja</h2>${d.program.length ? d.program.map((p) => html`<p class="small"><b>${p.nama}</b> — ${p.terlaksana}/${p.kegiatan} kegiatan terlaksana</p>`) : html`<p class="muted">Belum ada.</p>`}</section>
        <section class="card"><h2>Lainnya</h2>${kv([['Pelatihan dalam periode', d.pelatihan.length], ['Kerja sama', d.kerjaSama.length], ['Dokumen kelembagaan aktif', d.dokumen.length], ['Petugas yang mengisi jurnal', d.jurnal.length]])}</section>
      </div>`);
  });
  bindDocButtons(main, async () => {
    if (!d) return null;
    const p = d.profil;
    const sec = [];
    let n = 0;
    const h = (t) => html`<h3>${String.fromCharCode(65 + n++)}. ${t}</h3>`;
    if (pilih.has('profil')) sec.push(html`${h('Profil perpustakaan')}${tbl(['Uraian', 'Keterangan'], [['Nama sekolah', p.namaSekolah], ['NPSN', p.npsn], ['Jenjang', p.jenjang], ['Alamat', [p.alamat, p.kabupatenKota, p.provinsi].filter(Boolean).join(', ')], ['Kepala sekolah', p.kepalaSekolah], ['Nama perpustakaan', p.namaPerpustakaan], ['Kepala perpustakaan', p.kepalaPerpustakaan]])}`);
    if (pilih.has('petugas')) sec.push(html`${h('Data petugas dan pembagian tugas')}${tbl(['No', 'Nama', 'Jabatan / tugas', 'Status', 'Kualifikasi', 'Pelatihan'], d.petugas.map((x, i) => [i + 1, x.nama, x.jabatan, x.statusPenugasan, x.kualifikasi, x.pelatihan]))}`);
    if (pilih.has('program')) sec.push(html`${h('Program kerja dan pelaksanaan')}${tbl(['No', 'Program', 'Periode', 'Penanggung jawab', 'Target', 'Kegiatan terlaksana', 'Status'], d.program.map((x, i) => [i + 1, x.nama, `${tanggal(x.periodeMulai)} – ${tanggal(x.periodeSelesai)}`, x.penanggungJawab, x.target, `${x.terlaksana}/${x.kegiatan}`, x.status]))}`);
    if (pilih.has('evaluasi')) sec.push(html`${h('Evaluasi program dan tindak lanjut')}${tbl(['Periode', 'Indikator', 'Target', 'Realisasi', 'Capaian', 'Tindak lanjut', 'Status'], d.evaluasi.map((x) => [x.periode, x.indikator, x.target, x.realisasi, x.capaian, x.tindakLanjut, x.status]))}`);
    if (pilih.has('sarpras')) sec.push(html`${h('Data sarana-prasarana')}${tbl(['No', 'Nama', 'Kategori', 'Jumlah', 'Kondisi', 'Lokasi'], d.sarpras.map((x, i) => [i + 1, x.nama, x.kategori, x.jumlah, x.kondisi, x.lokasi]))}`);
    if (pilih.has('pelatihan')) sec.push(html`${h('Data pelatihan petugas')}${tbl(['Tanggal', 'Petugas', 'Pelatihan', 'Penyelenggara'], d.pelatihan.map((x) => [tanggal(x.tanggal), x.namaTenaga, x.namaPelatihan, x.penyelenggara]))}`);
    if (pilih.has('kerjaSama')) sec.push(html`${h('Data kerja sama')}${tbl(['Mitra', 'Bentuk', 'Periode', 'Hasil', 'Status'], d.kerjaSama.map((x) => [x.mitra, x.bentuk, `${tanggal(x.periodeMulai)} – ${tanggal(x.periodeSelesai)}`, x.hasil, x.status]))}`);
    if (pilih.has('dokumen')) sec.push(html`${h('Daftar dokumen kelembagaan')}${tbl(['Jenis', 'Judul', 'Nomor', 'Tanggal', 'Berlaku sampai'], d.dokumen.map((x) => [x.jenis, x.judul, x.nomor, tanggal(x.tanggal), x.berlakuSampai ? tanggal(x.berlakuSampai) : 'tanpa batas']))}`);
    if (pilih.has('jurnal')) sec.push(html`${h('Rekap jurnal harian petugas')}${tbl(['Petugas', 'Entri', 'Hari tercatat', 'Rincian kategori'], d.jurnal.map((x) => [x.nama, x.entri, x.hariTercatat, Object.entries(x.perKategori).map(([k, v]) => `${k}: ${v}`).join(', ')]))}`);
    return { jenis: 'pengelolaan', judul: 'Laporan Pengelolaan Perpustakaan', dari: d.dari, sampai: d.sampai, parameter: { bagian: [...pilih] },
      content: await docPage({ title: 'LAPORAN PENGELOLAAN PERPUSTAKAAN', periode: periodeText(d.dari, d.sampai), sumber: 'menu administrasi perpustakaan', body: html`${sec}` }) };
  });
}

// =============================================================== Laporan bulanan, semester, tahunan (5.37, 6.5)
const JENIS_PERIODIK = [['bulanan', 'Bulanan'], ['semester', 'Semester'], ['tahun_pelajaran', 'Tahunan (tahun pelajaran)'], ['tahunan', 'Tahunan (kalender)']];
const KONDISI_SAR = { baik: 'Baik', rusak_ringan: 'Rusak ringan', rusak_berat: 'Rusak berat' };
const pct = (v) => (v === null || v === undefined ? '-' : `${v > 0 ? '+' : ''}${String(v).replace('.', ',')}%`);
const NARASI = [['ringkasan', 'Ringkasan / pengantar'], ['kendala', 'Kendala'], ['evaluasi', 'Evaluasi dan tindak lanjut'], ['rencana', 'Rencana periode berikutnya']];

export function renderReportPeriodic(main) {
  document.title = `Laporan Bulanan & Semester — ${CONFIG.APP_NAME}`;
  const now = new Date();
  const tpStart = now.getMonth() < 6 ? now.getFullYear() - 1 : now.getFullYear();
  const st = { jenis: 'bulanan', bulan: today().slice(0, 7), tahun: String(tpStart), semester: now.getMonth() < 6 ? '2' : '1' };
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pusat Laporan', title: 'Laporan Bulanan, Semester & Tahunan', subtitle: 'Laporan rutin kepada kepala sekolah. Angka ditarik otomatis; narasi diisi petugas dan tidak dibuat oleh sistem.', actions: docButtons(false) })}
    <div class="fbar">
      <select id="jenis" aria-label="Jenis laporan">${JENIS_PERIODIK.map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select>
      <input type="month" id="bulan" value="${st.bulan}" aria-label="Bulan">
      <select id="tahun" aria-label="Tahun" hidden>${[0, 1, 2, 3, 4].map((i) => { const y = now.getFullYear() - i; return html`<option value="${y}" ${String(y) === st.tahun ? 'selected' : ''}>${y}</option>`; })}</select>
      <select id="semester" aria-label="Semester" hidden><option value="1" ${st.semester === '1' ? 'selected' : ''}>Semester ganjil</option><option value="2" ${st.semester === '2' ? 'selected' : ''}>Semester genap</option></select>
      <span class="muted small" id="tahunHint" hidden>tahun awal TP</span>
    </div>
    <div id="out" class="stack"><div class="boot">Memuat…</div></div></div>`);
  let d = null;
  const key = () => `pustaka.narasi.${d.jenis}.${d.dari}`;
  const narasi = () => { try { return JSON.parse(localStorage.getItem(key()) || '{}'); } catch { return {}; } };
  const sync = () => {
    $('#bulan', main).hidden = st.jenis !== 'bulanan';
    $('#tahun', main).hidden = st.jenis === 'bulanan';
    $('#semester', main).hidden = st.jenis !== 'semester';
    $('#tahunHint', main).hidden = !(st.jenis === 'semester' || st.jenis === 'tahun_pelajaran');
  };
  const load = async () => {
    sync();
    try { d = await api('reports.periodic', st); } catch (ex) { toast(ex.message, 'error'); return; }
    const n = narasi();
    const k = d.koleksi;
    mount($('#out', main), html`
      <h2 class="mt">${d.label} <span class="muted small">(${tanggal(d.dari)} – ${tanggal(d.sampai)})</span></h2>
      <section class="stats">${stat(`${angka(k.eksemplarAkhir)}`, `Eksemplar akhir periode (awal ${angka(k.eksemplarAwal)})`)}${stat(angka(d.sirkulasi.eksemplarDipinjam), 'Buku dipinjam')}${stat(angka(d.kunjungan.total + d.kunjungan.tamu), 'Kunjungan')}${stat(d.kegiatan.ringkasan.terlaksana, 'Kegiatan terlaksana')}</section>
      <div class="grid-3 align-start">
        <section class="card"><h2>Koleksi</h2>${kv([['Judul awal → akhir', `${angka(k.judulAwal)} → ${angka(k.judulAkhir)}`], ['Eksemplar awal → akhir', `${angka(k.eksemplarAwal)} → ${angka(k.eksemplarAkhir)}`], ['Eksemplar masuk', angka(k.masuk)], ['Rusak / hilang', `${d.kondisi.rusak} / ${d.kondisi.hilang}`], ['Diusulkan dihapus / dihapus', `${d.kondisi.diusulkanDihapus} / ${d.kondisi.dihapus}`]])}</section>
        <section class="card"><h2>Pengadaan & anggota</h2>${kv([['Pesanan pengadaan', `${d.pengadaan.pesanan} (${angka(d.pengadaan.eksemplarDipesan)} eks)`], ['Penerimaan', `${d.pengadaan.penerimaan} (${angka(d.pengadaan.eksemplarDiterima)} eks)`], ['Anggota aktif', angka(d.anggota.aktif)], ['Anggota baru', angka(d.anggota.baru)]])}</section>
        <section class="card"><h2>Layanan</h2>${kv([['Transaksi peminjaman', angka(d.sirkulasi.transaksi)], ['Dikembalikan', `${angka(d.sirkulasi.dikembalikan)} (${d.sirkulasi.persenTepatWaktu}% tepat waktu)`], ['Kunjungan anggota / tamu', `${angka(d.kunjungan.total)} / ${angka(d.kunjungan.tamu)}`], ['Rata-rata kunjungan/hari', d.kunjungan.rataPerHari], ['Denda dibayar', rupiah(d.denda.lunas)]])}</section>
      </div>
      <div class="grid-3 align-start">
        <section class="card"><h2>Kegemaran membaca</h2>${kv([['Kunjungan (vs periode lalu)', `${angka(d.kegemaranMembaca.kunjungan)} (${pct(d.kegemaranMembaca.persenKunjungan)})`], ['Eksemplar dipinjam (vs periode lalu)', `${angka(d.kegemaranMembaca.dipinjam)} (${pct(d.kegemaranMembaca.persenDipinjam)})`]])}</section>
        <section class="card"><h2>Sarana & tenaga</h2>${kv([['Sarana-prasarana', `${angka(d.sarpras.jenis)} jenis · ${angka(d.sarpras.unit)} unit`], ['Kondisi baik', angka(d.sarpras.baik)], ['Tenaga perpustakaan aktif', angka(d.tenaga.daftar.length)], ['Pelatihan/PKB periode ini', angka(d.tenaga.pelatihan.length)]])}</section>
        <section class="card"><h2>Kerja sama</h2>${d.kerjaSama.length ? html`<ul class="plain-list">${d.kerjaSama.map((x) => html`<li><b>${x.mitra}</b><br><span class="muted small">${x.bentuk}</span></li>`)}</ul>` : html`<p class="muted small">Tidak ada kerja sama aktif.</p>`}</section>
      </div>
      <section class="card"><h2>Narasi petugas</h2><p class="muted small">Disimpan otomatis di perangkat ini sampai laporan dicetak atau diarsipkan. Tulis berdasarkan data di atas.</p>
        <div class="form-grid">${NARASI.map(([k2, l]) => html`<label class="field full"><span>${l}</span><textarea rows="3" data-n="${k2}">${n[k2] || ''}</textarea></label>`)}</div></section>`);
    $all('[data-n]', main).forEach((t) => t.addEventListener('input', () => { const cur = narasi(); cur[t.dataset.n] = t.value; localStorage.setItem(key(), JSON.stringify(cur)); }));
  };
  ['jenis', 'bulan', 'tahun', 'semester'].forEach((k) => $(`#${k}`, main).addEventListener('change', (e) => { st[k] = e.target.value; load(); }));
  bindDocButtons(main, async () => {
    if (!d) return null;
    const n = narasi();
    const k = d.koleksi;
    const para = (t) => (t ? html`${t.split(/\n+/).map((p) => html`<p>${p}</p>`)}` : html`<p>-</p>`);
    const title = d.jenis === 'bulanan' ? 'LAPORAN BULANAN PERPUSTAKAAN' : d.jenis === 'semester' ? 'LAPORAN SEMESTER PERPUSTAKAAN' : 'LAPORAN TAHUNAN PERPUSTAKAAN';
    return { jenis: d.jenis === 'tahun_pelajaran' ? 'tahun_pelajaran' : d.jenis, judul: `${title.charAt(0)}${title.slice(1).toLowerCase()} — ${d.label}`, dari: d.dari, sampai: d.sampai, parameter: { narasi: n },
      content: await docPage({ title, periode: `${d.label} (${tanggal(d.dari)} – ${tanggal(d.sampai)})`, sumber: 'data transaksi aplikasi; narasi diisi petugas',
        body: html`<h3>Pendahuluan</h3>
          <p>Laporan ini disusun secara tertulis sebagai bentuk pertanggungjawaban penyelenggaraan dan pengelolaan perpustakaan kepada Kepala Sekolah, memuat pemantauan dan evaluasi pelayanan berdasarkan data penyelenggaraan perpustakaan, dengan mengacu pada Peraturan Perpustakaan Nasional RI Nomor 4 Tahun 2024 tentang Standar Nasional Perpustakaan Sekolah/Madrasah.</p>
          ${n.ringkasan ? para(n.ringkasan) : ''}
          <h3>A. Koleksi perpustakaan</h3>${tbl(['Uraian', 'Awal periode', 'Akhir periode'], [['Judul', angka(k.judulAwal), angka(k.judulAkhir)], ['Eksemplar', angka(k.eksemplarAwal), angka(k.eksemplarAkhir)]])}
          ${tbl(['Mutasi koleksi', 'Jumlah'], [['Eksemplar masuk', angka(k.masuk)], ['Pesanan pengadaan', `${d.pengadaan.pesanan} (${angka(d.pengadaan.eksemplarDipesan)} eks)`], ['Penerimaan buku', `${d.pengadaan.penerimaan} (${angka(d.pengadaan.eksemplarDiterima)} eks)`], ['Menjadi rusak', d.kondisi.rusak], ['Menjadi hilang', d.kondisi.hilang], ['Diusulkan dihapus (penyiangan)', d.kondisi.diusulkanDihapus], ['Dihapus', d.kondisi.dihapus]])}
          <h3>B. Sarana dan prasarana</h3>${tbl(['No', 'Sarana/prasarana', 'Kategori', 'Jumlah', 'Kondisi'], (d.sarpras?.daftar || []).map((x, i) => [i + 1, x.nama, x.kategori, angka(x.jumlah), KONDISI_SAR[x.kondisi] || x.kondisi]),
            d.sarpras?.daftar?.length ? ['', 'Jumlah', '', angka(d.sarpras.unit), `Baik ${angka(d.sarpras.baik)} · RR ${angka(d.sarpras.rusakRingan)} · RB ${angka(d.sarpras.rusakBerat)}`] : null)}
          <h3>C. Pelayanan perpustakaan</h3>${tbl(['Uraian', 'Jumlah'], [['Anggota aktif', angka(d.anggota.aktif)], ['Anggota baru', angka(d.anggota.baru)], ['Transaksi peminjaman (sirkulasi)', angka(d.sirkulasi.transaksi)], ['Eksemplar dipinjam', angka(d.sirkulasi.eksemplarDipinjam)], ['Pengembalian', angka(d.sirkulasi.dikembalikan)], ['Ketepatan waktu pengembalian', `${d.sirkulasi.persenTepatWaktu}%`], ['Kunjungan anggota (onsite)', angka(d.kunjungan.total)], ['Tamu', angka(d.kunjungan.tamu)], ['Rata-rata kunjungan per hari layanan', d.kunjungan.rataPerHari], ['Denda diterima', rupiah(d.denda.lunas)]])}
          ${d.bukuTerpopuler.length ? html`<p>Buku paling banyak dipinjam: ${d.bukuTerpopuler.map((b) => `${b.label} (${b.jumlah})`).join('; ')}.</p>` : ''}
          <h3>D. Tenaga perpustakaan</h3>${tbl(['No', 'Nama', 'Jabatan/tugas', 'Status', 'Kualifikasi'], (d.tenaga?.daftar || []).map((t, i) => [i + 1, t.nama, t.jabatan, t.statusPenugasan || '-', t.kualifikasi || '-']))}
          <p>Pengembangan keprofesian berkelanjutan (diklat, bimtek, seminar) pada periode ini:</p>
          ${tbl(['No', 'Tanggal', 'Nama', 'Kegiatan', 'Penyelenggara'], (d.tenaga?.pelatihan || []).map((x, i) => [i + 1, tanggal(x.tanggal), x.nama, x.pelatihan, x.penyelenggara || '-']))}
          <h3>E. Program, kegiatan, dan kerja sama</h3>${tbl(['No', 'Tanggal', 'Kegiatan', 'Jenis', 'Peserta'], d.kegiatan.daftar.map((x, i) => [i + 1, tanggal(x.tanggal), x.nama, x.jenis, x.jumlahPeserta]))}
          ${d.kerjaSama?.length ? html`<p>Kerja sama yang berjalan: ${d.kerjaSama.map((x) => `${x.mitra} (${x.bentuk})`).join('; ')}.</p>` : ''}
          <h3>F. Tingkat kegemaran membaca</h3>${tbl(['Indikator', 'Periode ini', 'Periode sebelumnya', 'Perubahan'], [
            ['Jumlah kunjungan', angka(d.kegemaranMembaca?.kunjungan), angka(d.kegemaranMembaca?.kunjunganSebelumnya), pct(d.kegemaranMembaca?.persenKunjungan)],
            ['Koleksi yang dipinjam (eksemplar)', angka(d.kegemaranMembaca?.dipinjam), angka(d.kegemaranMembaca?.dipinjamSebelumnya), pct(d.kegemaranMembaca?.persenDipinjam)]])}
          <h3>G. Kendala</h3>${para(n.kendala)}
          <h3>H. Evaluasi dan tindak lanjut</h3>${d.evaluasi.length ? tbl(['Indikator', 'Capaian', 'Kendala', 'Tindak lanjut'], d.evaluasi.map((e) => [e.indikator, e.capaian, e.kendala, e.tindakLanjut])) : ''}${para(n.evaluasi)}
          <h3>I. Rencana periode berikutnya</h3>${para(n.rencana)}
          <h3>Penutup</h3><p>Demikian laporan ini disampaikan. Atas perhatian dan dukungan Bapak/Ibu Kepala Sekolah, kami ucapkan terima kasih.</p>` }) };
  });
  load();
}

// =============================================================== Ekspor pendataan / IPLM (5.36)
const IPLM_KEY = 'pustaka.iplm.kolom';
export function renderIplm(main) {
  document.title = `Ekspor Pendataan / IPLM — ${CONFIG.APP_NAME}`;
  let conf;
  try { conf = JSON.parse(localStorage.getItem(IPLM_KEY) || '{}'); } catch { conf = {}; }
  conf = { off: conf.off || [], label: conf.label || {}, extra: conf.extra || [] };
  const persist = () => localStorage.setItem(IPLM_KEY, JSON.stringify(conf));
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pusat Laporan', title: 'Ekspor Pendataan / IPLM', subtitle: 'Rekap data yang umum diminta dinas perpustakaan daerah. Kolom dapat dipilih, diberi nama sesuai format daerah, dan ditambah isian manual.',
      actions: html`<button class="btn" id="extra">+ Kolom manual</button><button class="btn" id="csvLong">Unduh (baris)</button><button class="btn" id="csvWide">Unduh (satu baris)</button>${docButtons(false)}` })}
    <div id="range"></div><section class="card card-flush"><div id="out"><div class="boot">Memuat…</div></div></section>
    <p class="muted small">Pilihan kolom dan nama kolom tersimpan di perangkat ini. "Unduh (satu baris)" menghasilkan satu baris per sekolah, cocok untuk ditempel ke formulir rekap dinas.</p></div>`);
  let d = null;
  const rows = () => [...d.fields, ...conf.extra.map((x, i) => ({ grup: 'Isian manual', key: `extra${i}`, label: x.label, nilai: x.nilai, keterangan: 'diisi manual', manual: i }))];
  const active = () => rows().filter((f) => !conf.off.includes(f.key)).map((f) => ({ ...f, label: conf.label[f.key] || f.label }));
  const render = () => {
    mount($('#out', main), html`<div class="table-wrap"><table class="table"><thead><tr><th>Ekspor</th><th>Kelompok</th><th>Nama kolom</th><th class="num">Nilai</th><th>Keterangan</th></tr></thead>
      <tbody>${rows().map((f) => html`<tr><td><input type="checkbox" data-on="${f.key}" ${conf.off.includes(f.key) ? '' : 'checked'} aria-label="Ekspor ${f.label}"></td><td class="small muted">${f.grup}</td>
        <td><input class="w-full" data-label="${f.key}" value="${conf.label[f.key] || f.label}" aria-label="Nama kolom"></td>
        <td class="num">${f.manual !== undefined ? html`<input class="w-s" data-val="${f.manual}" value="${f.nilai}" aria-label="Nilai">` : html`<b>${typeof f.nilai === 'number' ? angka(f.nilai) : f.nilai || '—'}</b>`}</td>
        <td class="small">${f.keterangan}${f.manual !== undefined ? html` <button type="button" class="linklike" data-rmx="${f.manual}">hapus</button>` : ''}</td></tr>`)}</tbody></table></div>`);
    $all('[data-on]', main).forEach((c) => c.addEventListener('change', () => { conf.off = conf.off.filter((k) => k !== c.dataset.on); if (!c.checked) conf.off.push(c.dataset.on); persist(); }));
    $all('[data-label]', main).forEach((c) => c.addEventListener('change', () => { conf.label[c.dataset.label] = c.value.trim(); persist(); }));
    $all('[data-val]', main).forEach((c) => c.addEventListener('change', () => { conf.extra[+c.dataset.val].nilai = c.value.trim(); persist(); }));
    $all('[data-rmx]', main).forEach((b) => b.addEventListener('click', () => { conf.extra.splice(+b.dataset.rmx, 1); persist(); render(); }));
  };
  rangeBar(main, async (dari, sampai) => {
    try { d = await api('reports.iplm', { dari, sampai }); } catch (ex) { toast(ex.message, 'error'); return; }
    render();
  });
  $('#extra', main).addEventListener('click', async () => {
    const v = await formDialog({ title: 'Tambah kolom manual', fields: [{ name: 'label', label: 'Nama kolom', req: true, placeholder: 'mis. Jam layanan per minggu' }, { name: 'nilai', label: 'Nilai' }], onSubmit: async (x) => x });
    if (v) { conf.extra.push(v); persist(); render(); }
  });
  const fname = (s) => `pendataan-perpustakaan-${d.dari}-sd-${d.sampai}${s}.csv`;
  $('#csvLong', main).addEventListener('click', () => { if (d) downloadCsv(fname(''), [['Kolom', 'Nilai', 'Keterangan'], ...active().map((f) => [f.label, f.nilai, f.keterangan])]); });
  $('#csvWide', main).addEventListener('click', () => { if (d) { const a = active(); downloadCsv(fname('-satu-baris'), [a.map((f) => f.label), a.map((f) => f.nilai)]); } });
  bindDocButtons(main, async () => {
    if (!d) return null;
    return { jenis: 'iplm', judul: 'Rekap Data Pendataan Perpustakaan', dari: d.dari, sampai: d.sampai, parameter: { kolom: active().map((f) => f.label) },
      content: await docPage({ title: 'REKAP DATA PENDATAAN PERPUSTAKAAN SEKOLAH', periode: periodeText(d.dari, d.sampai), sumber: 'rekap otomatis aplikasi dan isian manual petugas',
        body: tbl(['No', 'Uraian', 'Nilai', 'Keterangan'], active().map((f, i) => [i + 1, f.label, typeof f.nilai === 'number' ? angka(f.nilai) : f.nilai, f.keterangan])) }) };
  });
}

// =============================================================== Arsip laporan (6.7)
const JENIS_ARSIP = [['inventaris', 'Inventaris'], ['pelayanan', 'Pelayanan'], ['kegiatan', 'Kegiatan'], ['pengelolaan', 'Pengelolaan'], ['bulanan', 'Bulanan'], ['semester', 'Semester'],
  ['tahunan', 'Tahunan'], ['tahun_pelajaran', 'Tahunan (TP)'], ['iplm', 'Pendataan/IPLM'], ['standar', 'Cek standar'], ['akreditasi', 'Akreditasi'], ['peringkat', 'Peringkat'], ['jurnal', 'Jurnal harian'], ['lainnya', 'Lainnya']];

export function renderArchive(main, { session }) {
  document.title = `Arsip Laporan — ${CONFIG.APP_NAME}`;
  const isAdmin = session.user.role === 'admin';
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pusat Laporan', title: 'Arsip Laporan', subtitle: 'Salinan tetap laporan yang pernah diarsipkan. Isinya tidak berubah walaupun data transaksi berubah. Berkas tersimpan privat di Google Drive sekolah.' })}
    <div id="list"></div></div>`);
  const list = createListView($('#list', main), {
    action: 'archive.list', searchPlaceholder: 'Cari judul laporan…',
    filters: [{ name: 'jenisLaporan', label: 'Jenis', value: '', options: [{ value: '', label: 'Semua jenis' }, ...JENIS_ARSIP.map(([value, label]) => ({ value, label }))] }],
    columns: [
      { label: 'Laporan', render: (r) => html`<b>${r.judul}</b>${r.nomorDokumen ? html`<br><span class="muted small">No. ${r.nomorDokumen}</span>` : ''}` },
      { label: 'Jenis', render: (r) => (JENIS_ARSIP.find((j) => j[0] === r.jenisLaporan) || [0, r.jenisLaporan])[1] },
      { label: 'Periode', render: (r) => (r.periodeMulai ? `${tanggal(r.periodeMulai)} – ${tanggal(r.periodeSelesai)}` : '—') },
      { label: 'Dibuat', render: (r) => html`${formatDateTime(r.createdAt)}<br><span class="muted small">${r.pembuat}</span>` },
    ],
    rowActions: (r) => html`<button class="btn btn-small" data-view="${r.arsipId}">Lihat & cetak</button>${isAdmin ? html`<button class="btn btn-small btn-ghost" data-del="${r.arsipId}">Hapus</button>` : ''}`,
    bindActions: (root) => {
      $all('[data-view]', root).forEach((b) => b.addEventListener('click', () => withBusy(b, async () => {
        try {
          const a = (await api('archive.get', { arsipId: b.dataset.view })).item;
          const d = document.createElement('dialog');
          d.className = 'dialog dialog-doc';
          d.innerHTML = `<div class="dlg">${String(html`<h2 class="dialog-title">${a.judul}</h2>`)}<div class="doc-preview">${sanitizeHtml(a.html)}</div>${String(html`<div class="dialog-actions"><button type="button" class="btn btn-ghost" data-close>Tutup</button><button type="button" class="btn" data-wd>Unduh Word</button><button type="button" class="btn btn-primary" data-pr>Cetak / PDF</button></div>`)}</div>`;
          document.body.appendChild(d);
          d.addEventListener('close', () => d.remove());
          $('[data-close]', d).addEventListener('click', () => d.close());
          // Dialog modal harus ditutup dulu: selama terbuka, browser mencetak halaman kosong.
          $('[data-pr]', d).addEventListener('click', () => { const doc = sanitizeHtml(a.html); d.close(); setTimeout(() => printDoc(doc), 50); });
          $('[data-wd]', d).addEventListener('click', () => downloadWord(sanitizeHtml(a.html), a.judul));
          d.showModal();
        } catch (ex) { toast(ex.message, 'error'); }
      })));
      $all('[data-del]', root).forEach((b) => b.addEventListener('click', async () => {
        if (!(await dialog({ title: 'Hapus arsip?', body: html`<p>Arsip dihapus dari daftar dan berkasnya dipindahkan ke sampah Drive.</p>`, confirmText: 'Hapus', danger: true }))) return;
        try { await save('archive.delete', { arsipId: b.dataset.del }); list.reload(); } catch (ex) { toast(ex.message, 'error'); }
      }));
    },
    emptyText: 'Belum ada laporan yang diarsipkan', emptyHint: 'Tekan "Arsipkan" pada halaman laporan mana pun untuk menyimpan salinannya di sini.',
  });
}

// =============================================================== Pengaturan cetak (6.6)
export async function renderPrintSettings(main, { session }) {
  document.title = `Pengaturan Cetak — ${CONFIG.APP_NAME}`;
  invalidatePrintSettings();
  const s = await printSettings();
  const isAdmin = session.user.role === 'admin';
  const fields = [
    { name: 'cetakKertas', label: 'Ukuran kertas', type: 'select', options: [['A4', 'A4 (210 × 297 mm)'], ['F4', 'F4 / folio (215 × 330 mm)']] },
    { name: 'cetakBarisKop', label: 'Baris kedua kop', placeholder: 'Kosongkan untuk memakai alamat sekolah; mis. Jl. Merdeka 1, Telp. (0274) 123456' },
    { name: 'cetakKotaTtd', label: 'Kota pada tanggal tanda tangan', placeholder: s.kabupatenKota || 'mis. Sleman' },
    { name: 'cetakTtdKiri', label: 'Tanda tangan kiri', type: 'select', options: [['kepala_sekolah', 'Mengetahui, Kepala Sekolah'], ['tidak', 'Tidak ada']] },
    { name: 'cetakTtdKanan', label: 'Tanda tangan kanan', type: 'select', options: [['kepala_perpustakaan', 'Kepala Perpustakaan'], ['petugas', 'Petugas yang mencetak'], ['tidak', 'Tidak ada']] },
    { name: 'cetakNomorDokumen', label: 'Nomor dokumen', type: 'select', options: [['false', 'Tidak dipakai'], ['true', 'Beri nomor otomatis saat diarsipkan']] },
    { name: 'cetakFormatNomor', label: 'Format nomor', placeholder: '{no}/PERPUS/{romawi}/{tahun}', hint: '{no} urutan per tahun, {romawi} bulan romawi, {bulan} bulan angka, {tahun} tahun' },
    { name: 'cetakCatatanKaki', label: 'Catatan kaki', type: 'textarea', full: true },
  ];
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pengaturan', title: 'Pengaturan Cetak', subtitle: 'Kop, tanda tangan, nomor dokumen, dan catatan kaki untuk semua laporan dan dokumen yang dicetak. Nama sekolah, kepala sekolah, dan NIP diambil dari Profil & Aturan.' })}
    <div class="grid-2 align-start">
      <section class="card"><form id="f" class="form-grid" novalidate>
        ${fields.map((f) => html`<label class="field ${f.full ? 'full' : ''}"><span>${f.label}</span>${f.type === 'select'
          ? html`<select name="${f.name}" ${isAdmin ? '' : 'disabled'}>${f.options.map(([v, l]) => html`<option value="${v}" ${String(s[f.name]) === v ? 'selected' : ''}>${l}</option>`)}</select>`
          : f.type === 'textarea' ? html`<textarea name="${f.name}" rows="3" ${isAdmin ? '' : 'readonly'}>${s[f.name] || ''}</textarea>`
          : html`<input name="${f.name}" value="${s[f.name] || ''}" placeholder="${f.placeholder || ''}" ${isAdmin ? '' : 'readonly'}>`}${f.hint ? html`<small class="hint">${f.hint}</small>` : ''}</label>`)}
        <div class="form-alert alert alert-error full" hidden></div>
        ${isAdmin ? html`<div class="full"><button class="btn btn-primary" type="submit">Simpan</button> <button class="btn" type="button" id="test">Cetak contoh</button></div>` : html`<p class="muted full">Hanya admin yang dapat mengubah pengaturan cetak.</p>`}
      </form></section>
      <section class="card"><h2>Pratinjau</h2><div id="pv" class="doc-preview small-preview"></div></section>
    </div></div>`);
  const preview = async () => mount($('#pv', main), html([String(await docPage({ title: 'CONTOH JUDUL LAPORAN', periode: 'Periode 01/07/2026 s.d. 31/12/2026', sumber: 'contoh', body: tbl(['No', 'Uraian', 'Jumlah'], [[1, 'Contoh baris', '10']]) })).split('{{NOMOR_DOKUMEN}}').join('001/PERPUS/XII/2026')]));
  preview();
  $('#f', main).addEventListener('submit', (e) => {
    e.preventDefault();
    const values = {};
    fields.forEach((f) => { values[f.name] = e.target.elements[f.name].value.trim(); });
    withBusy($('[type=submit]', e.target), async () => {
      try { await save('settings.update', { values }); invalidatePrintSettings(); toast('Pengaturan cetak disimpan.', 'success'); preview(); }
      catch (ex) { const a = $('.form-alert', main); a.textContent = ex.message; a.hidden = false; }
    });
  });
  $('#test', main)?.addEventListener('click', async () => printDoc(await docPage({ title: 'CONTOH JUDUL LAPORAN', periode: 'Periode contoh', sumber: 'contoh', body: tbl(['No', 'Uraian', 'Jumlah'], [[1, 'Contoh baris', '10']]) })));
}

// =============================================================== Backup & pemulihan (PRD 11)
export function renderBackup(main, { session }) {
  document.title = `Backup dan Pemulihan — ${CONFIG.APP_NAME}`;
  if (session.user.role !== 'admin') {
    mount(main, html`<div class="page">${pageHead({ crumb: 'Pengaturan', title: 'Backup dan Pemulihan' })}<div class="alert alert-info">Menu ini hanya untuk admin.</div></div>`);
    return;
  }
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pengaturan', title: 'Backup dan Pemulihan', subtitle: 'Salinan utuh spreadsheet sekolah disimpan di folder Google Drive privat. Setiap backup langsung diuji dengan membuka salinannya.',
      actions: html`<button class="btn btn-primary" id="now">Backup sekarang</button>` })}
    <div id="sum"></div><div id="list"></div>
    <section class="card"><h2>Tentang pemulihan</h2><ul class="small">
      <li>Pemulihan mengganti data saat ini dengan isi backup. Sebelum itu, aplikasi otomatis membuat backup pengaman dari kondisi sekarang.</li>
      <li>Akun petugas, sesi login, log aktivitas, dan riwayat backup tidak ikut diganti.</li>
      <li>Backup lama tidak dihapus otomatis. Hapus manual bila Drive mulai penuh.</li></ul></section></div>`);
  let list;
  const summary = (res) => mount($('#sum', main), html`<section class="stats">
    ${stat(res.backupTerakhir ? formatDateTime(res.backupTerakhir) : 'belum pernah', 'Backup berhasil terakhir')}
    ${stat(res.total, 'Riwayat backup')}
    <div class="stat"><div class="stat-value">${res.terjadwal ? tone('ok', 'Aktif') : tone('muted', 'Mati')} <button type="button" class="btn btn-small" id="sched">${res.terjadwal ? 'Matikan' : 'Aktifkan'}</button></div><div class="stat-label">Backup mingguan otomatis (Minggu 02.00)</div></div></section>`);
  const bindSched = (res) => $('#sched', main)?.addEventListener('click', async () => {
    try { await save('backup.schedule', { aktif: !res.terjadwal }); toast(res.terjadwal ? 'Backup otomatis dimatikan.' : 'Backup mingguan diaktifkan.', 'success'); list.reload(); } catch (ex) { toast(ex.message, 'error'); }
  });
  list = createListView($('#list', main), {
    action: 'backup.list', searchPlaceholder: 'Cari keterangan…',
    filters: [{ name: 'status', label: 'Status', value: '', options: [{ value: '', label: 'Semua' }, { value: 'berhasil', label: 'Berhasil' }, { value: 'gagal', label: 'Gagal' }, { value: 'dihapus', label: 'Dihapus' }] }],
    columns: [
      { label: 'Waktu', render: (r) => formatDateTime(r.waktu) },
      { label: 'Status', render: (r) => tone({ berhasil: 'ok', gagal: 'danger', dihapus: 'muted' }[r.status] || 'muted', r.status) },
      { label: 'Keterangan', render: (r) => html`<span class="small">${r.keterangan}</span>` },
      { label: 'Oleh', render: (r) => r.pembuat || '—' },
    ],
    rowActions: (r) => (r.status === 'dihapus' || !r.fileId ? '' : html`<button class="btn btn-small" data-verify="${r.backupId}">Uji pulih</button><button class="btn btn-small" data-restore="${r.backupId}">Pulihkan</button><button class="btn btn-small btn-ghost" data-del="${r.backupId}">Hapus</button>`),
    bindActions: (root, items) => {
      api('backup.list', { pageSize: 1 }).then((res) => { summary(res); bindSched(res); });
      $all('[data-verify]', root).forEach((b) => b.addEventListener('click', () => withBusy(b, async () => {
        try { const r = await save('backup.verify', { backupId: b.dataset.verify }); toast(r.ok ? `Backup dapat dibuka: ${r.ringkas}.` : `Backup bermasalah: ${r.ringkas}`, r.ok ? 'success' : 'error'); list.reload(); } catch (ex) { toast(ex.message, 'error'); }
      })));
      $all('[data-restore]', root).forEach((b) => b.addEventListener('click', async () => {
        const it = items.find((x) => x.backupId === b.dataset.restore);
        const r = await formDialog({ title: 'Pulihkan data dari backup?', danger: true, submitText: 'Pulihkan sekarang',
          intro: html`<p>Data saat ini akan <b>diganti</b> dengan isi backup <b>${formatDateTime(it.waktu)}</b>. Transaksi setelah waktu itu akan hilang dari data aktif (tetap ada di backup pengaman yang dibuat otomatis).</p><p>Ketik <b>PULIHKAN</b> untuk melanjutkan.</p>`,
          fields: [{ name: 'konfirmasi', label: 'Konfirmasi', req: true, full: true }],
          onSubmit: (v, o) => save('backup.restore', { backupId: it.backupId, konfirmasi: v.konfirmasi }, o.requestId) });
        if (r) { toast(`Data dipulihkan. Backup pengaman: ${formatDateTime(r.pengaman.waktu)}.`, 'success'); list.reload(); }
      }));
      $all('[data-del]', root).forEach((b) => b.addEventListener('click', async () => {
        if (!(await dialog({ title: 'Hapus file backup?', body: html`<p>File backup dipindahkan ke sampah Google Drive (dapat dipulihkan dari sampah selama 30 hari). Riwayatnya tetap tercatat.</p>`, confirmText: 'Hapus', danger: true }))) return;
        try { await save('backup.delete', { backupId: b.dataset.del }); list.reload(); } catch (ex) { toast(ex.message, 'error'); }
      }));
    },
    emptyText: 'Belum ada backup', emptyHint: 'Tekan "Backup sekarang" untuk membuat salinan pertama.',
  });
  $('#now', main).addEventListener('click', (e) => withBusy(e.target, async () => {
    try { const r = await save('backup.create'); toast(r.item.status === 'berhasil' ? 'Backup berhasil dan sudah diuji.' : `Backup gagal: ${r.item.keterangan}`, r.item.status === 'berhasil' ? 'success' : 'error'); list.reload(); }
    catch (ex) { toast(ex.message, 'error'); }
  }));
}
