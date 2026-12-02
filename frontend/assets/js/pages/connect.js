// Layar "Hubungkan Sekolah": menempelkan URL Web App Apps Script milik sekolah.
import { CONFIG } from '../config.js';
import { store } from '../store.js';
import { api, isValidApiUrl, normalizeApiUrl, ApiError } from '../api.js';
import { html, mount, $, withBusy, showFormError } from '../ui.js';

export function renderConnect(root, { navigate }) {
  // Mendukung tautan siap pakai: .../#/hubungkan?api=<URL Web App>
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const prefill = params.get('api') || store.getApiUrl() || '';

  mount(root, html`
    <div class="auth">
      <div class="auth-card">
        <div class="auth-brand">
          <img src="assets/img/icon.svg" alt="" width="40" height="40">
          <h1>${CONFIG.APP_NAME}</h1>
        </div>
        <h2>Hubungkan ke database sekolah</h2>
        <p class="muted">Tempel URL Web App dari spreadsheet perpustakaan sekolah Anda.
          URL ini didapat setelah menjalankan <em>Deploy → New deployment → Web app</em> di Apps Script.</p>
        <form id="connectForm" novalidate>
          <div class="form-alert alert alert-error" hidden></div>
          <label class="field">
            <span>URL Web App</span>
            <input name="apiUrl" type="url" inputmode="url" autocomplete="off" spellcheck="false" required
              placeholder="https://script.google.com/macros/s/…/exec" value="${prefill}">
          </label>
          <button class="btn btn-primary btn-block" type="submit">Hubungkan</button>
        </form>
        <details class="help">
          <summary>Belum punya URL Web App?</summary>
          <ol>
            <li>Buat Google Spreadsheet baru, buka <strong>Ekstensi → Apps Script</strong>, tempel file <code>Code.gs</code> dari pengelola aplikasi, lalu simpan.</li>
            <li>Muat ulang spreadsheet, pilih menu <strong>${CONFIG.APP_NAME} → 1. Siapkan Database</strong>. Catat password admin sementara.</li>
            <li>Buka <strong>Ekstensi → Apps Script → Deploy → New deployment</strong>, pilih jenis <em>Web app</em>,
              <em>Execute as: Me</em>, <em>Who has access: Anyone</em>.</li>
            <li>Salin URL yang berakhiran <code>/exec</code> dan tempel di atas.</li>
          </ol>
          <p><a href="${CONFIG.GUIDE_URL}" target="_blank" rel="noopener">Panduan lengkap</a></p>
        </details>
      </div>
    </div>`);

  const form = $('#connectForm', root);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    const url = normalizeApiUrl(form.elements.apiUrl.value);
    showFormError(form, null);
    if (!isValidApiUrl(url)) {
      showFormError(form, new ApiError('VALIDATION',
        'URL tidak valid. Gunakan URL Web App yang diawali https://script.google.com/ dan berakhiran /exec.', { field: 'apiUrl' }));
      return;
    }
    await withBusy(btn, async () => {
      try {
        const info = await api('system.info', {}, { url, token: null });
        if (info.apiVersion !== CONFIG.API_VERSION) {
          throw new ApiError('VERSION', `Versi backend sekolah (API v${info.apiVersion}) tidak cocok dengan aplikasi (API v${CONFIG.API_VERSION}). Perbarui kode Apps Script sesuai panduan.`);
        }
        if (!info.setupComplete) {
          throw new ApiError('NOT_SETUP', 'Terhubung, tetapi database belum disiapkan. Buka spreadsheet lalu jalankan menu "1. Siapkan Database".');
        }
        if (store.getApiUrl() !== url) store.clearSession();
        store.setApiUrl(url);
        store.setSchool({
          namaSekolah: info.namaSekolah,
          namaPerpustakaan: info.namaPerpustakaan,
          jenjang: info.jenjang,
          backendVersion: info.version,
        });
        navigate('/login');
      } catch (err) {
        showFormError(form, err);
      }
    });
  });
}
