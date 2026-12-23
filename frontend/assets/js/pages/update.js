// Pembaruan Aplikasi: bandingkan versi server sekolah (Apps Script) dengan rilis terbaru,
// lalu pandu admin memperbaruinya. Struktur database ikut diperbarui otomatis (autoMigrate_).
import { CONFIG } from '../config.js';
import { RILIS } from '../rilis.js';
import { api } from '../api.js';
import { html, mount, $, toast, dialog } from '../ui.js';
import { store, IS_DEMO } from '../store.js';
import { pageHead } from '../components.js';
import { icon } from '../icons.js';

/** Catatan rilis backend, terbaru di atas. Tambahkan entri setiap kali APP.VERSION dinaikkan. */
export const CATATAN_RILIS = [
  { version: '0.4.1', tanggal: '2026-12-22', isi: [
    'Perbaikan pemasangan: tombol "Buka aplikasi & login" kini selalu memakai URL Web App yang benar. Sebelumnya bisa memakai URL uji coba Google sehingga aplikasi gagal terhubung.',
    'Bila URL tidak terdeteksi, jendela pemasangan meminta URL dari tombol Salin di jendela Deployment dan memeriksanya sebelum dipakai.',
    'Perbaikan pemasangan: password admin sementara selalu tampil walaupun kotak kode lisensi lama dibiarkan terbuka (sebelumnya bisa terpotong batas waktu 6 menit Google).',
  ] },
  { version: '0.4.0', tanggal: '2026-12-21', isi: [
    'Tutup Buku Tahunan (Pengaturan): transaksi tahun pelajaran yang sudah berakhir dipindah ke spreadsheet arsip agar aplikasi tetap cepat. Selalu didahului backup otomatis.',
    'Laporan untuk periode yang sudah ditutup buku diberi keterangan.',
    'Pencatatan kunjungan dan dashboard lebih cepat pada data besar.',
  ] },
  { version: '0.3.0', tanggal: '2026-12-22', isi: [
    'Laporan bulanan, semester, dan tahunan dilengkapi sesuai Peraturan Perpusnas No. 4 Tahun 2024: sarana-prasarana, tenaga & pelatihan, kerja sama, dan tingkat kegemaran membaca.',
    'Perbaikan: pembagian buku paket setelah 19 Desember tidak lagi ditolak karena jatuh tempo.',
    'Halaman Pembaruan Aplikasi (cek versi server dan salin kode terbaru).',
  ] },
  { version: '0.2.0', tanggal: '2026-12-01', isi: ['Versi awal uji coba.'] },
];

/** -1 bila a lebih lama dari b, 0 sama, 1 lebih baru. */
export function compareVersion(a, b) {
  const pa = String(a || '0').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** Versi server sekolah (dari system.info; di-cache singkat oleh api.js). */
export async function serverVersion() {
  const info = await api('system.info', {}, { token: null });
  return info.version || '0';
}

export async function renderUpdate(main) {
  document.title = `Pembaruan Aplikasi — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pengaturan', title: 'Pembaruan Aplikasi', subtitle: 'Periksa versi server sekolah dan perbarui ke versi terbaru. Data perpustakaan tidak berubah atau hilang saat memperbarui.' })}
    <div id="body" class="stack"><div class="boot">Memeriksa versi…</div></div></div>`);
  let info = { version: '?' };
  try { info = await api('system.updateInfo'); } catch {
    // Server versi lama belum punya system.updateInfo → cukup versi dari system.info.
    try { info = { version: await serverVersion(), editorUrl: '', spreadsheetUrl: '' }; } catch (ex) { toast(ex.message, 'error'); }
  }
  const beda = compareVersion(info.version, RILIS.version);
  const baru = CATATAN_RILIS.filter((c) => compareVersion(c.version, info.version) > 0);
  const status = beda >= 0
    ? html`<div class="update-status is-ok">${icon('check')}<div><b>Server sekolah sudah versi terbaru.</b><br><span class="muted small">Versi ${info.version}. Tidak ada yang perlu dilakukan.</span></div></div>`
    : html`<div class="update-status is-warn">${icon('alert')}<div><b>Tersedia pembaruan: versi ${info.version} → ${RILIS.version}</b><br><span class="muted small">Ikuti 4 langkah di bawah (±3 menit). Lakukan saat perpustakaan sepi.</span></div></div>`;
  mount($('#body', main), html`
    <section class="card">${status}
      <dl class="kv mt"><dt>Versi server sekolah</dt><dd><b>${info.version}</b></dd><dt>Versi terbaru</dt><dd><b>${RILIS.version}</b> (${RILIS.ukuranKB} KB)</dd><dt>Versi tampilan aplikasi</dt><dd>${CONFIG.VERSION}</dd></dl>
    </section>
    ${beda < 0 ? html`<section class="card">
      <h2>Langkah memperbarui</h2>
      <ol class="update-steps">
        <li><b>Buat backup dulu</b> (disarankan).<div class="step-act"><a class="btn" href="#/modul/backup">${icon('save')} Buka Backup dan Pemulihan</a></div></li>
        <li><b>Salin kode terbaru.</b> Tombol ini menyalin seluruh kode server versi ${RILIS.version} ke clipboard.
          <div class="step-act"><button class="btn btn-primary" id="copy">${icon('copy')} Salin kode terbaru</button>
          <a class="btn btn-ghost" href="pembaruan/Code.gs" download="Code.gs">${icon('download')} Unduh berkas Code.gs</a></div></li>
        <li><b>Tempel di Apps Script.</b> ${info.editorUrl ? 'Buka editor' : 'Buka spreadsheet database sekolah → menu Ekstensi → Apps Script'}, pilih berkas <b>Code.gs</b>, tekan <kbd>Ctrl</kbd>+<kbd>A</kbd> lalu <kbd>Ctrl</kbd>+<kbd>V</kbd>, kemudian <kbd>Ctrl</kbd>+<kbd>S</kbd> untuk menyimpan.
          ${info.editorUrl ? html`<div class="step-act"><a class="btn" href="${info.editorUrl}" target="_blank" rel="noopener">${icon('link')} Buka editor Apps Script</a></div>` : ''}</li>
        <li><b>Terbitkan versi baru.</b> Di editor: <b>Terapkan (Deploy) → Kelola deployment → ✏️ Edit → Versi: Versi baru → Terapkan</b>. Alamat aplikasi tidak berubah, jadi petugas lain tidak perlu menghubungkan ulang.
          <div class="step-act"><button class="btn" id="recheck">${icon('undo')} Saya sudah selesai, cek ulang</button></div></li>
      </ol>
      <p class="muted small">Struktur database (sheet/kolom baru) diperbarui otomatis saat aplikasi dipakai pertama kali setelah pembaruan. Jika muncul kendala, pulihkan dari backup di langkah 1.</p>
    </section>` : ''}
    <section class="card"><h2>Catatan rilis</h2>
      ${CATATAN_RILIS.map((c) => html`<div class="release ${baru.includes(c) ? 'is-new' : ''}"><b>Versi ${c.version}</b> <span class="muted small">${c.tanggal}${baru.includes(c) ? ' · belum terpasang' : ''}</span>
        <ul>${c.isi.map((x) => html`<li>${x}</li>`)}</ul></div>`)}
    </section>`);
  $('#copy', main)?.addEventListener('click', async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      const res = await fetch('pembaruan/Code.gs', { cache: 'no-store' });
      if (!res.ok) throw new Error('Kode terbaru tidak dapat diunduh. Coba tombol "Unduh berkas Code.gs".');
      const text = await res.text();
      if (!/Pustaka Sekolah — backend sekolah/.test(text)) throw new Error('Berkas kode tidak valid. Coba muat ulang halaman.');
      await navigator.clipboard.writeText(text);
      toast(`Kode versi ${RILIS.version} tersalin (${Math.round(text.length / 1024)} KB). Lanjutkan ke langkah 3.`, 'success');
    } catch (ex) { toast(ex.message || 'Gagal menyalin. Gunakan tombol Unduh.', 'error'); } finally { b.disabled = false; }
  });
  $('#recheck', main)?.addEventListener('click', () => { sessionStorage.removeItem('pustaka.updateNotice'); location.reload(); });
}

// ---------- Popup pembaruan (khusus admin) ----------
const HALAMAN = '#/pengaturan/pembaruan';
const POPUP_KEY = 'pustaka.updatePopup';
const hariIni = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const tandaPopup = (userId) => `${userId}|${RILIS.version}|${hariIni()}`;
let popupMenunggu = false;
let popupTerakhir = null; // cadangan bila localStorage diblokir

/** Popup hanya bila server tertinggal, bukan demo, dan belum tampil untuk admin ini hari ini. */
export function perluPopup({ versiServer, versiRilis, demo, tersimpan, tanda, hash }) {
  return !demo && compareVersion(versiServer, versiRilis) < 0 && tersimpan !== tanda && !String(hash || '').startsWith(HALAMAN);
}

/** Tunggu sampai tur atau dialog lain selesai, lalu tampilkan popup satu kali per hari. */
function jadwalkanPopup(v) {
  const user = store.getSession()?.user;
  if (popupMenunggu || !user) return;
  const boleh = () => {
    let tersimpan = popupTerakhir;
    try { tersimpan = localStorage.getItem(POPUP_KEY) || popupTerakhir; } catch { /* abaikan */ }
    return perluPopup({ versiServer: v, versiRilis: RILIS.version, demo: IS_DEMO, tersimpan, tanda: tandaPopup(user.userId), hash: location.hash });
  };
  if (!boleh()) return;
  popupMenunggu = true;
  const coba = async () => {
    const kini = store.getSession()?.user;
    if (!kini || kini.userId !== user.userId || !boleh()) { popupMenunggu = false; return; }
    if (!document.querySelector('.sidebar') || document.body.classList.contains('tour-on') || document.querySelector('dialog[open]')) { setTimeout(coba, 1000); return; }
    popupMenunggu = false;
    popupTerakhir = tandaPopup(user.userId);
    try { localStorage.setItem(POPUP_KEY, popupTerakhir); } catch { /* abaikan */ }
    const baru = CATATAN_RILIS.filter((c) => compareVersion(c.version, v) > 0);
    const jawaban = dialog({
      title: 'Pembaruan aplikasi tersedia',
      body: html`<p>Server sekolah masih versi <b>${v}</b>. Versi terbaru adalah <b>${RILIS.version}</b>, dan kode server (<b>Code.gs</b>) perlu diperbarui oleh admin.</p>
        <div class="update-pop-notes">${baru.map((c) => html`<b>Yang baru di versi ${c.version}</b><ul>${c.isi.map((x) => html`<li>${x}</li>`)}</ul>`)}</div>
        <p class="muted small">Butuh ±3 menit dengan panduan langkah demi langkah. Data perpustakaan tidak berubah. Bila dipilih “Nanti”, pengingat ini muncul lagi besok.</p>`,
      confirmText: 'Perbarui sekarang', cancelText: 'Nanti',
    });
    document.querySelector('dialog[open] button[value="ok"]')?.focus(); // bukan ke kotak catatan yang bisa digulir
    if (await jawaban) location.hash = HALAMAN;
  };
  setTimeout(coba, 1500); // beri waktu tur login pertama (700 ms) untuk mulai lebih dulu
}

/** Spanduk kecil untuk admin bila server sekolah tertinggal versi. Dipanggil dari kerangka aplikasi. */
export async function checkUpdateNotice(anchor) {
  try {
    const v = await serverVersion();
    if (compareVersion(v, RILIS.version) >= 0) return;
    jadwalkanPopup(v);
    if (sessionStorage.getItem('pustaka.updateNotice') === RILIS.version) return;
    const el = document.createElement('div');
    el.className = 'update-banner';
    el.innerHTML = String(html`${icon('alert')}<span>Versi baru aplikasi tersedia (<b>${v}</b> → <b>${RILIS.version}</b>).</span>
      <a href="#/pengaturan/pembaruan">Lihat cara memperbarui</a><button type="button" aria-label="Tutup pemberitahuan">×</button>`);
    el.querySelector('button').addEventListener('click', () => { sessionStorage.setItem('pustaka.updateNotice', RILIS.version); el.remove(); });
    anchor.after(el);
  } catch { /* server tidak terjangkau: abaikan */ }
}
