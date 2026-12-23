// Installer terpandu /pasang/ — membantu sekolah memasang aplikasi dalam ±2–3 menit.
// Tidak ada login: halaman ini hanya memeriksa kode lisensi (license.peek, tanpa mengubah data),
// memberi tautan salin template, memandu menu "Pasang Otomatis", lalu menghubungkan aplikasi.
import { CONFIG } from './config.js';
import { api, isValidApiUrl, normalizeApiUrl } from './api.js';
import { html, mount, $ } from './ui.js';

const main = document.getElementById('main');
const IS_LOCAL_DEV = ['localhost', '127.0.0.1'].includes(location.hostname);
// Saat pengembangan lokal (tools/dev-server.mjs) gunakan Pusat tiruan.
const CENTRAL_URL = CONFIG.CENTRAL_API_URL || (IS_LOCAL_DEV ? `${location.origin}/mock-pusat/exec` : '');
const LICENSE_REQUIRED = !!CENTRAL_URL;

const S_KEY = 'ps.pasang';
const state = (() => {
  try { return JSON.parse(sessionStorage.getItem(S_KEY)) || {}; } catch { return {}; }
})();
function save(patch) {
  Object.assign(state, patch);
  try { sessionStorage.setItem(S_KEY, JSON.stringify(state)); } catch { /* abaikan */ }
}

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast s';
  el.textContent = msg;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Disalin.'); }
  catch { toast('Salin manual: pilih teks lalu Ctrl+C.'); }
}

// Pesan WhatsApp siap kirim sesuai langkah. Kode lisensi dan password sengaja tidak ikut dimasukkan.
const LANGKAH = { 1: 'Kode lisensi', 2: 'Buat salinan spreadsheet', 3: 'Pasang Otomatis', 4: 'Aktifkan & buka aplikasi' };
function bantuan(n) {
  const pesan = `Halo Admin Pustaka Sekolah, saya butuh bantuan saat memasang aplikasi.\n\nNama sekolah: ${state.namaSekolah || ''}\nLangkah: ${n} dari 4 (${LANGKAH[n]})\nKendala: `;
  const el = document.createElement('div');
  el.className = 'help';
  mount(el, html`<div><b>Butuh bantuan memasang?</b><span class="hint">Hubungi kami lewat WhatsApp. Jangan kirim password.</span></div>
    <a class="btn wa" href="https://wa.me/${CONFIG.SUPPORT_WA}?text=${encodeURIComponent(pesan)}" target="_blank" rel="noopener">WhatsApp 0${CONFIG.SUPPORT_WA.slice(2).replace(/(\d{3})(\d{4})(\d+)/, '$1-$2-$3')}</a>`);
  main.appendChild(el);
}

// Permintaan kode lisensi: pembeli melampirkan bukti pembayaran sendiri di chat (wa.me tidak bisa melampirkan berkas).
const PESAN_LISENSI = 'Halo Admin Pustaka Sekolah, saya ingin meminta kode lisensi.\n\nNama pembeli: \nNama sekolah: \nTanggal pembayaran: \n\nBukti pembayaran saya lampirkan di chat ini.';

function setStep(n) {
  save({ step: n });
  document.querySelectorAll('#steps li').forEach((li) => {
    const s = +li.dataset.step;
    li.classList.toggle('on', s === n);
    li.classList.toggle('dn', s < n);
    if (s === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
  ({ 1: step1, 2: step2, 3: step3, 4: step4 })[n]();
  bantuan(n);
  main.focus?.();
  window.scrollTo(0, 0);
}

// ---------- Langkah 1: kode lisensi ----------
function step1() {
  if (!LICENSE_REQUIRED) {
    mount(main, html`
      <p class="eyebrow">Langkah 1 dari 4</p><h2>Kode lisensi</h2>
      <div class="alert i">Versi aplikasi ini tidak memerlukan kode lisensi.</div>
      <div class="actions"><span></span><button class="btn p lg" id="next">Lanjut →</button></div>`);
    $('#next').addEventListener('click', () => setStep(2));
    return;
  }
  mount(main, html`
    <p class="eyebrow">Langkah 1 dari 4</p>
    <h2>Masukkan kode lisensi</h2>
    <p class="lead">Kode diberikan oleh penyedia aplikasi saat pembelian, berformat <code>PSTK-XXXX-XXXX-XXXX-XXXX</code>.</p>
    <form class="card" id="f" novalidate>
      <div class="row">
        <label class="field">Kode lisensi
          <input class="code" name="kode" type="text" autocomplete="off" spellcheck="false" required
            placeholder="PSTK-____-____-____-____" value="${state.kode || ''}" maxlength="29">
          <span class="hint">Huruf besar/kecil tidak berpengaruh.</span>
        </label>
        <button class="btn p lg" type="submit">Periksa kode</button>
      </div>
      <div id="res"></div>
    </form>
    <div class="ask-lic">
      <div><b>Belum punya kode lisensi?</b><span class="hint">Minta lewat WhatsApp dan lampirkan bukti pembayaran (foto atau tangkapan layar) di chat.</span></div>
      <a class="btn wa" href="https://wa.me/${CONFIG.SUPPORT_WA}?text=${encodeURIComponent(PESAN_LISENSI)}" target="_blank" rel="noopener">Minta kode lisensi</a>
    </div>`);
  const f = $('#f');
  const res = $('#res');
  f.elements.kode.focus();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const kode = f.elements.kode.value.trim().toUpperCase().replace(/\s+/g, '');
    const btn = f.querySelector('button');
    if (!/^PSTK(-[A-Z0-9]{4}){4}$/.test(kode)) {
      f.elements.kode.setAttribute('aria-invalid', 'true');
      mount(res, html`<div class="alert e mt">Format kode belum sesuai. Contoh: PSTK-AB12-CD34-EF56-GH78</div>`);
      return;
    }
    f.elements.kode.removeAttribute('aria-invalid');
    btn.disabled = true;
    btn.textContent = 'Memeriksa…';
    try {
      const r = await api('license.peek', { kodeLisensi: kode }, { url: CENTRAL_URL, token: null });
      if (r.status !== 'aktif') {
        mount(res, html`<div class="alert e mt">${r.pesan}</div>`);
        return;
      }
      save({ kode, namaSekolah: r.namaSekolah });
      mount(res, html`<div class="alert ${r.terpakai ? 'w' : 's'} mt">
        <b>${r.terpakai ? 'Kode sudah pernah dipakai.' : '✓ Kode valid.'}</b> ${r.pesan}
        <dl class="kv mt">
          ${r.namaSekolah ? html`<dt>Untuk</dt><dd>${r.namaSekolah}</dd>` : ''}
          <dt>Berlaku</dt><dd>${r.berlakuSampai || 'Tanpa batas waktu'}</dd>
        </dl></div>
        <div class="actions mt"><span></span><button type="button" class="btn p lg" id="next">Lanjut →</button></div>`);
      $('#next').addEventListener('click', () => setStep(2));
    } catch (err) {
      mount(res, html`<div class="alert e mt">${err.message}</div>`);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Periksa kode';
    }
  });
}

// ---------- Langkah 2: salin template ----------
function step2() {
  const link = CONFIG.TEMPLATE_COPY_URL;
  mount(main, html`
    <p class="eyebrow">Langkah 2 dari 4</p>
    <h2>Buat salinan spreadsheet sekolah</h2>
    <p class="lead">Spreadsheet ini menjadi database perpustakaan sekolah Anda dan tersimpan di Google Drive Anda.</p>
    <div class="card">
      <ol class="list">
        <li>Pastikan Anda login dengan <b>akun Google perpustakaan/sekolah</b> (bukan akun pribadi yang bisa berganti).</li>
        <li>Klik tombol di bawah, lalu klik <b>Buat salinan</b> di halaman Google.</li>
        <li>Beri nama, mis. <i>Database Perpustakaan ${state.namaSekolah || 'SMP Negeri 2 Contoh'}</i>.</li>
      </ol>
      <p class="mt">${link
        ? html`<a class="btn t lg" id="copyLink" href="${link}" target="_blank" rel="noopener">Buat salinan template ↗</a>`
        : html`<span class="alert w blk">Tautan template belum diatur oleh penyedia aplikasi (CONFIG.TEMPLATE_COPY_URL).</span>`}</p>
    </div>
    <div class="actions"><button class="btn g" id="back">← Kembali</button>
      <button class="btn p lg" id="next">Salinan sudah terbuka, lanjut →</button></div>`);
  $('#back').addEventListener('click', () => setStep(1));
  $('#next').addEventListener('click', () => setStep(3));
}

// ---------- Langkah 3: Pasang Otomatis ----------
function step3() {
  mount(main, html`
    <p class="eyebrow">Langkah 3 dari 4</p>
    <h2>Jalankan “Pasang Otomatis” di spreadsheet</h2>
    <p class="lead">Satu menu ini menyiapkan database, akun admin, dan lisensi sekaligus.</p>
    <div class="mock" aria-hidden="true">
      <div class="mock-bar"><span>File</span><span>Edit</span><span>Lihat</span><span>Sisipkan</span><span>Format</span><span>Data</span><span>Alat</span><span>Ekstensi</span><span class="hl">Pustaka Sekolah ▾</span></div>
      <div class="mock-menu"><div class="hl">▶ Pasang Otomatis (mulai di sini)</div><div>Buka Aplikasi / Info Pemasangan</div><div>Reset Password Admin</div><hr><div>Perbarui Struktur Database</div></div>
    </div>
    <div class="grid2">
      <div class="tile"><i>1</i><div>Di spreadsheet salinan, tunggu menu <b>Pustaka Sekolah</b> muncul (±10 detik; muat ulang halaman jika belum ada), lalu klik <b>▶ Pasang Otomatis</b>.</div></div>
      <div class="tile"><i>2</i><div>Google meminta izin: pilih akun → <b>Advanced / Lanjutan</b> → <b>Go to … (unsafe)</b> → <b>Allow / Izinkan</b>. Lalu klik menu yang sama sekali lagi.</div></div>
      <div class="tile"><i>3</i><div>Saat diminta, tempel kode lisensi:
        ${state.kode ? html`<div class="copybox mt"><b>${state.kode}</b><button class="btn" id="copyCode">Salin</button></div>` : html`<span class="hint">(tidak diperlukan)</span>`}</div></div>
      <div class="tile"><i>4</i><div>Catat <b>username admin</b> dan <b>password sementara</b> yang tampil di jendela pemasangan. Biarkan jendela itu terbuka.</div></div>
    </div>
    <div class="alert i">Peringatan “Google belum memverifikasi aplikasi ini” muncul karena script dibuat khusus untuk spreadsheet Anda. Izin yang diminta hanya untuk spreadsheet ini dan untuk memeriksa lisensi.</div>
    <div class="actions"><button class="btn g" id="back">← Kembali</button>
      <button class="btn p lg" id="next">Sudah, lanjut →</button></div>`);
  $('#copyCode')?.addEventListener('click', () => copy(state.kode));
  $('#back').addEventListener('click', () => setStep(2));
  $('#next').addEventListener('click', () => setStep(4));
}

// ---------- Langkah 4: deploy & hubungkan ----------
function step4() {
  mount(main, html`
    <p class="eyebrow">Langkah 4 dari 4</p>
    <h2>Aktifkan Web App & buka aplikasi</h2>
    <p class="lead">Di jendela pemasangan spreadsheet, klik <b>Buka editor Apps Script</b>, lalu:</p>
    <div class="grid2">
      <div class="tile"><i>1</i><div>Klik tombol biru <b>Deploy</b> (kanan atas) → <b>New deployment</b>.</div></div>
      <div class="tile"><i>2</i><div>Klik ikon roda ⚙ → pilih <b>Web app</b>.</div></div>
      <div class="tile"><i>3</i><div>Atur <b>Execute as: Me</b> dan <b>Who has access: Anyone</b>, lalu klik <b>Deploy</b>.</div></div>
      <div class="tile"><i>4</i><div>Kembali ke jendela pemasangan, klik <b>Saya sudah deploy — cek sekarang</b>, lalu <b>Buka aplikasi</b>. Selesai!</div></div>
    </div>
    <form class="card" id="f" novalidate>
      <h3>Tombol “Buka aplikasi” tidak muncul?</h3>
      <div class="row">
        <label class="field">Tempel URL Web App dari jendela Deploy
          <input name="url" type="url" autocomplete="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec">
        </label>
        <button class="btn p lg" type="submit">Hubungkan</button>
      </div>
      <div id="res"></div>
    </form>
    <div class="actions"><button class="btn g" id="back">← Kembali</button><span></span></div>`);
  $('#back').addEventListener('click', () => setStep(3));
  const f = $('#f');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = normalizeApiUrl(f.elements.url.value);
    const res = $('#res');
    if (!isValidApiUrl(url)) {
      f.elements.url.setAttribute('aria-invalid', 'true');
      mount(res, html`<div class="alert e mt">URL belum sesuai. Gunakan URL Web App yang diawali https://script.google.com/ dan berakhiran /exec.</div>`);
      return;
    }
    f.elements.url.removeAttribute('aria-invalid');
    const btn = f.querySelector('button');
    btn.disabled = true;
    btn.textContent = 'Memeriksa…';
    try {
      const info = await api('system.info', {}, { url, token: null });
      if (info.kind === 'pusat') throw new Error('URL ini milik Pusat Lisensi, bukan spreadsheet sekolah.');
      if (!info.setupComplete) throw new Error('Web App terhubung, tetapi "Pasang Otomatis" belum selesai dijalankan di spreadsheet.');
      sessionStorage.removeItem(S_KEY);
      location.href = `../#/hubungkan?api=${encodeURIComponent(url)}&auto=1`;
    } catch (err) {
      mount(res, html`<div class="alert e mt">${err.message}</div>`);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Hubungkan';
    }
  });
}

main.tabIndex = -1;
document.querySelectorAll('#steps li').forEach((li) => {
  // Langkah yang sudah dilewati bisa diklik untuk kembali.
  li.addEventListener('click', () => { if (+li.dataset.step < (state.step || 1)) setStep(+li.dataset.step); });
});
setStep(state.step || 1);
