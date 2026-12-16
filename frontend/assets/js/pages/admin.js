// Tahap 3 — administrasi perpustakaan: program kerja, kegiatan & dokumentasi, evaluasi, peringkat pembaca,
// sarana-prasarana, petugas & pelatihan, jurnal harian, kerja sama, dokumen kelembagaan.
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { html, mount, $, $all, toast, dialog, withBusy } from '../ui.js';
import { pageHead, createListView, formDialog, save, tanggal, rupiah, openFile, readFilePayload, FILE_ACCEPT } from '../components.js';
import { printSettings, invalidatePrintSettings, docPage, printDoc, bindDocButtons, docButtons, tbl, rangeBar, periodeText, angka, today } from '../doc.js';

const tone = (t, text) => html`<span class="pill pill-${t}">${text}</span>`;
const opts = (pairs) => pairs.map(([value, label]) => ({ value, label }));
const lbl = (pairs, v) => (pairs.find((p) => p[0] === v) || [v, v || '—'])[1];
const periode = (a, b) => (a || b ? `${tanggal(a)} – ${tanggal(b)}` : '—');
const all = async (action, payload = {}) => (await api(action, { pageSize: 500, ...payload })).items;
const IMG_ACCEPT = 'image/jpeg,image/png,image/webp';

/**
 * Halaman daftar + formulir generik untuk modul administrasi.
 * cfg: { res, idField, noun, title, crumb, subtitle, columns, filters, fields(item) → fields, toForm(item), searchPlaceholder,
 *        fileField, fileLabel, fileAccept, extraActions(r), bindExtra(root, items), headActions, emptyText, emptyHint, top, session, canDelete(r) }
 */
function crudPage(main, cfg) {
  document.title = `${cfg.title} — ${CONFIG.APP_NAME}`;
  const isAdmin = cfg.session?.user?.role === 'admin';
  mount(main, html`<div class="page">
    ${pageHead({ crumb: cfg.crumb, title: cfg.title, subtitle: cfg.subtitle,
      actions: html`${cfg.headActions || ''}<button class="btn btn-primary" id="add">+ ${cfg.addLabel || cfg.noun}</button>` })}
    <div id="top"></div><div id="list"></div></div>`);
  const canDelete = cfg.canDelete || (() => isAdmin);
  const list = createListView($('#list', main), {
    action: `${cfg.res}.list`, searchPlaceholder: cfg.searchPlaceholder, filters: cfg.filters, columns: cfg.columns,
    payload: cfg.payload, emptyText: cfg.emptyText, emptyHint: cfg.emptyHint, pageSize: cfg.pageSize,
    rowActions: (r) => html`${cfg.extraActions ? cfg.extraActions(r) : ''}
      ${cfg.fileField && r.adaBerkas ? html`<button class="btn btn-small" data-file="${r[cfg.idField]}">${cfg.fileButton || 'Berkas'}</button>` : ''}
      <button class="btn btn-small" data-edit="${r[cfg.idField]}">Ubah</button>
      ${canDelete(r) ? html`<button class="btn btn-small btn-ghost" data-del="${r[cfg.idField]}" aria-label="Hapus">Hapus</button>` : ''}`,
    bindActions: (root, items) => {
      const find = (id) => items.find((x) => x[cfg.idField] === id);
      $all('[data-edit]', root).forEach((b) => b.addEventListener('click', () => openForm(find(b.dataset.edit))));
      $all('[data-file]', root).forEach((b) => b.addEventListener('click', () => withBusy(b, () => openFile(`${cfg.res}.file`, { [cfg.idField]: b.dataset.file }).catch((e) => toast(e.message, 'error')))));
      $all('[data-del]', root).forEach((b) => b.addEventListener('click', async () => {
        if (!(await dialog({ title: `Hapus ${cfg.noun.toLowerCase()}?`, body: html`<p>Data ini akan dihapus${cfg.fileField ? ' beserta berkas lampirannya (berkas dipindahkan ke sampah Drive)' : ''}.</p>`, confirmText: 'Hapus', danger: true }))) return;
        try { await save(`${cfg.res}.delete`, { [cfg.idField]: b.dataset.del }); toast('Dihapus.', 'success'); list.reload(); cfg.afterSave?.(); } catch (ex) { toast(ex.message, 'error'); }
      }));
      cfg.bindExtra?.(root, items, list);
    },
  });
  async function openForm(item) {
    const fields = await cfg.fields(item);
    if (cfg.fileField) fields.push({ name: 'berkas', label: cfg.fileLabel || 'Lampiran (opsional)', type: 'file', full: true, accept: cfg.fileAccept, current: !!item?.adaBerkas, hint: `${cfg.fileAccept === IMG_ACCEPT ? 'JPG/PNG/WebP' : 'JPG/PNG/PDF/Word/Excel'}, maks 5 MB. Disimpan privat di Google Drive sekolah.` });
    const r = await formDialog({
      title: item ? `Ubah ${cfg.noun.toLowerCase()}` : `Tambah ${cfg.noun.toLowerCase()}`, wide: true, intro: cfg.intro, fields,
      values: item ? (cfg.toForm ? cfg.toForm(item) : item) : (cfg.defaults ? cfg.defaults() : {}),
      onSubmit: (v, o) => {
        const p = { ...v };
        if (!p.berkas) delete p.berkas;
        return save(`${cfg.res}.${item ? 'update' : 'create'}`, item ? { ...p, [cfg.idField]: item[cfg.idField] } : p, o.requestId);
      },
    });
    if (r) { toast('Tersimpan.', 'success'); list.reload(); cfg.afterSave?.(); }
  }
  $('#add', main).addEventListener('click', () => openForm(null));
  return { list, openForm, top: $('#top', main) };
}

// =============================================================== Program kerja (5.15)
const STATUS_PROGRAM = [['rencana', 'Rencana'], ['berjalan', 'Berjalan'], ['selesai', 'Selesai'], ['batal', 'Batal']];
const TONE_PROGRAM = { rencana: 'muted', berjalan: 'info', selesai: 'ok', batal: 'danger' };
const JANGKA = [['jangka_pendek', 'Jangka pendek'], ['jangka_panjang', 'Jangka panjang']];

export function renderPrograms(main, { session }) {
  crudPage(main, {
    session, res: 'programs', idField: 'programId', noun: 'Program', title: 'Program Kerja', crumb: 'Program dan Kegiatan',
    subtitle: 'Rencana jangka pendek dan jangka panjang perpustakaan beserta indikator, target, dan penanggung jawab. Anggaran hanya catatan, bukan pembukuan resmi.',
    headActions: docButtons(false),
    searchPlaceholder: 'Cari program, penanggung jawab…',
    filters: [{ name: 'status', label: 'Status', value: '', options: [{ value: '', label: 'Semua status' }, ...opts(STATUS_PROGRAM)] },
      { name: 'jenisPeriode', label: 'Jangka', value: '', options: [{ value: '', label: 'Semua jangka' }, ...opts(JANGKA)] }],
    columns: [
      { label: 'Program', render: (r) => html`<b>${r.nama}</b>${r.tujuan ? html`<br><span class="muted small">${r.tujuan}</span>` : ''}` },
      { label: 'Periode', render: (r) => html`${periode(r.periodeMulai, r.periodeSelesai)}<br><span class="muted small">${lbl(JANGKA, r.jenisPeriode)}</span>` },
      { label: 'Penanggung jawab', render: (r) => r.penanggungJawab || '—' },
      { label: 'Indikator / target', render: (r) => html`<span class="small">${r.indikator || ''}${r.target ? html`<br><b>Target:</b> ${r.target}` : ''}</span>` },
      { label: 'Kegiatan', cls: 'num', render: (r) => `${r.kegiatanTerlaksana}/${r.jumlahKegiatan}` },
      { label: 'Anggaran', cls: 'num', render: (r) => (r.anggaran === '' ? '—' : rupiah(r.anggaran)) },
      { label: 'Status', render: (r) => tone(TONE_PROGRAM[r.status], lbl(STATUS_PROGRAM, r.status)) },
    ],
    emptyText: 'Belum ada program kerja', emptyHint: 'Mulai dengan program tahunan, mis. Gerakan Literasi Sekolah atau pengembangan koleksi.',
    fields: async () => [
      { name: 'nama', label: 'Nama program', req: true, full: true },
      { name: 'jenisPeriode', label: 'Jangka', type: 'select', placeholderOption: false, options: opts(JANGKA) },
      { name: 'status', label: 'Status', type: 'select', placeholderOption: false, options: opts(STATUS_PROGRAM) },
      { name: 'periodeMulai', label: 'Mulai', type: 'date', req: true },
      { name: 'periodeSelesai', label: 'Selesai', type: 'date', req: true },
      { name: 'penanggungJawab', label: 'Penanggung jawab' },
      { name: 'anggaran', label: 'Anggaran (Rp, opsional)', type: 'number', min: 0 },
      { name: 'tujuan', label: 'Tujuan', type: 'textarea', full: true, rows: 2 },
      { name: 'sasaran', label: 'Sasaran', full: true },
      { name: 'indikator', label: 'Indikator keberhasilan', type: 'textarea', full: true, rows: 2 },
      { name: 'target', label: 'Target', full: true },
      { name: 'rencanaWaktu', label: 'Rencana waktu pelaksanaan', full: true, placeholder: 'mis. Setiap Senin pagi, Agustus–Mei' },
    ],
  });
  bindDocButtons(main, async () => {
    const items = await all('programs.list');
    return { jenis: 'pengelolaan', judul: 'Program Kerja Perpustakaan', content: await docPage({ title: 'PROGRAM KERJA PERPUSTAKAAN', sumber: 'menu Program Kerja',
      body: tbl(['No', 'Program', 'Tujuan / sasaran', 'Indikator & target', 'Waktu', 'Penanggung jawab', 'Anggaran'],
        items.filter((p) => p.status !== 'batal').map((p, i) => [i + 1, p.nama, [p.tujuan, p.sasaran].filter(Boolean).join(' — '), [p.indikator, p.target && `Target: ${p.target}`].filter(Boolean).join(' — '),
          p.rencanaWaktu || periode(p.periodeMulai, p.periodeSelesai), p.penanggungJawab, p.anggaran === '' ? '-' : rupiah(p.anggaran)])) }) };
  });
}

// =============================================================== Kegiatan literasi + dokumentasi (5.16)
const STATUS_KEG = [['rencana', 'Rencana'], ['terlaksana', 'Terlaksana'], ['batal', 'Batal']];
const TONE_KEG = { rencana: 'muted', terlaksana: 'ok', batal: 'danger' };
const jenisKegiatan = async () => String((await printSettings()).jenisKegiatan || '').split(',').map((x) => x.trim()).filter(Boolean);

export async function renderActivities(main, { session }) {
  const [jenis, programs] = await Promise.all([jenisKegiatan(), all('programs.list')]);
  const isAdmin = session.user.role === 'admin';
  const page = crudPage(main, {
    session, res: 'activities', idField: 'kegiatanId', noun: 'Kegiatan', title: 'Kegiatan Literasi', crumb: 'Program dan Kegiatan',
    subtitle: 'Kegiatan pembudayaan gemar membaca beserta peserta, hasil, kendala, tindak lanjut, dan foto/dokumen pendukung.',
    headActions: isAdmin ? html`<button class="btn" id="jenis">Atur jenis kegiatan</button>` : '',
    searchPlaceholder: 'Cari kegiatan, lokasi…',
    filters: [{ name: 'status', label: 'Status', value: '', options: [{ value: '', label: 'Semua status' }, ...opts(STATUS_KEG)] },
      { name: 'jenis', label: 'Jenis', value: '', options: [{ value: '', label: 'Semua jenis' }, ...jenis.map((j) => ({ value: j, label: j }))] },
      { name: 'programId', label: 'Program', value: '', options: [{ value: '', label: 'Semua program' }, ...programs.map((p) => ({ value: p.programId, label: p.nama }))] }],
    columns: [
      { label: 'Tanggal', render: (r) => tanggal(r.tanggal) },
      { label: 'Kegiatan', render: (r) => html`<b>${r.nama}</b><br><span class="muted small">${[r.jenis, r.lokasi].filter(Boolean).join(' · ')}</span>` },
      { label: 'Program', render: (r) => r.programNama || '—' },
      { label: 'Peserta', cls: 'num', render: (r) => (r.jumlahPeserta === '' ? '—' : angka(r.jumlahPeserta)) },
      { label: 'Foto/dok.', cls: 'num', render: (r) => r.jumlahDokumentasi },
      { label: 'Status', render: (r) => tone(TONE_KEG[r.status], lbl(STATUS_KEG, r.status)) },
    ],
    extraActions: (r) => html`<button class="btn btn-small" data-docs="${r.kegiatanId}">Dokumentasi</button>`,
    bindExtra: (root, items, list) => $all('[data-docs]', root).forEach((b) => b.addEventListener('click', () => docsDialog(items.find((x) => x.kegiatanId === b.dataset.docs), session, () => list.reload()))),
    emptyText: 'Belum ada kegiatan', emptyHint: 'Catat kegiatan seperti membaca 15 menit, lomba resensi, atau kunjungan kelas.',
    defaults: () => ({ tanggal: today(), status: 'terlaksana' }),
    fields: async () => [
      { name: 'nama', label: 'Nama kegiatan', req: true, full: true },
      { name: 'jenis', label: 'Jenis kegiatan', type: 'select', req: true, options: jenis.map((j) => ({ value: j, label: j })) },
      { name: 'tanggal', label: 'Tanggal', type: 'date', req: true },
      { name: 'status', label: 'Status', type: 'select', placeholderOption: false, options: opts(STATUS_KEG) },
      { name: 'programId', label: 'Bagian dari program', type: 'select', placeholder: '— tidak terkait program —', options: programs.map((p) => ({ value: p.programId, label: p.nama })) },
      { name: 'lokasi', label: 'Lokasi' },
      { name: 'sasaran', label: 'Sasaran/peserta', placeholder: 'mis. Siswa kelas 7' },
      { name: 'jumlahPeserta', label: 'Jumlah peserta', type: 'number', min: 0 },
      { name: 'deskripsi', label: 'Deskripsi', type: 'textarea', full: true, rows: 2 },
      { name: 'hasil', label: 'Hasil kegiatan', type: 'textarea', full: true, rows: 2 },
      { name: 'kendala', label: 'Kendala', type: 'textarea', rows: 2 },
      { name: 'tindakLanjut', label: 'Tindak lanjut', type: 'textarea', rows: 2 },
    ],
  });
  $('#jenis', main)?.addEventListener('click', async () => {
    const v = await formDialog({ title: 'Jenis kegiatan', intro: 'Pisahkan dengan koma. Jenis yang sudah dipakai kegiatan lama tetap tersimpan pada kegiatan tersebut.',
      fields: [{ name: 'jenisKegiatan', label: 'Daftar jenis', type: 'textarea', rows: 4, full: true, req: true }], values: { jenisKegiatan: jenis.join(', ') },
      onSubmit: (x, o) => save('settings.update', { values: { jenisKegiatan: x.jenisKegiatan.split(',').map((s) => s.trim()).filter(Boolean).join(',') } }, o.requestId) });
    if (v) { invalidatePrintSettings(); toast('Jenis kegiatan diperbarui.', 'success'); renderActivities(main, { session }); }
  });
  return page;
}

/** Dialog dokumentasi satu kegiatan: galeri + unggah beberapa berkas sekaligus. */
function docsDialog(k, session, onChange) {
  const d = document.createElement('dialog');
  d.className = 'dialog dialog-wide';
  d.innerHTML = String(html`<div class="dlg"><h2 class="dialog-title">Dokumentasi: ${k.nama}</h2><p class="muted small">${tanggal(k.tanggal)} · ${k.jenis}</p>
    <div id="g" class="gallery"><div class="boot">Memuat…</div></div>
    <form class="form-grid mt" novalidate><label class="field"><span>Tambah foto/dokumen</span><input type="file" name="f" multiple accept="${FILE_ACCEPT}"></label>
      <label class="field"><span>Keterangan</span><input name="ket" placeholder="mis. Pembukaan oleh kepala sekolah"></label>
      <div class="form-alert alert alert-error full" hidden></div>
      <div class="dialog-actions full"><button type="button" class="btn btn-ghost" data-close>Tutup</button><button type="submit" class="btn btn-primary">Unggah</button></div></form></div>`);
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  $('[data-close]', d).addEventListener('click', () => d.close());
  const load = async () => {
    const res = await api('docs.list', { refId: k.kegiatanId, pageSize: 100 });
    mount($('#g', d), res.items.length ? html`${res.items.map((x) => docCard(x, session))}` : html`<p class="muted">Belum ada dokumentasi.</p>`);
    bindDocCards($('#g', d), res.items, async () => { await load(); onChange(); });
  };
  $('form', d).addEventListener('submit', (e) => {
    e.preventDefault();
    const files = [...e.target.elements.f.files];
    const alertBox = $('.form-alert', d);
    alertBox.hidden = true;
    if (!files.length) { alertBox.textContent = 'Pilih minimal satu berkas.'; alertBox.hidden = false; return; }
    withBusy($('[type=submit]', d), async () => {
      try {
        for (const f of files) await save('docs.upload', { refId: k.kegiatanId, berkas: await readFilePayload(f), keterangan: e.target.elements.ket.value.trim() });
        e.target.reset(); toast(`${files.length} berkas diunggah.`, 'success'); await load(); onChange();
      } catch (ex) { alertBox.textContent = ex.message; alertBox.hidden = false; }
    });
  });
  d.showModal();
  load();
}

const docCard = (x, session) => html`<figure class="doc-card" data-id="${x.dokumentasiId}">
  <button type="button" class="thumb" data-open="${x.dokumentasiId}" aria-label="Buka ${x.namaFile}">${x.foto ? html`<span class="muted small">memuat…</span>` : html`<span class="file-ext">${(x.namaFile.split('.').pop() || 'file').toUpperCase()}</span>`}</button>
  <figcaption><b>${x.keterangan || x.namaFile}</b><br><span class="muted small">${x.kegiatanNama} · ${tanggal(x.kegiatanTanggal)}</span>
  ${session.user.role === 'admin' || x.createdBy === session.user.userId ? html`<br><button type="button" class="linklike small" data-rm="${x.dokumentasiId}">Hapus</button>` : ''}</figcaption></figure>`;

function bindDocCards(root, items, after) {
  $all('[data-open]', root).forEach((b) => b.addEventListener('click', () => openFile('docs.file', { dokumentasiId: b.dataset.open }).catch((e) => toast(e.message, 'error'))));
  $all('[data-rm]', root).forEach((b) => b.addEventListener('click', async () => {
    if (!(await dialog({ title: 'Hapus berkas dokumentasi?', body: html`<p>Berkas dipindahkan ke sampah Google Drive (dapat dipulihkan 30 hari).</p>`, confirmText: 'Hapus', danger: true }))) return;
    try { await save('docs.delete', { dokumentasiId: b.dataset.rm }); await after(); } catch (ex) { toast(ex.message, 'error'); }
  }));
  // Muat pratinjau foto satu per satu (berkas diambil lewat API karena folder Drive privat).
  (async () => {
    for (const x of items.filter((i) => i.foto)) {
      const btn = $(`[data-open="${x.dokumentasiId}"]`, root);
      if (!btn) continue;
      try {
        const f = await api('docs.file', { dokumentasiId: x.dokumentasiId });
        mount(btn, html`<img alt="${x.keterangan || x.namaFile}" src="data:${f.mimeType};base64,${f.data}">`);
      } catch { mount(btn, html`<span class="muted small">gagal memuat</span>`); }
    }
  })();
}

export async function renderDocumentation(main, { session }) {
  document.title = `Dokumentasi Kegiatan — ${CONFIG.APP_NAME}`;
  const kegiatan = await all('activities.list');
  let refId = '';
  let page = 1;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Program dan Kegiatan', title: 'Dokumentasi Kegiatan', subtitle: 'Foto dan dokumen pendukung semua kegiatan. Berkas disimpan privat di folder Google Drive sekolah dan hanya dibuka lewat aplikasi.',
      actions: html`<button class="btn btn-primary" id="add">+ Unggah</button>` })}
    <div class="fbar"><select id="k" aria-label="Kegiatan"><option value="">Semua kegiatan</option>${kegiatan.map((k) => html`<option value="${k.kegiatanId}">${tanggal(k.tanggal)} · ${k.nama}</option>`)}</select><span class="muted small" id="count"></span></div>
    <section class="card"><div id="g" class="gallery"></div><div class="pager" id="pg"></div></section></div>`);
  const load = async () => {
    const res = await api('docs.list', { refId, page, pageSize: 12 });
    $('#count', main).textContent = `${res.total} berkas`;
    mount($('#g', main), res.items.length ? html`${res.items.map((x) => docCard(x, session))}` : html`<div class="empty empty-inline"><p><strong>Belum ada dokumentasi</strong></p><p class="muted">Unggah foto kegiatan di sini atau dari menu Kegiatan Literasi.</p></div>`);
    const pages = Math.max(1, Math.ceil(res.total / res.pageSize));
    mount($('#pg', main), html`<span></span><span><button class="btn btn-small" data-p="-1" ${page <= 1 ? 'disabled' : ''}>‹ Sebelumnya</button> <span class="muted small">${page} / ${pages}</span> <button class="btn btn-small" data-p="1" ${page >= pages ? 'disabled' : ''}>Berikutnya ›</button></span>`);
    $all('[data-p]', main).forEach((b) => b.addEventListener('click', () => { page += +b.dataset.p; load(); }));
    bindDocCards($('#g', main), res.items, load);
  };
  $('#k', main).addEventListener('change', (e) => { refId = e.target.value; page = 1; load(); });
  $('#add', main).addEventListener('click', async () => {
    if (!kegiatan.length) { toast('Catat kegiatannya dulu di menu Kegiatan Literasi.', 'info'); return; }
    const r = await formDialog({ title: 'Unggah dokumentasi', fields: [
      { name: 'refId', label: 'Kegiatan', type: 'select', req: true, full: true, options: kegiatan.map((k) => ({ value: k.kegiatanId, label: `${tanggal(k.tanggal)} · ${k.nama}` })) },
      { name: 'berkas', label: 'Foto / dokumen', type: 'file', req: true, full: true, hint: 'Maks 5 MB per berkas. Untuk banyak foto sekaligus, gunakan tombol Dokumentasi di menu Kegiatan.' },
      { name: 'keterangan', label: 'Keterangan', full: true }], values: { refId },
      onSubmit: (v, o) => { if (!v.berkas) throw new Error('Pilih berkas terlebih dahulu.'); return save('docs.upload', v, o.requestId); } });
    if (r) { toast('Diunggah.', 'success'); load(); }
  });
  load();
}

// =============================================================== Evaluasi & tindak lanjut (5.17)
const STATUS_EVAL = [['belum', 'Belum ditindaklanjuti'], ['proses', 'Dalam proses'], ['selesai', 'Selesai']];
const TONE_EVAL = { belum: 'warn', proses: 'info', selesai: 'ok' };

export async function renderEvaluations(main, { session }) {
  const programs = await all('programs.list');
  crudPage(main, {
    session, res: 'evaluations', idField: 'evaluasiId', noun: 'Evaluasi', title: 'Evaluasi dan Tindak Lanjut', crumb: 'Program dan Kegiatan',
    subtitle: 'Bandingkan target dan realisasi, catat kendala dan rekomendasi, lalu pantau tindak lanjut sampai selesai.',
    headActions: docButtons(false),
    searchPlaceholder: 'Cari periode, indikator, penanggung jawab…',
    filters: [{ name: 'status', label: 'Status', value: '', options: [{ value: '', label: 'Semua status' }, ...opts(STATUS_EVAL)] },
      { name: 'programId', label: 'Program', value: '', options: [{ value: '', label: 'Semua program' }, ...programs.map((p) => ({ value: p.programId, label: p.nama }))] }],
    columns: [
      { label: 'Periode', render: (r) => r.periode },
      { label: 'Indikator', render: (r) => html`<b>${r.indikator}</b>${r.programNama ? html`<br><span class="muted small">${r.programNama}</span>` : ''}` },
      { label: 'Target → realisasi', render: (r) => html`${r.target || '—'} → ${r.realisasi || '—'}${r.capaian ? html`<br><b>${r.capaian}</b>` : ''}` },
      { label: 'Kendala / rekomendasi', render: (r) => html`<span class="small">${r.kendala || ''}${r.rekomendasi ? html`<br><i>${r.rekomendasi}</i>` : ''}</span>` },
      { label: 'Tindak lanjut', render: (r) => html`<span class="small">${r.tindakLanjut || '—'}</span><br><span class="muted small">${r.penanggungJawab || ''}${r.tenggat ? ` · tenggat ${tanggal(r.tenggat)}` : ''}</span>${r.terlambat ? html` ${tone('danger', 'lewat tenggat')}` : ''}` },
      { label: 'Status', render: (r) => tone(TONE_EVAL[r.status], lbl(STATUS_EVAL, r.status)) },
    ],
    emptyText: 'Belum ada evaluasi',
    fields: async () => [
      { name: 'periode', label: 'Periode evaluasi', req: true, placeholder: 'mis. Semester Ganjil 2026/2027' },
      { name: 'programId', label: 'Program', type: 'select', placeholder: '— umum —', options: programs.map((p) => ({ value: p.programId, label: p.nama })) },
      { name: 'indikator', label: 'Indikator yang dievaluasi', req: true, full: true },
      { name: 'target', label: 'Target' }, { name: 'realisasi', label: 'Realisasi' },
      { name: 'capaian', label: 'Capaian', placeholder: 'mis. 85% atau Tercapai' },
      { name: 'status', label: 'Status tindak lanjut', type: 'select', placeholderOption: false, options: opts(STATUS_EVAL) },
      { name: 'kendala', label: 'Kendala', type: 'textarea', rows: 2 }, { name: 'rekomendasi', label: 'Rekomendasi', type: 'textarea', rows: 2 },
      { name: 'tindakLanjut', label: 'Tindak lanjut', type: 'textarea', full: true, rows: 2 },
      { name: 'penanggungJawab', label: 'Penanggung jawab' }, { name: 'tenggat', label: 'Tenggat', type: 'date' },
    ],
  });
  bindDocButtons(main, async () => {
    const items = await all('evaluations.list');
    return { jenis: 'pengelolaan', judul: 'Evaluasi Program dan Tindak Lanjut', content: await docPage({ title: 'EVALUASI PROGRAM DAN TINDAK LANJUT', sumber: 'menu Evaluasi dan Tindak Lanjut',
      body: tbl(['No', 'Periode', 'Indikator', 'Target', 'Realisasi', 'Capaian', 'Kendala', 'Rekomendasi / tindak lanjut', 'PJ & tenggat', 'Status'],
        items.map((e, i) => [i + 1, e.periode, e.indikator, e.target, e.realisasi, e.capaian, e.kendala, [e.rekomendasi, e.tindakLanjut].filter(Boolean).join(' — '), `${e.penanggungJawab || ''}${e.tenggat ? ` (${tanggal(e.tenggat)})` : ''}`, lbl(STATUS_EVAL, e.status)])) }) };
  });
}

// =============================================================== Peringkat pembaca & kelas (5.39)
export async function renderRankings(main, { session }) {
  document.title = `Peringkat Pembaca — ${CONFIG.APP_NAME}`;
  const isAdmin = session.user.role === 'admin';
  const s = await printSettings();
  const kebijakan = s.peringkatTampil || 'penuh';
  const st = { basis: 'pinjam', kelompok: kebijakan === 'sembunyi' && !isAdmin ? 'kelas' : 'anggota', jenis: 'siswa', tampil: kebijakan === 'inisial' && !isAdmin ? 'inisial' : 'penuh', limit: 10, dari: '', sampai: '' };
  const BASIS = [['pinjam', 'Buku dipinjam'], ['kunjungan', 'Kunjungan']];
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Program dan Kegiatan', title: 'Peringkat Pembaca', subtitle: 'Apresiasi pembaca dan kelas teraktif berdasarkan peminjaman atau kunjungan. Buku paket tidak dihitung.',
      actions: html`<button class="btn" id="cert">Cetak sertifikat</button>${docButtons(false)}` })}
    <div id="range"></div>
    <div class="fbar">
      <select id="basis" aria-label="Dasar peringkat">${BASIS.map(([v, l]) => html`<option value="${v}">Berdasarkan: ${l}</option>`)}</select>
      <select id="kelompok" aria-label="Kelompok">${kebijakan === 'sembunyi' && !isAdmin ? '' : html`<option value="anggota">Per anggota</option>`}<option value="kelas" ${st.kelompok === 'kelas' ? 'selected' : ''}>Per kelas</option></select>
      <select id="jenis" aria-label="Jenis anggota"><option value="siswa">Siswa</option><option value="guru">Guru</option></select>
      <select id="tampil" aria-label="Tampilan nama" ${kebijakan === 'inisial' && !isAdmin ? 'disabled' : ''}><option value="penuh">Nama lengkap</option><option value="inisial" ${st.tampil === 'inisial' ? 'selected' : ''}>Inisial saja</option></select>
      <select id="limit" aria-label="Jumlah">${[10, 20, 50].map((n) => html`<option value="${n}">${n} teratas</option>`)}</select>
      ${isAdmin ? html`<label class="small muted">Kebijakan sekolah: <select id="kebijakan" aria-label="Kebijakan tampilan peringkat">
        <option value="penuh" ${kebijakan === 'penuh' ? 'selected' : ''}>tampilkan nama</option><option value="inisial" ${kebijakan === 'inisial' ? 'selected' : ''}>petugas hanya lihat inisial</option>
        <option value="sembunyi" ${kebijakan === 'sembunyi' ? 'selected' : ''}>petugas hanya lihat per kelas</option></select></label>` : ''}
    </div>
    <section class="card card-flush"><div id="out"><div class="boot">Memuat…</div></div></section></div>`);
  let data = null;
  const load = async () => {
    try { data = await api('rankings.get', st); } catch (ex) { toast(ex.message, 'error'); return; }
    const kelas = data.kelompok === 'kelas';
    mount($('#out', main), data.items.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th class="num">#</th><th>${kelas ? 'Kelas' : 'Nama'}</th>${kelas ? html`<th class="num">Siswa aktif</th><th class="num">Siswa yang ${data.basis === 'pinjam' ? 'meminjam' : 'berkunjung'}</th><th class="num">Rata-rata/siswa</th>` : html`<th>Kelas</th>`}<th class="num">${data.basis === 'pinjam' ? 'Buku dipinjam' : 'Kunjungan'}</th></tr></thead>
      <tbody>${data.items.map((r) => html`<tr><td class="num">${r.peringkat <= 3 ? html`<b>${r.peringkat}</b>` : r.peringkat}</td><td><b>${r.nama}</b></td>${kelas ? html`<td class="num">${r.jumlahSiswa}</td><td class="num">${r.anggotaAktif}</td><td class="num">${r.rataPerSiswa}</td>` : html`<td>${r.kelas || '—'}</td>`}<td class="num">${angka(r.jumlah)}</td></tr>`)}</tbody></table></div>`
      : html`<div class="empty empty-inline"><p><strong>Belum ada data pada periode ini</strong></p></div>`);
  };
  ['basis', 'kelompok', 'jenis', 'tampil', 'limit'].forEach((k) => $(`#${k}`, main).addEventListener('change', (e) => { st[k] = e.target.value; load(); }));
  $('#kebijakan', main)?.addEventListener('change', async (e) => {
    try { await save('settings.update', { values: { peringkatTampil: e.target.value } }); invalidatePrintSettings(); toast('Kebijakan tampilan peringkat disimpan.', 'success'); } catch (ex) { toast(ex.message, 'error'); }
  });
  rangeBar(main, (dari, sampai) => { st.dari = dari; st.sampai = sampai; load(); });
  const label = () => (data.basis === 'pinjam' ? 'Pembaca Teraktif' : 'Pengunjung Teraktif');
  bindDocButtons(main, async () => {
    if (!data) return null;
    const kelas = data.kelompok === 'kelas';
    return { jenis: 'peringkat', judul: `Peringkat ${kelas ? 'Kelas' : label()}`, dari: data.dari, sampai: data.sampai, content: await docPage({ title: `PERINGKAT ${kelas ? 'KELAS' : label().toUpperCase()}`, periode: periodeText(data.dari, data.sampai), sumber: data.basis === 'pinjam' ? 'transaksi peminjaman' : 'catatan kunjungan',
      body: tbl(['Peringkat', kelas ? 'Kelas' : 'Nama', ...(kelas ? ['Rata-rata/siswa'] : ['Kelas']), 'Jumlah'], data.items.map((r) => [r.peringkat, r.nama, kelas ? r.rataPerSiswa : r.kelas, r.jumlah])) }) };
  });
  $('#cert', main).addEventListener('click', async () => {
    if (!data?.items.length) { toast('Belum ada data peringkat.', 'info'); return; }
    const v = await formDialog({ title: 'Cetak sertifikat apresiasi', fields: [{ name: 'n', label: 'Untuk peringkat 1 sampai', type: 'number', min: 1, max: data.items.length, default: Math.min(3, data.items.length) },
      { name: 'acara', label: 'Dalam rangka', full: true, default: 'Program Gerakan Literasi Sekolah' }], submitText: 'Cetak', onSubmit: async (x) => x });
    if (!v) return;
    const p = await printSettings();
    const pages = await Promise.all(data.items.filter((r) => r.peringkat <= +v.n).map((r) => docPage({ title: 'SERTIFIKAT APRESIASI', nomor: true, sumber: data.basis === 'pinjam' ? 'transaksi peminjaman' : 'catatan kunjungan',
      body: html`<div class="cert"><p>Diberikan kepada</p><p class="cert-name">${r.nama}</p>${r.kelas && data.kelompok !== 'kelas' ? html`<p>Kelas ${r.kelas}</p>` : ''}
        <p>sebagai <b>Peringkat ${r.peringkat} ${data.kelompok === 'kelas' ? 'Kelas' : label()}</b><br>${p.namaPerpustakaan || 'Perpustakaan'} ${p.namaSekolah || ''}<br>${periodeText(data.dari, data.sampai)}${v.acara ? html`<br>dalam rangka ${v.acara}` : ''}</p>
        <p>dengan ${angka(r.jumlah)} ${data.basis === 'pinjam' ? 'buku dipinjam' : 'kunjungan'}.</p></div>` })));
    printDoc(pages.join(''));
  });
}

// =============================================================== Sarana-prasarana (5.18)
const KONDISI_SPR = [['baik', 'Baik'], ['rusak_ringan', 'Rusak ringan'], ['rusak_berat', 'Rusak berat']];
const KATEGORI_SPR = ['Ruang', 'Rak & penyimpanan', 'Meja & kursi', 'Komputer & TIK', 'Alat peraga & media', 'Perlengkapan layanan', 'Lainnya'];

export function renderFacilities(main, { session }) {
  crudPage(main, {
    session, res: 'facilities', idField: 'sarprasId', noun: 'Sarana', title: 'Sarana-Prasarana', crumb: 'Sarana dan Tenaga',
    subtitle: 'Catatan pendukung fasilitas perpustakaan. Tidak menggantikan sistem inventaris aset resmi sekolah/daerah.',
    headActions: docButtons(false),
    searchPlaceholder: 'Cari nama, lokasi…',
    filters: [{ name: 'kategori', label: 'Kategori', value: '', options: [{ value: '', label: 'Semua kategori' }, ...KATEGORI_SPR.map((k) => ({ value: k, label: k }))] },
      { name: 'kondisi', label: 'Kondisi', value: '', options: [{ value: '', label: 'Semua kondisi' }, ...opts(KONDISI_SPR)] },
      { name: 'status', label: 'Status', value: 'aktif', options: [{ value: 'aktif', label: 'Aktif' }, { value: 'tidak_aktif', label: 'Tidak aktif' }, { value: '', label: 'Semua' }] }],
    columns: [
      { label: 'Nama', render: (r) => html`<b>${r.nama}</b>${r.catatan ? html`<br><span class="muted small">${r.catatan}</span>` : ''}` },
      { label: 'Kategori', render: (r) => r.kategori },
      { label: 'Jumlah', cls: 'num', render: (r) => angka(r.jumlah) },
      { label: 'Kondisi', render: (r) => tone({ baik: 'ok', rusak_ringan: 'warn', rusak_berat: 'danger' }[r.kondisi], lbl(KONDISI_SPR, r.kondisi)) },
      { label: 'Lokasi', render: (r) => r.lokasi || '—' },
      { label: 'Tahun', render: (r) => r.tahunPerolehan || '—' },
    ],
    fileField: 'fotoFileId', fileLabel: 'Foto (opsional)', fileAccept: IMG_ACCEPT, fileButton: 'Foto',
    emptyText: 'Belum ada data sarana-prasarana', emptyHint: 'Catat ruang, rak, meja baca, komputer katalog, dan perlengkapan lain.',
    defaults: () => ({ kondisi: 'baik', status: 'aktif', jumlah: 1 }),
    fields: async () => [
      { name: 'nama', label: 'Nama fasilitas', req: true, full: true },
      { name: 'kategori', label: 'Kategori', type: 'select', req: true, options: KATEGORI_SPR.map((k) => ({ value: k, label: k })) },
      { name: 'jumlah', label: 'Jumlah', type: 'number', min: 0, req: true },
      { name: 'kondisi', label: 'Kondisi', type: 'select', placeholderOption: false, options: opts(KONDISI_SPR) },
      { name: 'lokasi', label: 'Lokasi' },
      { name: 'tahunPerolehan', label: 'Tahun perolehan', type: 'number', min: 1950, max: 2100 },
      { name: 'status', label: 'Status', type: 'select', placeholderOption: false, options: [{ value: 'aktif', label: 'Aktif' }, { value: 'tidak_aktif', label: 'Tidak aktif' }] },
      { name: 'catatan', label: 'Catatan', full: true },
    ],
  });
  bindDocButtons(main, async () => {
    const items = await all('facilities.list', { filters: { status: 'aktif' } });
    return { jenis: 'pengelolaan', judul: 'Data Sarana-Prasarana Perpustakaan', content: await docPage({ title: 'DATA SARANA-PRASARANA PERPUSTAKAAN', sumber: 'menu Sarana-Prasarana (catatan pendukung, bukan inventaris aset resmi)',
      body: tbl(['No', 'Nama', 'Kategori', 'Jumlah', 'Kondisi', 'Lokasi', 'Tahun'], items.map((x, i) => [i + 1, x.nama, x.kategori, x.jumlah, lbl(KONDISI_SPR, x.kondisi), x.lokasi, x.tahunPerolehan]),
        ['', 'Jumlah', '', angka(items.reduce((t, x) => t + (+x.jumlah || 0), 0)), '', '', '']) }) };
  });
}

// =============================================================== Petugas & pelatihan (5.19)
const PENUGASAN = ['ASN / PNS', 'PPPK', 'Guru dengan tugas tambahan', 'Honorer / GTT / PTT', 'Lainnya'];

export function renderStaff(main, { session }) {
  crudPage(main, {
    session, res: 'staff', idField: 'tenagaId', noun: 'Petugas', title: 'Data Petugas', crumb: 'Sarana dan Tenaga',
    subtitle: 'Tenaga perpustakaan dan pembagian tugasnya. Data ini terpisah dari akun login aplikasi.',
    headActions: docButtons(false),
    searchPlaceholder: 'Cari nama, jabatan…',
    filters: [{ name: 'status', label: 'Status', value: 'aktif', options: [{ value: 'aktif', label: 'Aktif' }, { value: 'nonaktif', label: 'Nonaktif' }, { value: '', label: 'Semua' }] }],
    columns: [
      { label: 'Nama', render: (r) => html`<b>${r.nama}</b>` },
      { label: 'Jabatan / tugas', render: (r) => r.jabatan },
      { label: 'Status penugasan', render: (r) => r.statusPenugasan || '—' },
      { label: 'Kualifikasi', render: (r) => r.kualifikasi || '—' },
      { label: 'Pelatihan', cls: 'num', render: (r) => html`<a href="#/modul/pelatihan">${r.jumlahPelatihan}</a>` },
      { label: 'Status', render: (r) => (r.status === 'aktif' ? tone('ok', 'Aktif') : tone('muted', 'Nonaktif')) },
    ],
    emptyText: 'Belum ada data petugas',
    defaults: () => ({ status: 'aktif' }),
    fields: async () => [
      { name: 'nama', label: 'Nama', req: true, full: true },
      { name: 'jabatan', label: 'Jabatan / tugas', req: true, placeholder: 'mis. Kepala perpustakaan; Layanan sirkulasi' },
      { name: 'statusPenugasan', label: 'Status penugasan', type: 'select', options: PENUGASAN.map((x) => ({ value: x, label: x })) },
      { name: 'kualifikasi', label: 'Kualifikasi pendidikan', placeholder: 'mis. S1 Ilmu Perpustakaan' },
      { name: 'status', label: 'Status', type: 'select', placeholderOption: false, options: [{ value: 'aktif', label: 'Aktif' }, { value: 'nonaktif', label: 'Nonaktif' }] },
    ],
  });
  bindDocButtons(main, async () => {
    const items = await all('staff.list', { filters: { status: 'aktif' } });
    return { jenis: 'pengelolaan', judul: 'Data Petugas dan Pembagian Tugas', content: await docPage({ title: 'DATA PETUGAS DAN PEMBAGIAN TUGAS', sumber: 'menu Data Petugas',
      body: tbl(['No', 'Nama', 'Jabatan / tugas', 'Status penugasan', 'Kualifikasi', 'Pelatihan diikuti'], items.map((x, i) => [i + 1, x.nama, x.jabatan, x.statusPenugasan, x.kualifikasi, x.jumlahPelatihan])) }) };
  });
}

export async function renderTrainings(main, { session }) {
  const staff = await all('staff.list');
  const staffOpts = staff.map((t) => ({ value: t.tenagaId, label: `${t.nama}${t.status === 'aktif' ? '' : ' (nonaktif)'}` }));
  crudPage(main, {
    session, res: 'trainings', idField: 'pelatihanId', noun: 'Pelatihan', title: 'Pelatihan', crumb: 'Sarana dan Tenaga',
    subtitle: 'Riwayat pengembangan kompetensi tenaga perpustakaan beserta bukti sertifikat.',
    headActions: docButtons(false),
    searchPlaceholder: 'Cari pelatihan, penyelenggara…',
    filters: [{ name: 'tenagaId', label: 'Petugas', value: '', options: [{ value: '', label: 'Semua petugas' }, ...staffOpts] }],
    columns: [
      { label: 'Tanggal', render: (r) => tanggal(r.tanggal) },
      { label: 'Petugas', render: (r) => r.namaTenaga },
      { label: 'Pelatihan', render: (r) => html`<b>${r.namaPelatihan}</b>${r.catatan ? html`<br><span class="muted small">${r.catatan}</span>` : ''}` },
      { label: 'Penyelenggara', render: (r) => r.penyelenggara || '—' },
      { label: 'Sertifikat', render: (r) => (r.adaBerkas ? tone('ok', 'Ada') : tone('muted', 'Belum')) },
    ],
    fileField: 'sertifikatFileId', fileLabel: 'Sertifikat (opsional)', fileButton: 'Sertifikat',
    emptyText: staff.length ? 'Belum ada data pelatihan' : 'Tambahkan petugas terlebih dahulu di menu Data Petugas',
    fields: async () => [
      { name: 'tenagaId', label: 'Petugas', type: 'select', req: true, options: staffOpts },
      { name: 'tanggal', label: 'Tanggal', type: 'date', req: true },
      { name: 'namaPelatihan', label: 'Nama pelatihan', req: true, full: true },
      { name: 'penyelenggara', label: 'Penyelenggara' },
      { name: 'catatan', label: 'Catatan', placeholder: 'mis. 32 JP, tingkat provinsi' },
    ],
  });
  bindDocButtons(main, async () => {
    const items = await all('trainings.list');
    return { jenis: 'pengelolaan', judul: 'Data Pelatihan Petugas', content: await docPage({ title: 'DATA PELATIHAN PETUGAS PERPUSTAKAAN', sumber: 'menu Pelatihan',
      body: tbl(['No', 'Nama petugas', 'Pelatihan', 'Tanggal', 'Penyelenggara', 'Keterangan', 'Sertifikat'], items.map((x, i) => [i + 1, x.namaTenaga, x.namaPelatihan, tanggal(x.tanggal), x.penyelenggara, x.catatan, x.adaBerkas ? 'Ada' : '-'])) }) };
  });
}

// =============================================================== Jurnal harian (5.38)
const KAT_JURNAL = [['pengolahan', 'Pengolahan'], ['layanan', 'Layanan'], ['pembinaan', 'Pembinaan'], ['administrasi', 'Administrasi'], ['lainnya', 'Lainnya']];

export function renderJournal(main, { session }) {
  document.title = `Jurnal Harian — ${CONFIG.APP_NAME}`;
  let bulan = today().slice(0, 7);
  let tab = 'entri';
  const me = session.user.userId;
  const isAdmin = session.user.role === 'admin';
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Sarana dan Tenaga', title: 'Jurnal Harian', subtitle: 'Catatan kegiatan harian petugas. Isian otomatis mengambil angka dari aktivitas di aplikasi; periksa dan sunting sebelum disimpan.',
      actions: html`<button class="btn" id="auto">Isi otomatis dari aktivitas</button><button class="btn btn-primary" id="add">+ Entri</button>` })}
    <div class="fbar"><label class="small">Bulan <input type="month" id="bulan" value="${bulan}"></label></div>
    <nav class="tabs"><button type="button" class="is-active" data-t="entri">Entri</button><button type="button" data-t="rekap">Rekap bulanan</button></nav>
    <div id="body" class="mt"></div></div>`);
  let list;
  const showEntri = () => {
    list = createListView($('#body', main), {
      action: 'journal.list', payload: () => ({ bulan }), searchPlaceholder: 'Cari uraian…',
      filters: [{ name: 'userId', label: 'Petugas', value: isAdmin ? '' : me, options: [{ value: '', label: 'Semua petugas' }, { value: me, label: 'Entri saya' }] },
        { name: 'kategori', label: 'Kategori', value: '', options: [{ value: '', label: 'Semua kategori' }, ...opts(KAT_JURNAL)] }],
      columns: [
        { label: 'Tanggal', render: (r) => tanggal(r.tanggal) },
        { label: 'Petugas', render: (r) => r.namaSnapshot },
        { label: 'Kategori', render: (r) => lbl(KAT_JURNAL, r.kategori) },
        { label: 'Uraian', render: (r) => html`${r.uraian}${r.otomatis ? html` ${tone('muted', 'otomatis')}` : ''}` },
        { label: 'Volume', cls: 'num', render: (r) => (r.volume === '' ? '—' : `${angka(r.volume)} ${r.satuan || ''}`) },
      ],
      rowActions: (r) => (isAdmin || r.userId === me ? html`<button class="btn btn-small" data-edit="${r.jurnalId}">Ubah</button><button class="btn btn-small btn-ghost" data-del="${r.jurnalId}">Hapus</button>` : ''),
      bindActions: (root, items) => {
        $all('[data-edit]', root).forEach((b) => b.addEventListener('click', () => entryForm(items.find((x) => x.jurnalId === b.dataset.edit))));
        $all('[data-del]', root).forEach((b) => b.addEventListener('click', async () => {
          if (!(await dialog({ title: 'Hapus entri jurnal?', confirmText: 'Hapus', danger: true, body: html`<p>Entri ini akan dihapus.</p>` }))) return;
          try { await save('journal.delete', { jurnalId: b.dataset.del }); list.reload(); } catch (ex) { toast(ex.message, 'error'); }
        }));
      },
      emptyText: 'Belum ada entri jurnal bulan ini', emptyHint: 'Gunakan "Isi otomatis dari aktivitas" untuk mengambil angka layanan hari ini.',
    });
  };
  const showRekap = async () => {
    mount($('#body', main), html`<div class="boot">Memuat…</div>`);
    const r = await api('journal.recap', { bulan });
    mount($('#body', main), html`<div class="page-actions">${docButtons(false)}</div>
      ${r.petugas.length ? r.petugas.map((p) => html`<section class="card mt"><h2>${p.nama}</h2><p class="muted small">${p.entri} entri pada ${p.hariTercatat} hari</p>
        <table class="table"><thead><tr><th>Kategori</th><th class="num">Entri</th><th>Volume</th></tr></thead>
        <tbody>${p.perKategori.map((k) => html`<tr><td>${lbl(KAT_JURNAL, k.kategori)}</td><td class="num">${k.entri}</td><td>${Object.entries(k.volume).map(([sat, v]) => `${angka(v)} ${sat}`).join(', ') || '—'}</td></tr>`)}</tbody></table></section>`)
      : html`<div class="empty empty-inline"><p><strong>Belum ada entri pada bulan ini</strong></p></div>`}`);
    bindDocButtons($('#body', main), async () => {
      const [y, m] = bulan.split('-');
      const namaBulan = new Date(+y, +m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
      return { jenis: 'jurnal', judul: `Rekap Jurnal Harian Petugas ${namaBulan}`, dari: `${bulan}-01`, sampai: `${bulan}-${new Date(+y, +m, 0).getDate()}`,
        content: await docPage({ title: 'REKAP JURNAL HARIAN PETUGAS PERPUSTAKAAN', periode: `Bulan ${namaBulan}`, sumber: 'menu Jurnal Harian',
          body: html`${r.petugas.map((p) => html`<h3>${p.nama} — ${p.entri} entri, ${p.hariTercatat} hari</h3>${tbl(['Kategori', 'Entri', 'Volume'], p.perKategori.map((k) => [lbl(KAT_JURNAL, k.kategori), k.entri, Object.entries(k.volume).map(([sat, v]) => `${angka(v)} ${sat}`).join(', ')]))}`)}
            <h3>Rincian</h3>${tbl(['Tanggal', 'Petugas', 'Kategori', 'Uraian', 'Volume'], r.entri.map((e) => [tanggal(e.tanggal), e.namaSnapshot, lbl(KAT_JURNAL, e.kategori), e.uraian, e.volume === '' ? '' : `${e.volume} ${e.satuan || ''}`]))}` }) };
    });
  };
  const show = () => { $all('[data-t]', main).forEach((b) => b.classList.toggle('is-active', b.dataset.t === tab)); tab === 'entri' ? showEntri() : showRekap(); };
  async function entryForm(item, prefill) {
    const r = await formDialog({ title: item ? 'Ubah entri jurnal' : 'Entri jurnal', fields: [
      { name: 'tanggal', label: 'Tanggal', type: 'date', req: true },
      { name: 'kategori', label: 'Kategori tugas', type: 'select', req: true, options: opts(KAT_JURNAL) },
      { name: 'uraian', label: 'Uraian kegiatan', type: 'textarea', req: true, full: true, rows: 2 },
      { name: 'volume', label: 'Volume', type: 'number', min: 0 }, { name: 'satuan', label: 'Satuan', placeholder: 'buku, judul, siswa…' }],
      values: item || prefill || { tanggal: today() },
      onSubmit: (v, o) => save(item ? 'journal.update' : 'journal.create', item ? { ...v, jurnalId: item.jurnalId } : v, o.requestId) });
    if (r) { toast('Tersimpan.', 'success'); show(); }
  }
  $('#add', main).addEventListener('click', () => entryForm(null));
  $('#auto', main).addEventListener('click', async () => {
    const q = await formDialog({ title: 'Isi otomatis dari aktivitas', intro: 'Aplikasi menghitung pekerjaan Anda pada tanggal ini (buku diolah, transaksi dilayani, kunjungan, kegiatan).',
      fields: [{ name: 'tanggal', label: 'Tanggal', type: 'date', req: true }], values: { tanggal: today() }, submitText: 'Hitung', onSubmit: (v) => api('journal.suggest', v) });
    if (!q) return;
    if (!q.items.length) { toast('Tidak ada aktivitas tercatat atas nama Anda pada tanggal itu.', 'info'); return; }
    const d = document.createElement('dialog');
    d.className = 'dialog dialog-wide';
    d.innerHTML = String(html`<form novalidate><h2 class="dialog-title">Usulan entri ${tanggal(q.tanggal)}</h2><p class="muted small">Centang yang ingin dicatat. Angka dapat disunting setelah disimpan.</p>
      <table class="table"><thead><tr><th><span class="sr-only">Pilih</span></th><th>Kategori</th><th>Uraian</th><th class="num">Volume</th></tr></thead>
      <tbody>${q.items.map((x, i) => html`<tr><td><input type="checkbox" name="pick" value="${i}" ${x.sudahDicatat ? '' : 'checked'} aria-label="Pilih"></td><td>${lbl(KAT_JURNAL, x.kategori)}</td><td>${x.uraian}${x.sudahDicatat ? html` ${tone('muted', 'sudah dicatat')}` : ''}</td><td class="num">${x.volume} ${x.satuan}</td></tr>`)}</tbody></table>
      <div class="dialog-actions"><button type="button" class="btn btn-ghost" data-cancel>Batal</button><button type="submit" class="btn btn-primary">Simpan ke jurnal</button></div></form>`);
    document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    $('[data-cancel]', d).addEventListener('click', () => d.close());
    $('form', d).addEventListener('submit', (e) => {
      e.preventDefault();
      withBusy($('[type=submit]', d), async () => {
        const picks = $all('[name=pick]:checked', d).map((c) => q.items[+c.value]);
        try {
          for (const x of picks) await save('journal.create', { tanggal: q.tanggal, kategori: x.kategori, uraian: x.uraian, volume: x.volume, satuan: x.satuan, otomatis: true });
          d.close(); toast(`${picks.length} entri dicatat.`, 'success'); show();
        } catch (ex) { toast(ex.message, 'error'); }
      });
    });
    d.showModal();
  });
  $('#bulan', main).addEventListener('change', (e) => { bulan = e.target.value || today().slice(0, 7); show(); });
  $all('[data-t]', main).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.t; show(); }));
  show();
}

// =============================================================== Kerja sama (5.20)
const STATUS_KS = [['rencana', 'Rencana'], ['aktif', 'Aktif'], ['selesai', 'Selesai']];

export function renderPartnerships(main, { session }) {
  crudPage(main, {
    session, res: 'partnerships', idField: 'kerjaSamaId', noun: 'Kerja sama', title: 'Kerja Sama', crumb: 'Sarana dan Tenaga',
    subtitle: 'Kerja sama dengan perpustakaan daerah, penerbit, komunitas, orang tua, atau pihak lain beserta dokumen pendukungnya.',
    headActions: docButtons(false),
    searchPlaceholder: 'Cari mitra, bentuk…',
    filters: [{ name: 'status', label: 'Status', value: '', options: [{ value: '', label: 'Semua status' }, ...opts(STATUS_KS)] }],
    columns: [
      { label: 'Mitra', render: (r) => html`<b>${r.mitra}</b>${r.tujuan ? html`<br><span class="muted small">${r.tujuan}</span>` : ''}` },
      { label: 'Bentuk', render: (r) => r.bentuk },
      { label: 'Periode', render: (r) => periode(r.periodeMulai, r.periodeSelesai) },
      { label: 'Hasil', render: (r) => html`<span class="small">${r.hasil || '—'}</span>` },
      { label: 'Status', render: (r) => html`${tone({ rencana: 'muted', aktif: 'info', selesai: 'ok' }[r.status], lbl(STATUS_KS, r.status))}${r.sisaHari !== '' && r.sisaHari <= 30 ? html`<br>${tone(r.sisaHari < 0 ? 'danger' : 'warn', r.sisaHari < 0 ? 'masa berakhir' : `berakhir ${r.sisaHari} hari lagi`)}` : ''}` },
    ],
    fileField: 'dokumenFileId', fileLabel: 'Dokumen kerja sama / MoU (opsional)', fileButton: 'Dokumen',
    emptyText: 'Belum ada data kerja sama',
    defaults: () => ({ status: 'aktif' }),
    fields: async () => [
      { name: 'mitra', label: 'Nama mitra', req: true, full: true },
      { name: 'bentuk', label: 'Bentuk kerja sama', req: true, placeholder: 'mis. Perpustakaan keliling, hibah buku, MoU' },
      { name: 'status', label: 'Status', type: 'select', placeholderOption: false, options: opts(STATUS_KS) },
      { name: 'periodeMulai', label: 'Mulai', type: 'date' }, { name: 'periodeSelesai', label: 'Selesai', type: 'date' },
      { name: 'tujuan', label: 'Tujuan', type: 'textarea', full: true, rows: 2 },
      { name: 'hasil', label: 'Hasil kerja sama', type: 'textarea', full: true, rows: 2 },
    ],
  });
  bindDocButtons(main, async () => {
    const items = await all('partnerships.list');
    return { jenis: 'pengelolaan', judul: 'Data Kerja Sama Perpustakaan', content: await docPage({ title: 'DATA KERJA SAMA PERPUSTAKAAN', sumber: 'menu Kerja Sama',
      body: tbl(['No', 'Mitra', 'Bentuk', 'Tujuan', 'Periode', 'Hasil', 'Status'], items.map((x, i) => [i + 1, x.mitra, x.bentuk, x.tujuan, periode(x.periodeMulai, x.periodeSelesai), x.hasil, lbl(STATUS_KS, x.status)])) }) };
  });
}

// =============================================================== Dokumen kelembagaan (5.33)
const JENIS_DOK = ['SK pendirian perpustakaan', 'SK kepala/tenaga perpustakaan', 'Struktur organisasi', 'Visi dan misi', 'Tata tertib',
  'Kebijakan pengembangan koleksi', 'Rencana anggaran perpustakaan', 'Lainnya'];

export async function renderInstitutionDocs(main, { session }) {
  const page = crudPage(main, {
    session, res: 'institutionDocs', idField: 'dokumenId', noun: 'Dokumen', title: 'Dokumen Kelembagaan', crumb: 'Akreditasi',
    subtitle: 'SK, struktur organisasi, visi-misi, tata tertib, dan kebijakan perpustakaan. Berkas disimpan privat; masa berlaku dipantau otomatis.',
    headActions: docButtons(false),
    searchPlaceholder: 'Cari judul, nomor…',
    filters: [{ name: 'jenis', label: 'Jenis', value: '', options: [{ value: '', label: 'Semua jenis' }, ...JENIS_DOK.map((j) => ({ value: j, label: j }))] },
      { name: 'status', label: 'Status', value: 'aktif', options: [{ value: 'aktif', label: 'Aktif' }, { value: 'tidak_berlaku', label: 'Tidak berlaku' }, { value: '', label: 'Semua' }] }],
    columns: [
      { label: 'Jenis', render: (r) => r.jenis },
      { label: 'Dokumen', render: (r) => html`<b>${r.judul}</b>${r.nomor ? html`<br><span class="muted small">No. ${r.nomor}</span>` : ''}` },
      { label: 'Tanggal', render: (r) => tanggal(r.tanggal) },
      { label: 'Berlaku sampai', render: (r) => html`${r.berlakuSampai ? tanggal(r.berlakuSampai) : 'tanpa batas'}${r.masaBerlaku === 'kedaluwarsa' ? html`<br>${tone('danger', 'kedaluwarsa')}` : r.masaBerlaku === 'segera_habis' ? html`<br>${tone('warn', `${r.sisaHari} hari lagi`)}` : ''}` },
      { label: 'Berkas', render: (r) => (r.adaBerkas ? tone('ok', 'Ada') : tone('muted', 'Belum')) },
    ],
    fileField: 'fileId', fileLabel: 'Berkas dokumen (PDF/foto)', fileButton: 'Buka',
    emptyText: 'Belum ada dokumen kelembagaan', emptyHint: 'Mulai dari SK pendirian perpustakaan dan SK kepala perpustakaan.',
    defaults: () => ({ status: 'aktif' }),
    fields: async () => [
      { name: 'jenis', label: 'Jenis dokumen', type: 'select', req: true, options: JENIS_DOK.map((j) => ({ value: j, label: j })) },
      { name: 'status', label: 'Status', type: 'select', placeholderOption: false, options: [{ value: 'aktif', label: 'Aktif' }, { value: 'tidak_berlaku', label: 'Tidak berlaku' }] },
      { name: 'judul', label: 'Judul', req: true, full: true },
      { name: 'nomor', label: 'Nomor dokumen' }, { name: 'tanggal', label: 'Tanggal', type: 'date' },
      { name: 'berlakuSampai', label: 'Berlaku sampai', type: 'date', hint: 'Kosongkan bila tidak ada batas. Pengingat muncul 60 hari sebelum habis.' },
      { name: 'keterangan', label: 'Keterangan', full: true },
    ],
    afterSave: () => reminder(),
  });
  const reminder = async () => {
    const items = (await all('institutionDocs.list', { filters: { status: 'aktif' } })).filter((d) => d.masaBerlaku === 'kedaluwarsa' || d.masaBerlaku === 'segera_habis');
    mount(page.top, items.length ? html`<div class="alert alert-warn"><b>Perlu diperbarui:</b> ${items.map((d, i) => html`${i ? ' · ' : ''}${d.judul} (${d.masaBerlaku === 'kedaluwarsa' ? 'kedaluwarsa' : `${d.sisaHari} hari lagi`})`)}</div>` : '');
  };
  reminder();
  bindDocButtons(main, async () => {
    const items = await all('institutionDocs.list', { filters: { status: 'aktif' } });
    return { jenis: 'akreditasi', judul: 'Daftar Dokumen Kelembagaan', content: await docPage({ title: 'DAFTAR DOKUMEN KELEMBAGAAN PERPUSTAKAAN', sumber: 'menu Dokumen Kelembagaan',
      body: tbl(['No', 'Jenis', 'Judul', 'Nomor', 'Tanggal', 'Berlaku sampai', 'Berkas'], items.map((x, i) => [i + 1, x.jenis, x.judul, x.nomor, tanggal(x.tanggal), x.berlakuSampai ? tanggal(x.berlakuSampai) : 'tanpa batas', x.adaBerkas ? 'Ada' : '-'])) }) };
  });
}

export { crudPage };
