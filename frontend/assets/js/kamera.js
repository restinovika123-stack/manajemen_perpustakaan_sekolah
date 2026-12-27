// Pindai barcode dengan kamera HP/laptop pada kolom .scan.
// Hasilnya diisikan ke kolom lalu "ditekan Enter", jadi diproses persis seperti pemindai USB.
// Gambar kamera hanya diolah di perangkat; tidak disimpan dan tidak dikirim ke mana pun.
import { html, toast } from './ui.js';
import { icon } from './icons.js';
import { bacaGambar } from './baca-barcode.js';

const JEDA_MS = 120;            // jeda antar pemeriksaan gambar
const ULANG_MS = 2000;          // barcode yang sama baru dibaca lagi setelah hilang dari kamera selama ini
const ANTAR_MS = 1200;          // jarak minimal antar dua barcode berbeda
const DIAM_MS = 3 * 60 * 1000;  // kamera mati sendiri bila tidak dipakai

let aktif = null;

/** Tombol kamera di dalam label .scan. sekali: kamera ditutup setelah satu barcode terbaca. */
export function tombolKamera(kunci, { sekali = false } = {}) {
  if (!globalThis.navigator?.mediaDevices?.getUserMedia) return '';
  return html`<button type="button" class="btn btn-small scan-cam" data-kamera="${kunci}" data-sekali="${sekali ? '1' : ''}" aria-expanded="false" aria-label="Pindai dengan kamera" title="Pindai dengan kamera">${icon('camera')}<span>Kamera</span></button>`;
}

export function initKamera() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-kamera]');
    if (!b) return;
    e.preventDefault();
    if (aktif?.tombol === b) tutup(); else buka(b);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) tutup(); });
}

function pasang(s, tombol) {
  s.tombol = tombol;
  const kolom = tombol.closest('.scan');
  s.input = kolom.querySelector('input');
  s.input.inputMode = 'none'; // papan ketik HP tidak muncul menutupi kamera
  tombol.setAttribute('aria-expanded', 'true');
  (kolom.closest('.fbar') || kolom).after(s.panel);
}

function tutup() {
  const s = aktif;
  if (!s) return;
  aktif = null;
  clearTimeout(s.timer);
  s.stream?.getTracks().forEach((t) => t.stop());
  s.suara?.close().catch(() => {});
  s.panel.remove();
  s.tombol.setAttribute('aria-expanded', 'false');
  s.input.removeAttribute('inputmode');
}

function pesanGalat(err) {
  switch (err?.name) {
    case 'NotAllowedError': case 'SecurityError':
      return 'Izin kamera ditolak. Izinkan kamera untuk alamat ini di pengaturan browser, lalu coba lagi.';
    case 'NotFoundError': case 'OverconstrainedError': return 'Kamera tidak ditemukan di perangkat ini.';
    case 'NotReadableError': case 'AbortError': return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi.';
    default: return 'Kamera tidak bisa dibuka. Ketik nomor induknya secara manual.';
  }
}

async function buka(tombol) {
  tutup();
  const panel = document.createElement('section');
  panel.className = 'cam';
  panel.setAttribute('aria-label', 'Pindai dengan kamera');
  panel.innerHTML = String(html`<div class="cam-view"><video playsinline muted></video><i class="cam-guide"></i></div>
    <div class="cam-bar"><span class="cam-info" role="status">Membuka kamera…</span>
      <button type="button" class="btn btn-small" data-lampu hidden aria-pressed="false">Lampu</button><button type="button" class="btn btn-small" data-tutup>Tutup kamera</button></div>`);
  const s = { panel, kunci: tombol.dataset.kamera, sekali: !!tombol.dataset.sekali, video: panel.querySelector('video'), info: panel.querySelector('.cam-info'),
    kanvas: document.createElement('canvas'), teks: '', terlihat: 0, terakhir: 0, dipakai: Date.now() };
  s.video.muted = true;
  aktif = s;
  pasang(s, tombol);
  panel.querySelector('[data-tutup]').addEventListener('click', tutup);
  try { const Suara = window.AudioContext || window.webkitAudioContext; s.suara = Suara && new Suara(); } catch { /* tanpa bunyi */ }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    if (aktif !== s) { stream.getTracks().forEach((t) => t.stop()); return; }
    s.stream = stream;
    s.video.srcObject = stream;
    await s.video.play();
  } catch (err) {
    if (aktif !== s) return;
    tutup();
    toast(pesanGalat(err), 'error', 8000);
    return;
  }
  siapkanLensa(s);
  s.info.textContent = 'Arahkan barcode ke dalam kotak.';
  try {
    if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('code_128')) s.bawaan = new BarcodeDetector({ formats: ['code_128'] });
  } catch { /* pakai pembaca sendiri */ }
  putaran(s);
}

function siapkanLensa(s) {
  const jalur = s.stream.getVideoTracks()[0];
  const bisa = jalur.getCapabilities?.() || {};
  if (bisa.focusMode?.includes('continuous')) jalur.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  if (!bisa.torch) return;
  const lampu = s.panel.querySelector('[data-lampu]');
  lampu.hidden = false;
  lampu.addEventListener('click', async () => {
    const nyala = lampu.getAttribute('aria-pressed') !== 'true';
    try {
      await jalur.applyConstraints({ advanced: [{ torch: nyala }] });
      lampu.setAttribute('aria-pressed', String(nyala));
      lampu.classList.toggle('btn-primary', nyala);
    } catch { lampu.hidden = true; }
  });
}

/** Potong gambar video sesuai kotak pemandu yang terlihat di layar (video tampil dengan object-fit: cover). */
function potong(s) {
  const v = s.video;
  const kv = v.getBoundingClientRect();
  const kk = s.panel.querySelector('.cam-guide').getBoundingClientRect();
  if (!v.videoWidth || !kv.width) return null;
  const skala = Math.max(kv.width / v.videoWidth, kv.height / v.videoHeight);
  const w = Math.min(v.videoWidth, Math.round(kk.width / skala)), h = Math.min(v.videoHeight, Math.round(kk.height / skala));
  s.kanvas.width = w; s.kanvas.height = h;
  const c = s.kanvas.getContext('2d', { willReadFrequently: true });
  c.drawImage(v, Math.round((v.videoWidth - w) / 2), Math.round((v.videoHeight - h) / 2), w, h, 0, 0, w, h);
  return c;
}

async function putaran(s) {
  if (aktif !== s) return;
  if (!s.panel.isConnected) {
    // Halaman digambar ulang (mis. daftar buku paket): lanjutkan di kolom yang sama; bila pindah halaman, matikan.
    const baru = document.querySelector(`[data-kamera="${s.kunci}"]`);
    if (!baru) { tutup(); return; }
    pasang(s, baru);
    s.video.play().catch(() => {});
  }
  if (Date.now() - s.dipakai > DIAM_MS) { tutup(); toast('Kamera dimatikan karena tidak dipakai.', 'info'); return; }
  try {
    const c = potong(s);
    if (c) {
      let teks = '';
      if (s.bawaan) { try { teks = (await s.bawaan.detect(s.kanvas))[0]?.rawValue || ''; } catch { s.bawaan = null; } }
      if (!teks) teks = bacaGambar(c.getImageData(0, 0, s.kanvas.width, s.kanvas.height));
      if (aktif === s && teks.trim()) terbaca(s, teks.trim());
    }
  } catch { /* gambar berikutnya dicoba lagi */ }
  if (aktif === s) s.timer = setTimeout(() => putaran(s), JEDA_MS);
}

function terbaca(s, teks) {
  const kini = Date.now();
  if (teks === s.teks && kini - s.terlihat < ULANG_MS) { s.terlihat = kini; return; }
  if (kini - s.terakhir < ANTAR_MS || !s.panel.isConnected) return;
  if (s.input.disabled) { s.info.textContent = s.input.placeholder; return; }
  s.teks = teks; s.terlihat = s.terakhir = s.dipakai = kini;
  bunyi(s);
  s.info.textContent = `Terbaca: ${teks}`;
  s.panel.classList.add('is-ok');
  setTimeout(() => s.panel.classList.remove('is-ok'), 500);
  const input = s.input;
  input.value = teks;
  const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  enter.kamera = true;
  input.dispatchEvent(enter);
  if (s.sekali) setTimeout(() => { if (aktif === s) tutup(); }, 350);
}

function bunyi(s) {
  try { navigator.vibrate?.(60); } catch { /* abaikan */ }
  const a = s.suara;
  if (!a) return;
  a.resume?.().catch(() => {});
  const o = a.createOscillator(), g = a.createGain();
  o.frequency.value = 1500; g.gain.value = 0.08;
  o.connect(g).connect(a.destination);
  o.start(); o.stop(a.currentTime + 0.09);
}
