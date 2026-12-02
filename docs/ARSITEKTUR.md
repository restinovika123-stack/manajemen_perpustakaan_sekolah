# Arsitektur Pustaka Sekolah

## Model distribusi: satu sekolah = satu salinan template

Aplikasi memakai model yang sama dengan aplikasi seperti AgendaGuru:

- **Frontend bersama** (HTML/CSS/JS di GitHub, di-host di Cloudflare Pages atau GitHub Pages). Semua sekolah memakai alamat aplikasi yang sama.
- **Backend & database milik sekolah.** Sekolah hanya menerima satu file `Code.gs` (gabungan `apps-script/*.gs`, dibuat dengan `node tools/build-gs.mjs`). Sekolah menempelnya di Apps Script pada spreadsheet milik mereka, menjalankan Setup, lalu men-deploy Web App dengan akun Google sekolah sendiri.
- Frontend menyimpan **URL Web App sekolah** di browser (layar *Hubungkan Sekolah*), lalu semua permintaan dikirim ke URL itu.

```mermaid
flowchart LR
  subgraph GH[GitHub]
    repo[(Repositori<br/>frontend + apps-script)]
  end
  repo -- deploy otomatis --> pages[Cloudflare Pages / GitHub Pages<br/>frontend statis]

  subgraph A[Akun Google Sekolah A]
    sa[(Spreadsheet A<br/>+ Apps Script A)] --> wa[Web App A /exec]
  end
  subgraph B[Akun Google Sekolah B]
    sb[(Spreadsheet B<br/>+ Apps Script B)] --> wb[Web App B /exec]
  end

  pa[Browser petugas A] -- memuat aplikasi --> pages
  pb[Browser petugas B] -- memuat aplikasi --> pages
  pa -- POST JSON --> wa
  pb -- POST JSON --> wb
```

### Alur permintaan

1. Petugas membuka aplikasi (frontend statis).
2. Frontend mengirim `POST` berisi JSON (`Content-Type: text/plain`) ke URL Web App sekolahnya.
3. `doPost` di Apps Script memvalidasi permintaan, sesi, dan peran; menjalankan aksi di dalam `LockService` bila mengubah data.
4. Apps Script membaca/menulis spreadsheet tempat ia terikat (`@OnlyCurrentDoc`).
5. Respons JSON dikembalikan langsung ke browser.

`text/plain` dipakai agar browser tidak mengirim *CORS preflight* (Apps Script tidak menangani `OPTIONS`). Respons `ContentService` Apps Script sudah mengizinkan origin mana pun.

## Penyesuaian terhadap PRD

PRD awal mengasumsikan satu backend terpusat dengan Master Spreadsheet. Dengan model distribusi template, beberapa bagian berubah:

| PRD | Implementasi | Alasan |
|---|---|---|
| Master Spreadsheet (`TENANTS`, `ACCOUNTS`, `SESSIONS`) | Tidak ada. Akun dan sesi disimpan di sheet `USERS` dan `SESSIONS` milik masing-masing sekolah. | Tidak ada server pusat; tiap sekolah memegang datanya sendiri. |
| Isolasi tenant oleh backend (FR-AUTH-03) | Isolasi fisik: tiap sekolah punya spreadsheet, Script Properties, dan deployment sendiri. Token sekolah A tidak dikenal oleh Web App sekolah B. | Lebih kuat daripada pemisahan logis; diuji di `tests/backend.test.mjs`. |
| Cloudflare Worker sebagai API proxy | **Tidak dipakai** pada fondasi. Frontend memanggil Web App langsung. | URL tujuan berbeda per sekolah; Worker yang meneruskan ke URL bebas menjadi *open proxy*. Pemanggilan langsung sudah bekerja tanpa CORS preflight. Worker dapat ditambahkan kelak bila perlu (mis. rate limit) dengan daftar URL yang diizinkan. |
| Pengelola platform mendaftarkan tenant & akun | Sekolah menyalin template sendiri. Menu **Siapkan Database** membuat akun `admin` dengan password sementara. Admin sekolah membuat akun petugas lain dari aplikasi. | Tidak ada pendaftaran terpusat. |
| `spreadsheetId` tidak boleh dikirim frontend | Terpenuhi: frontend hanya tahu URL Web App; script bekerja pada spreadsheet tempat ia terikat. | — |
| Sheet tenaga perpustakaan | Ditambah sheet `TENAGA` (PRD 5.19), `ARSIP_LAPORAN` (6.7), `BACKUP_LOG` (11). | Kebutuhan PRD yang belum punya sheet. |

### Konsekuensi yang perlu diketahui

- **Pembaruan kode backend tidak otomatis.** Saat versi baru Apps Script dirilis, setiap sekolah perlu memperbarui kodenya (lihat `PANDUAN_DEPLOY.md`). Frontend memeriksa `apiVersion` dan menolak terhubung jika tidak cocok, sehingga perubahan yang tidak kompatibel terlihat jelas.
- **Kuota Apps Script per akun sekolah**, bukan per platform. Beban satu sekolah tidak memengaruhi sekolah lain.
- **Pengembang/pengelola aplikasi tidak memiliki akses ke data sekolah** kecuali sekolah membagikan spreadsheet-nya.

## Struktur repositori

```
apps-script/          Kode backend (salin ke Apps Script template)
  Config.gs           Konstanta aplikasi & keamanan
  Schema.gs           Definisi semua sheet + tipe kolom
  Db.gs               Akses data berbasis header, konversi tipe, LockService
  Auth.gs             PBKDF2, sesi, login/logout/ganti password
  Users.gs            Kelola akun petugas (admin)
  Settings.gs         Profil sekolah & aturan
  Log.gs              LOG_AKTIVITAS
  Router.gs           doPost/doGet, daftar route, idempotensi
  Setup.gs            Menu spreadsheet, setup database, reset admin, trigger
  appsscript.json     Manifest (V8, Asia/Jakarta, Web App)
frontend/             Aplikasi web statis (tanpa build)
  index.html, _headers
  assets/css/app.css
  assets/js/          config, api, store, ui, menu, app (router), pages/*
tests/                Tes backend di Node (tiruan layanan Apps Script)
tools/                dev-server lokal, generator dokumentasi skema
docs/                 Dokumentasi
```

## Keamanan

| Aspek | Implementasi |
|---|---|
| Password | PBKDF2-HMAC-SHA256, salt acak per akun, *pepper* di Script Properties (tidak ikut tersimpan di sheet), jumlah iterasi disimpan per akun. |
| Akun baru / reset | Password sementara acak, ditampilkan sekali, wajib diganti sebelum aksi lain (`PASSWORD_CHANGE_REQUIRED`). |
| Brute force | 5 kali gagal → akun dikunci 15 menit. Pesan error sama untuk username tidak dikenal dan password salah. |
| Sesi | Token acak 64 hex; sheet hanya menyimpan SHA-256 token. Berlaku 8 jam, dapat dicabut (logout, ganti password, nonaktifkan akun, reset). Cache 10 menit untuk validasi cepat; pencabutan menghapus cache. |
| Otorisasi | Setiap route non-publik memeriksa sesi, status akun, dan peran (`admin` untuk kelola akun). Admin terakhir tidak bisa dinonaktifkan. |
| Integritas data | Semua aksi tulis berjalan di `LockService`. Aksi bertanda `idempotent` memakai `requestId` sehingga kiriman ganda tidak diproses dua kali. |
| Injeksi | Kolom teks diformat `@` sehingga isian seperti `=HYPERLINK(...)` disimpan sebagai teks. Frontend meng-escape semua nilai (template `html```). CSP membatasi skrip ke origin sendiri dan koneksi hanya ke `script.google.com`. |
| Log | `LOG_AKTIVITAS` mencatat login, perubahan akun, pengaturan, setup. Kunci sensitif (`password`, `token`, `hash`, `salt`) disamarkan. |
| Izin Google | `@OnlyCurrentDoc`: script hanya meminta akses ke spreadsheet itu sendiri, bukan seluruh Drive. |

### Batasan yang diketahui

- Web App harus berakses **Anyone** agar frontend dapat memanggilnya; perlindungan data sepenuhnya bergantung pada autentikasi di `doPost`. URL Web App sebaiknya tidak disebar ke publik.
- Akun Google Workspace sekolah tertentu dapat melarang deployment "Anyone" oleh kebijakan admin domain. Gunakan akun Google pribadi milik perpustakaan bila terjadi.
- Jika *Script Properties* hilang (mis. sekolah memulihkan spreadsheet dari salinan), pepper berubah dan semua password tidak valid. Pemulihan: menu **Reset Password Admin**, lalu admin mereset akun lain.
- Sheets/Apps Script bukan database transaksional. Batas kuota dan kinerja perlu diuji pada data besar (PRD bagian 9 & 10).
