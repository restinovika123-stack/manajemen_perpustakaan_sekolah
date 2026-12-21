// Indikator penyimpanan global untuk setiap aksi tulis (permintaan ber-requestId).
//
//  - Saat menyimpan: kartu "Menyimpan ke Google Sheets…" + lapisan transparan yang
//    menahan klik, agar petugas tidak pindah halaman sebelum data selesai ditulis.
//  - Setelah server menjawab sukses (server sudah menjalankan SpreadsheetApp.flush()
//    sebelum menjawab): kartu hijau "Tersimpan".
//  - Jika gagal: kartu merah "Belum tersimpan" yang tetap tampil sampai ditutup.
//  - Selama masih ada penyimpanan berjalan, menutup/memuat ulang tab diberi peringatan.
import { onSaveStatus } from './api.js';
import { icon } from './icons.js';
import { IS_DEMO } from './store.js';

const TARGET = IS_DEMO ? 'data demo' : 'Google Sheets';

const DONE_MS = 2200;
const SHOW_DELAY_MS = 150; // simpan yang sangat cepat tidak perlu berkedip

let root;
let pending = 0;
let showTimer = null;
let hideTimer = null;

function ensureRoot() {
  if (root) return root;
  root = document.createElement('div');
  root.className = 'save-status';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  root.hidden = true;
  root.innerHTML = '<div class="save-shield"></div><div class="save-card"><span class="save-ico"></span><div class="save-text"><b class="save-title"></b><span class="save-sub"></span></div><button type="button" class="save-close" aria-label="Tutup">×</button></div>';
  root.querySelector('.save-close').addEventListener('click', hide);
  document.body.appendChild(root);
  return root;
}

function render(state, title, sub) {
  const r = ensureRoot();
  r.dataset.state = state;
  r.querySelector('.save-ico').innerHTML = state === 'saving' ? '<span class="save-spin"></span>' : icon(state === 'done' ? 'check' : 'alert');
  r.querySelector('.save-title').textContent = title;
  r.querySelector('.save-sub').textContent = sub;
  r.hidden = false;
}

function hide() {
  clearTimeout(hideTimer);
  if (root && pending === 0) root.hidden = true;
}

function errorText(err) {
  if (!err) return 'Terjadi kesalahan.';
  if (err.code === 'TIMEOUT' || err.code === 'NETWORK') {
    return err.message + ' Status penyimpanan belum pasti — periksa datanya dulu sebelum menyimpan ulang.';
  }
  return err.message || 'Terjadi kesalahan.';
}

export function initSaveStatus() {
  onSaveStatus((ev) => {
    if (ev.type === 'start') {
      pending++;
      clearTimeout(hideTimer);
      clearTimeout(showTimer);
      showTimer = setTimeout(() => {
        if (pending > 0) render('saving', `Menyimpan ke ${TARGET}…`, 'Mohon tunggu, jangan tutup atau pindah halaman.');
      }, SHOW_DELAY_MS);
      return;
    }
    pending = Math.max(0, pending - 1);
    if (pending > 0) return; // masih ada penyimpanan lain yang berjalan
    clearTimeout(showTimer);
    if (ev.type === 'done') {
      render('done', 'Tersimpan', IS_DEMO ? 'Data sudah tercatat (demo: disimpan di browser ini).' : 'Data sudah tercatat di Google Sheets.');
      hideTimer = setTimeout(hide, DONE_MS);
    } else {
      render('error', 'Belum tersimpan', errorText(ev.error));
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (pending > 0) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}
