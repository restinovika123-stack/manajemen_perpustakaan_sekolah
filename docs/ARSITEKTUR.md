# Arsitektur Pustaka Sekolah

## Model distribusi: satu sekolah = satu salinan template

Aplikasi memakai model yang sama dengan aplikasi seperti AgendaGuru:

- **Frontend bersama** (HTML/CSS/JS di GitHub, di-host di Cloudflare Pages atau GitHub Pages). Semua sekolah memakai alamat aplikasi yang sama.
- **Backend & database milik sekolah.** Sekolah membuat salinan *template spreadsheet* yang sudah berisi `Code.gs` (gabungan `apps-script/*.gs`, dibuat dengan `node tools/build-gs.mjs`). Sekolah lalu menjalankan Setup dan men-deploy Web App dengan akun Google sekolah sendiri.
- **Pusat Lisensi milik penyedia (super admin).** Spreadsheet + `Pusat.gs` yang mencatat lisensi tiap sekolah. `Code.gs` sekolah mengecek status lisensinya ke pusat; panel super admin ada di `/pusat/`. Pusat hanya menerima kode lisensi, identitas salinan, nama sekolah, NPSN, versi, dan jumlah akun. Data perpustakaan tidak pernah dikirim.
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

  subgraph PZ[Akun Google penyedia]
    pz[(Spreadsheet Pusat Lisensi<br/>+ Pusat.gs)] --> wp[Web App Pusat /exec]
  end
  wa -. license.check tiap 12 jam .-> wp
  wb -. license.check tiap 12 jam .-> wp
  sadm[Panel /pusat/ super admin] -- POST JSON --> wp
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
| Master Spreadsheet (`TENANTS`, `ACCOUNTS`, `SESSIONS`) | Diganti **Pusat Lisensi** (sheet `LISENSI`) yang hanya mengatur hak pakai. Akun petugas dan sesi tetap disimpan di sheet `USERS`/`SESSIONS` milik masing-masing sekolah. | Data sekolah tetap di Drive sekolah; penyedia hanya mengendalikan lisensi. |
| Isolasi tenant oleh backend (FR-AUTH-03) | Isolasi fisik: tiap sekolah punya spreadsheet, Script Properties, dan deployment sendiri. Token sekolah A tidak dikenal oleh Web App sekolah B. | Lebih kuat daripada pemisahan logis; diuji di `tests/backend.test.mjs`. |
| Cloudflare Worker sebagai API proxy | **Tidak dipakai** pada fondasi. Frontend memanggil Web App langsung. | URL tujuan berbeda per sekolah; Worker yang meneruskan ke URL bebas menjadi *open proxy*. Pemanggilan langsung sudah bekerja tanpa CORS preflight. Worker dapat ditambahkan kelak bila perlu (mis. rate limit) dengan daftar URL yang diizinkan. |
| Pengelola platform mendaftarkan tenant & mengaktifkan/menonaktifkan sekolah (PRD 3.2) | **Super admin** di panel `/pusat/` membuat kode lisensi, menonaktifkan, memperpanjang, dan memindahkan lisensi. Sekolah menyalin template dan memasukkan kode saat Setup. Admin sekolah membuat akun petugasnya sendiri. | Sesuai PRD 3.2: pengelola platform tidak membuka data transaksi sekolah. |
| `spreadsheetId` tidak boleh dikirim frontend | Terpenuhi: frontend hanya tahu URL Web App; script bekerja pada spreadsheet tempat ia terikat. | — |
| Sheet tenaga perpustakaan | Ditambah sheet `TENAGA` (PRD 5.19), `ARSIP_LAPORAN` (6.7), `BACKUP_LOG` (11). | Kebutuhan PRD yang belum punya sheet. |

### Konsekuensi yang perlu diketahui

- **Pembaruan kode backend tidak otomatis.** Saat versi baru Apps Script dirilis, setiap sekolah perlu memperbarui kodenya (lihat `PANDUAN_DEPLOY.md`). Frontend memeriksa `apiVersion` dan menolak terhubung jika tidak cocok, sehingga perubahan yang tidak kompatibel terlihat jelas.
- **Kuota Apps Script per akun sekolah**, bukan per platform. Beban satu sekolah tidak memengaruhi sekolah lain.
- **Pengembang/pengelola aplikasi tidak memiliki akses ke data sekolah** kecuali sekolah membagikan spreadsheet-nya.

## Struktur repositori

```
apps-script/          Backend SEKOLAH (→ dist/Code.gs)
  Config.gs           Konstanta aplikasi, keamanan, URL pusat lisensi
  Schema.gs           Sheet khusus sekolah + DEFAULT_SETTINGS
  SchemaCommon.gs *   Sheet akun/sesi/log, pembuat & pemeriksa struktur sheet
  Db.gs *             Akses data berbasis header, konversi tipe, LockService
  Auth.gs *           PBKDF2, sesi, login/logout/ganti password, reset oleh pemilik
  Users.gs *          Kelola akun (admin)
  Http.gs *           doPost/doGet, pemeriksaan sesi & peran, idempotensi
  Util.gs *, Log.gs * Utilitas, LOG_AKTIVITAS
  Routes.gs           Daftar aksi API sekolah + system.info
  License.gs          Aktivasi & pengecekan lisensi ke pusat
  Settings.gs         Profil sekolah & aturan
  Setup.gs            Menu spreadsheet, setup database, reset admin, trigger
  Install.gs          Menu "Pasang Otomatis" + dialog panduan deploy & tombol "Buka aplikasi"
central-script/       Backend PUSAT LISENSI (→ dist/Pusat.gs, ditambah modul bertanda *)
  Config.gs, Schema.gs, Licenses.gs, Routes.gs, Setup.gs
frontend/             Aplikasi web statis (tanpa build)
  index.html          Aplikasi sekolah
  pusat/index.html    Panel super admin
  pasang/index.html   Installer terpandu untuk sekolah (±2–3 menit)
  assets/js/          config, api, store, ui, menu, app (router), pages/*, pusat/app.js
dist/                 Hasil build: Code.gs (template sekolah), Pusat.gs
build.config.json     URL Pusat Lisensi yang ditanam ke Code.gs saat build
tests/                Tes backend & integrasi lisensi di Node (tiruan layanan Apps Script)
tools/                build-gs, dev-server lokal, generator dokumentasi skema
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
| Izin Google | `@OnlyCurrentDoc`: script hanya meminta akses ke spreadsheet itu sendiri, bukan seluruh Drive. Ditambah izin koneksi eksternal (UrlFetchApp) untuk menghubungi Pusat Lisensi. |
| Lisensi | Kode `PSTK-XXXX-XXXX-XXXX-XXXX` (~80 bit acak) terikat ke `instanceId` salinan pertama yang mengaktifkannya. Status dicek ulang tiap 12 jam. Jika pusat tidak terjangkau, aplikasi tetap berjalan maksimal 7 hari sejak pengecekan terakhir yang berhasil. Peran pusat: `superadmin` (lisensi + akun pusat) dan `operator` (lisensi saja). Karena kode Apps Script bisa dibaca pemilik spreadsheet, lisensi adalah pengendali administratif, bukan DRM. |

### Batasan yang diketahui

- Web App harus berakses **Anyone** agar frontend dapat memanggilnya; perlindungan data sepenuhnya bergantung pada autentikasi di `doPost`. URL Web App sebaiknya tidak disebar ke publik.
- Akun Google Workspace sekolah tertentu dapat melarang deployment "Anyone" oleh kebijakan admin domain. Gunakan akun Google pribadi milik perpustakaan bila terjadi.
- Jika *Script Properties* hilang (mis. sekolah memulihkan spreadsheet dari salinan), pepper berubah dan semua password tidak valid. Pemulihan: menu **Reset Password Admin**, lalu admin mereset akun lain.
- Sheets/Apps Script bukan database transaksional. Batas kuota dan kinerja perlu diuji pada data besar (PRD bagian 9 & 10).
