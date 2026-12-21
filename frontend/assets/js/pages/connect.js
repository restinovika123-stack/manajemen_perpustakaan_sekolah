// Layar "Hubungkan Sekolah": menempelkan URL Web App Apps Script milik sekolah.
import { CONFIG } from '../config.js';
import { store } from '../store.js';
import { api, isValidApiUrl, normalizeApiUrl, ApiError } from '../api.js';
import { html, mount, authLayout, $, withBusy, showFormError } from '../ui.js';
import { icon } from '../icons.js';

export function renderConnect(root, { navigate }) {
  // Mendukung tautan siap pakai: .../#/hubungkan?api=<URL Web App>
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const prefill = params.get('api') || store.getApiUrl() || '';

  mount(root, authLayout(html`
        <div class="auth-badge auth-badge-lock">${icon('database')}</div>
        <h2 class="auth-title">Hubungkan Database Sekolah</h2>
        <p class="auth-sub">Tempel URL Web App dari spreadsheet perpustakaan sekolah Anda.
          URL ini didapat setelah menjalankan <em>Deploy → New deployment → Web app</em> di Apps Script.</p>
        <form id="connectForm" novalidate>
          <div class="form-alert alert alert-error" hidden></div>
          <div class="field field-lg">
            <label for="apiUrl">${icon('database')} URL Web App</label>
            <input id="apiUrl" name="apiUrl" type="url" inputmode="url" autocomplete="off" spellcheck="false" required
              placeholder="https://script.google.com/macros/s/…/exec" value="${prefill}">
          </div>
          <button class="btn btn-primary btn-block btn-xl" type="submit">${icon('arrow')}<span>Hubungkan</span></button>
        </form>
        <div class="install-cta">
          <b>Sekolah baru?</b> Pasang aplikasi dalam ±2–3 menit dengan panduan langkah demi langkah.
          <a class="btn btn-block" href="pasang/">${icon('plus')}<span>Pasang aplikasi untuk sekolah saya</span></a>
        </div>
        <p class="demo-cta">Ingin melihat dulu? <a href="demo/">Coba demo dengan data contoh →</a></p>
`));

  const form = $('#connectForm', root);
  const autoConnect = params.get('auto') === '1' && params.get('api');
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
        if (info.kind === 'pusat') {
          throw new ApiError('WRONG_KIND', 'URL ini milik Pusat Lisensi, bukan database sekolah. Gunakan URL Web App dari spreadsheet sekolah.', { field: 'apiUrl' });
        }
        if (info.apiVersion !== CONFIG.API_VERSION) {
          throw new ApiError('VERSION', `Versi backend sekolah (API v${info.apiVersion}) tidak cocok dengan aplikasi (API v${CONFIG.API_VERSION}). Perbarui kode Apps Script sesuai panduan.`);
        }
        if (!info.setupComplete) {
          throw new ApiError('NOT_SETUP', 'Terhubung, tetapi database belum disiapkan. Buka spreadsheet lalu jalankan menu "▶ Pasang Otomatis".');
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

  // Tautan dari installer / dialog "Pasang Otomatis" (…#/hubungkan?api=…&auto=1): hubungkan langsung.
  if (autoConnect) form.requestSubmit();
}
