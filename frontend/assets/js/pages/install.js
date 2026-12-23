// Instal Aplikasi: pasang Pustaka Sekolah sebagai aplikasi (ikon di layar utama/desktop, jendela sendiri)
// di laptop, HP, MacBook, iPad, dan tablet.
import { CONFIG } from '../config.js';
import { html, mount, $, $all, toast } from '../ui.js';
import { store, IS_DEMO } from '../store.js';
import { pageHead } from '../components.js';
import { icon } from '../icons.js';
import { canPrompt, promptInstall, isInstalled, detectDevice, onInstallChange } from '../pwa.js';

const NAMA_OS = { ios: 'iPhone / iPad', android: 'Android', mac: 'MacBook / Mac', windows: 'Windows', chromeos: 'Chromebook', linux: 'Linux', lain: 'perangkat ini' };
const NAMA_BROWSER = { safari: 'Safari', chrome: 'Chrome', edge: 'Microsoft Edge', firefox: 'Firefox', samsung: 'Samsung Internet', lain: 'browser' };

// Petunjuk per perangkat. key dipakai untuk menyorot kartu yang cocok dengan perangkat pengguna.
const PANDUAN = [
  { key: 'pc', judul: 'Laptop / PC Windows & Chromebook', sub: 'Google Chrome atau Microsoft Edge', icon: 'monitor', langkah: [
    'Buka aplikasi ini di <b>Chrome</b> atau <b>Edge</b>.',
    'Klik ikon <b>Pasang</b> (layar dengan panah ke bawah) di ujung kanan kolom alamat. Atau buka menu <b>⋮</b> → <b>Transmisikan, simpan, dan bagikan</b> → <b>Instal halaman sebagai aplikasi</b> (Edge: menu <b>…</b> → <b>Aplikasi</b> → <b>Instal situs ini sebagai aplikasi</b>).',
    'Klik <b>Instal</b>. Ikon Pustaka Sekolah muncul di Start Menu dan desktop, dan bisa disematkan ke taskbar.',
  ] },
  { key: 'mac', judul: 'MacBook / iMac', sub: 'Safari (macOS Sonoma ke atas) atau Chrome', icon: 'monitor', langkah: [
    '<b>Safari:</b> buka aplikasi ini, lalu menu <b>File</b> → <b>Tambahkan ke Dock</b> → <b>Tambah</b>.',
    '<b>Chrome:</b> klik ikon <b>Pasang</b> di kolom alamat, atau menu <b>⋮</b> → <b>Transmisikan, simpan, dan bagikan</b> → <b>Instal halaman sebagai aplikasi</b>.',
    'Aplikasi muncul di Dock dan Launchpad, dan terbuka di jendela sendiri.',
    '<b>Khusus Safari:</b> saat pertama dibuka, tempel <b>alamat server sekolah</b> (tombol salin di bawah), lalu login sekali lagi.',
  ] },
  { key: 'android', judul: 'HP & Tablet Android', sub: 'Chrome, Edge, atau Samsung Internet', icon: 'phone', langkah: [
    'Buka aplikasi ini di <b>Chrome</b>.',
    'Ketuk menu <b>⋮</b> (kanan atas) → <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b> → <b>Instal</b>.',
    '<b>Samsung Internet:</b> menu <b>≡</b> → <b>Tambahkan halaman ke</b> → <b>Layar Utama</b>.',
    'Ikon Pustaka Sekolah muncul di layar utama dan laci aplikasi.',
  ] },
  { key: 'ios', judul: 'iPhone & iPad', sub: 'Safari (disarankan), Chrome, atau Edge', icon: 'phone', langkah: [
    'Buka aplikasi ini di <b>Safari</b>.',
    'Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas) di bawah layar (iPhone) atau kanan atas (iPad).',
    'Gulir dan pilih <b>Tambah ke Layar Utama</b>, pastikan <b>Buka sebagai Aplikasi Web</b> aktif, lalu ketuk <b>Tambah</b>.',
    'Saat pertama dibuka dari layar utama, tempel <b>alamat server sekolah</b> (tombol salin di bawah), lalu login sekali lagi. Cukup sekali.',
    'Di iOS/iPadOS 16.4 ke atas, langkah yang sama juga bisa dari menu Bagikan di Chrome atau Edge.',
  ] },
];

const cocok = (d) => (d.os === 'ios' ? 'ios' : d.os === 'android' ? 'android' : d.os === 'mac' ? 'mac' : 'pc');

/** opts dipakai panel super admin: { nama, judul, subtitle, catatan, tanpaServer }. */
export function renderInstall(main, opts = {}) {
  const nama = opts.nama || CONFIG.APP_NAME;
  const untuk = (t) => t.replaceAll('Pustaka Sekolah', nama);
  document.title = `Instal Aplikasi — ${nama}`;
  const d = detectDevice();
  const key = cocok(d);
  // Safari memberi aplikasi terpasang penyimpanan terpisah, jadi alamat server perlu ditempel sekali lagi di sana.
  const serverUrl = IS_DEMO || opts.tanpaServer ? '' : store.getApiUrl();
  mount(main, html`<div class="page">
    ${pageHead({ title: 'Instal Aplikasi', subtitle: opts.subtitle || 'Pasang Pustaka Sekolah seperti aplikasi biasa: ada ikon di layar utama atau desktop, terbuka di jendela sendiri tanpa bilah browser, dan lebih cepat dibuka.' })}
    <section class="card install-hero" id="status"></section>
    <div class="install-grid">${PANDUAN.map((p) => html`<section class="card install-card ${p.key === key ? 'is-match' : ''}">
      <div class="install-card-head"><span class="install-ico">${icon(p.icon)}</span><div><h2>${p.judul}</h2><p class="small muted">${p.sub}</p></div>
        ${p.key === key ? html`<span class="pill pill-ok">Perangkat Anda</span>` : ''}</div>
      <ol>${p.langkah.filter((l) => !opts.tanpaServer || !l.includes('alamat server sekolah')).map((l) => html`<li>${html([untuk(l)])}</li>`)}</ol>
      ${serverUrl && ['ios', 'mac'].includes(p.key) ? html`<button type="button" class="btn btn-small install-copy" data-copy-url>${icon('copy')} Salin alamat server sekolah</button>` : ''}</section>`)}</div>
    <section class="card"><h2>Perlu diketahui</h2><ul class="small install-notes">${opts.catatan ? opts.catatan.map((c) => html`<li>${c}</li>`) : html`
      <li>Aplikasi yang dipasang memakai <b>data yang sama</b> dengan versi browser. Centang “Ingat saya” saat login agar tidak perlu login setiap kali dibuka.</li>
      <li>Tetap <b>membutuhkan internet</b> untuk menyimpan dan membaca data, karena data tersimpan di Google Spreadsheet sekolah.</li>
      <li>Pembaruan tampilan terpasang otomatis. Tidak perlu memasang ulang.</li>
      <li>Firefox di laptop belum mendukung pemasangan aplikasi; gunakan Chrome atau Edge.</li>
      <li>Untuk menghapus: tahan/klik kanan ikon aplikasi → <b>Hapus</b> / <b>Uninstall</b>. Data perpustakaan tidak ikut terhapus.</li>`}
    </ul></section></div>`);

  $all('[data-copy-url]', main).forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(serverUrl); toast('Alamat server sekolah disalin.', 'success'); }
    catch { toast('Tidak dapat menyalin otomatis. Minta alamat server kepada admin sekolah.', 'warn'); }
  }));

  const status = () => {
    const el = $('#status', main);
    if (!el) return false;
    const perangkat = html`<p class="small muted">Terdeteksi: <b>${NAMA_OS[d.os]}${d.tablet ? ' (tablet)' : ''}</b> · ${NAMA_BROWSER[d.browser]}</p>`;
    if (isInstalled()) {
      mount(el, html`<div class="install-status is-ok">${icon('check')}<div><b>Aplikasi sudah terpasang di perangkat ini.</b>${perangkat}</div></div>`);
    } else if (canPrompt()) {
      mount(el, html`<div class="install-status">${icon('download')}<div><b>Perangkat ini bisa memasang aplikasi dengan satu klik.</b>${perangkat}</div>
        <button class="btn btn-primary" id="installNow">${icon('download')} Instal sekarang</button></div>`);
      $('#installNow', el).addEventListener('click', async () => {
        const r = await promptInstall();
        if (r === 'accepted') toast(nama + ' sedang dipasang. Cari ikonnya di layar utama atau desktop.', 'success');
        status();
      });
    } else {
      const firefoxPc = d.browser === 'firefox' && !['android', 'ios'].includes(d.os);
      mount(el, html`<div class="install-status">${icon('alert')}<div><b>${firefoxPc ? 'Browser ini belum mendukung pemasangan aplikasi.' : 'Ikuti langkah pada kartu “Perangkat Anda” di bawah.'}</b>${perangkat}
        ${firefoxPc ? html`<p class="small">Buka alamat ini di Chrome atau Edge untuk memasang.</p>` : d.os === 'ios' ? html`<p class="small">Di iPhone/iPad pemasangan dilakukan dari tombol <b>Bagikan</b>.</p>` : ''}</div></div>`);
    }
    return true;
  };
  status();
  const off = onInstallChange(() => { if (!status()) off(); });
}
