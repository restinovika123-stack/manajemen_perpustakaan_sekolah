// Konfigurasi frontend. Ganti nama aplikasi di sini (dan APP.NAME di apps-script/Config.gs).
export const CONFIG = {
  APP_NAME: 'Pustaka Sekolah',
  VERSION: '0.4.1',
  // Harus sama dengan APP.API_VERSION di backend.
  API_VERSION: 1,
  REQUEST_TIMEOUT_MS: 30000,
  // URL Web App Pusat Lisensi (panel super admin di /pusat/). Kosong = diminta saat membuka panel.
  CENTRAL_API_URL: 'https://script.google.com/macros/s/AKfycbz2xUYPa8bt4vpSEuxPOiON-L6GsdpRKN4af7x3wfoyZxVSBq2KD4RCX8qDXVugOvMn2A/exec',
  // Tautan "buat salinan" template spreadsheet sekolah (…/spreadsheets/d/<ID>/copy). Dipakai installer /pasang/.
  TEMPLATE_COPY_URL: 'https://docs.google.com/spreadsheets/d/1xzxGbIcNjYQKPswTwNS970Ezs5Mp-33cuj-ylsT65jE/copy',
  // Link panduan untuk sekolah (ganti dengan URL dokumentasi Anda di GitHub).
  GUIDE_URL: 'panduan/index.html',
  // Nomor WhatsApp penjual (format internasional tanpa +). Halaman panduan statis menulis nomor ini langsung di HTML.
  SUPPORT_WA: '6285788408882',
};
