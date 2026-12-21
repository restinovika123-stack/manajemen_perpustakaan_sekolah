// Dokumen cetak bersama (PRD 6.6) + arsip laporan (PRD 6.7) + bantuan tampilan laporan.
import { api } from './api.js';
import { store } from './store.js';
import { html, mount, $, $all, toast } from './ui.js';
import { tanggal, save } from './components.js';
import { printReceipt } from './print.js';

let SETTINGS = null;
/** Pengaturan sekolah + cetak (di-cache per sesi halaman). */
export async function printSettings() {
  if (!SETTINGS) SETTINGS = (await api('settings.get')).settings;
  return SETTINGS;
}
export function invalidatePrintSettings() { SETTINGS = null; }

export const angka = (n) => Number(n || 0).toLocaleString('id-ID');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const NOMOR = '{{NOMOR_DOKUMEN}}';

/**
 * Halaman dokumen resmi: kop, judul, nomor (opsional), periode, isi, catatan sumber, tanda tangan.
 * opts: { title, periode, body, sumber, ttd: true|false, nomor: true|false }
 */
export async function docPage({ title, periode, body, sumber, ttd = true, nomor = true }) {
  const s = await printSettings();
  const school = store.getSchool() || {};
  const kota = s.cetakKotaTtd || s.kabupatenKota || '';
  const kanan = s.cetakTtdKanan === 'tidak' ? null
    : s.cetakTtdKanan === 'petugas' ? { jab: 'Petugas Perpustakaan,', nama: store.getSession()?.user?.nama || '', nip: '' }
    : { jab: 'Kepala Perpustakaan,', nama: s.kepalaPerpustakaan, nip: s.nipKepalaPerpustakaan };
  const kiri = s.cetakTtdKiri === 'kepala_sekolah' ? { jab: 'Kepala Sekolah,', nama: s.kepalaSekolah, nip: s.nipKepalaSekolah } : null;
  const sig = (p, top) => p ? html`<div>${top}<br>${p.jab}<br><br><br><br><b class="u">${p.nama || '................................'}</b>${p.nip ? html`<br>NIP ${p.nip}` : ''}</div>` : html`<div></div>`;
  return html`<div class="doc letter ${s.cetakKertas === 'F4' ? 'paper-f4' : 'paper-a4'}">
    <div class="kop"><b>${(s.namaSekolah || school.namaSekolah || '').toUpperCase()}</b><br><b>${s.namaPerpustakaan || 'PERPUSTAKAAN'}</b>
      <br><span class="kop-sub">${s.cetakBarisKop || [s.alamat, s.kabupatenKota].filter(Boolean).join(', ')}${s.npsn ? ` · NPSN ${s.npsn}` : ''}</span></div>
    <h2 class="center">${title}</h2>
    ${nomor && s.cetakNomorDokumen === 'true' ? html`<p class="center">Nomor: ${NOMOR}</p>` : ''}
    ${periode ? html`<p class="center">${periode}</p>` : ''}
    ${body}
    ${ttd ? html`<div class="signs">${sig(kiri, 'Mengetahui,')}${sig(kanan, `${kota ? `${kota}, ` : ''}${tanggal(today())}`)}</div>` : ''}
    <p class="doc-note">${s.cetakCatatanKaki || ''}${sumber ? ` Sumber data: ${sumber}.` : ''} Dicetak ${new Date().toLocaleString('id-ID')}.</p>
  </div>`;
}

/** Cetak langsung (nomor dokumen hanya diberikan saat diarsipkan). */
export function printDoc(content) {
  printReceipt(String(content).split(NOMOR).join('.........................'));
}

// Gaya dokumen Word: salinan ringkas aturan .doc/.letter di app.css (Word tidak membaca stylesheet aplikasi).
const WORD_CSS = `@page{size:21cm 29.7cm;margin:2cm 2cm 2cm 2.5cm}
body{font-family:'Times New Roman',serif;font-size:12pt;color:#000}
.kop{text-align:center;border-bottom:3px double #000;padding-bottom:6px;margin-bottom:14px}.kop-sub{font-size:10pt}
h2{font-size:14pt;text-align:center;margin:6px 0}h3{font-size:12pt;margin:14px 0 6px}p{margin:4px 0}.center{text-align:center}
table.doc-table{border-collapse:collapse;width:100%;font-size:10pt}table.doc-table th,table.doc-table td{border:1px solid #000;padding:3px 5px;text-align:left;vertical-align:top}
table.doc-table th{background:#eee}table.kv td{padding:2px 8px 2px 0}table.signs{width:100%;margin-top:28px}table.signs td{width:50%;vertical-align:top;padding:0 10px}
.u{text-decoration:underline}.doc-note{margin-top:18px;font-size:8.5pt;font-style:italic;color:#333}`;

/** Ubah dokumen menjadi file Word (.doc berbasis HTML) agar bisa disunting sebelum dicetak/ditandatangani. */
export function downloadWord(content, judul) {
  const box = document.createElement('div');
  box.innerHTML = String(content).split(NOMOR).join('.........................');
  // Word tidak mendukung flexbox: blok tanda tangan diganti tabel dua kolom.
  box.querySelectorAll('.signs').forEach((sg) => {
    const t = document.createElement('table');
    t.className = 'signs';
    const tr = t.insertRow();
    [...sg.children].forEach((c) => { tr.insertCell().innerHTML = c.innerHTML; });
    sg.replaceWith(t);
  });
  const nama = (judul || 'laporan').replace(/[^\w\- ]+/g, ' ').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 80) || 'laporan';
  const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${nama}</title><style>${WORD_CSS}</style></head><body>${box.innerHTML}</body></html>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', doc], { type: 'application/msword' }));
  a.download = `${nama}.doc`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/** Simpan snapshot laporan ke Arsip Laporan. */
export async function archiveDoc({ jenis, judul, dari, sampai, content, parameter }) {
  const r = await save('archive.create', { jenisLaporan: jenis, judul, periodeMulai: dari || '', periodeSelesai: sampai || '', parameter: parameter || {}, html: String(content) });
  toast(r.nomor ? `Diarsipkan dengan nomor ${r.nomor}.` : 'Laporan disimpan ke Arsip Laporan.', 'success');
  return r;
}

/**
 * Hubungkan tombol [data-print] dan [data-archive] di root. build() → { content, jenis, judul, dari, sampai, parameter }.
 * Tombol arsip menyimpan dokumen yang sama persis dengan yang dicetak.
 */
export function bindDocButtons(root, build) {
  $('[data-print]', root)?.addEventListener('click', async () => {
    try { const d = await build(); if (d) printDoc(d.content); } catch (ex) { toast(ex.message, 'error'); }
  });
  $('[data-word]', root)?.addEventListener('click', async () => {
    try { const d = await build(); if (d) downloadWord(d.content, d.judul); } catch (ex) { toast(ex.message, 'error'); }
  });
  $('[data-archive]', root)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try { const d = await build(); if (d) await archiveDoc(d); } catch (ex) { toast(ex.message, 'error'); } finally { btn.disabled = false; }
  });
}
export const docButtons = (csv = true) => html`${csv ? html`<button class="btn" id="csv" title="Unduh data tabel (CSV, dibuka di Excel/Spreadsheet)">Unduh Excel</button>` : ''}<button class="btn" data-word title="Unduh dokumen resmi (kop, isi, tanda tangan) untuk disunting di Word">Unduh Word</button><button class="btn" data-archive>Arsipkan</button><button class="btn btn-primary" data-print title="Cetak ke printer, atau pilih &quot;Simpan sebagai PDF&quot; di jendela cetak">Cetak / PDF</button>`;

// ------------------------------------------------------------------ bantuan tampilan laporan
export const tbl = (head, rows, foot) => html`<table class="doc-table"><thead><tr>${head.map((h) => html`<th>${h}</th>`)}</tr></thead>
  <tbody>${rows.length ? rows.map((r) => html`<tr>${r.map((c) => html`<td>${c}</td>`)}</tr>`) : html`<tr><td colspan="${head.length}">Tidak ada data.</td></tr>`}</tbody>
  ${foot ? html`<tfoot><tr>${foot.map((c) => html`<th>${c}</th>`)}</tr></tfoot>` : ''}</table>`;

export const bars = (rows, total) => html`${rows.map((r) => html`<div class="hbar"><span title="${r.label}">${r.label}</span><div><i class="c-blue" data-w="${total ? Math.round((r.jumlah / total) * 100) : 0}"></i></div><b>${angka(r.jumlah)}</b></div>`)}`;

/** Pemilih periode (preset + rentang tanggal) di elemen #range. */
export function rangeBar(main, onChange) {
  const d = new Date();
  const y = d.getFullYear();
  const tpStart = d.getMonth() < 6 ? y - 1 : y;
  const presets = [['tahun', `Tahun ${y}`, `${y}-01-01`, today()], ['sem', 'Semester ini', d.getMonth() >= 6 ? `${y}-07-01` : `${y}-01-01`, today()],
    ['bulan', 'Bulan ini', today().slice(0, 8) + '01', today()], ['tp', `TP ${tpStart}/${tpStart + 1}`, `${tpStart}-07-01`, today()]];
  mount($('#range', main), html`<div class="fbar">${presets.map(([k, l]) => html`<button type="button" class="btn btn-small" data-p="${k}">${l}</button>`)}
    <input type="date" id="dari" aria-label="Dari"> <span class="muted">s.d.</span> <input type="date" id="sampai" aria-label="Sampai"> <button class="btn btn-small" id="go">Tampilkan</button></div>`);
  const set = (a, b) => { $('#dari', main).value = a; $('#sampai', main).value = b; onChange(a, b); };
  $all('[data-p]', main).forEach((b) => b.addEventListener('click', () => { const p = presets.find((x) => x[0] === b.dataset.p); set(p[2], p[3]); }));
  $('#go', main).addEventListener('click', () => onChange($('#dari', main).value, $('#sampai', main).value));
  set(presets[0][2], presets[0][3]);
}
export const periodeText = (dari, sampai) => `Periode ${tanggal(dari)} s.d. ${tanggal(sampai)}`;

/** Bersihkan HTML arsip sebelum ditampilkan (arsip dibuat aplikasi, tetapi tetap diperlakukan sebagai data). */
export function sanitizeHtml(str) {
  const doc = new DOMParser().parseFromString(`<div>${str}</div>`, 'text/html');
  doc.querySelectorAll('script,iframe,object,embed,link,meta,style,form,input,button,base').forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((n) => {
    [...n.attributes].forEach((a) => {
      const v = a.value.trim().toLowerCase();
      if (/^on/i.test(a.name) || a.name === 'style' || ((a.name === 'href' || a.name === 'src') && !/^(data:image\/|#|https?:)/.test(v))) n.removeAttribute(a.name);
    });
  });
  return doc.body.firstChild.innerHTML;
}
