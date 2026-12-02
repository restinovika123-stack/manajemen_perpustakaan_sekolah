# Panduan Deploy

Ada dua peran:

- **Pengelola aplikasi** (Anda): memelihara repositori GitHub, frontend, dan template spreadsheet.
- **Sekolah**: menyalin template, menyiapkan database, men-deploy Web App, lalu memakai aplikasi.

---

## A. Pengelola aplikasi

### A1. Frontend di GitHub + Cloudflare Pages (disarankan)

1. Unggah repositori ini ke GitHub.
2. Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git** → pilih repositori.
3. Pengaturan build:
   - Framework preset: **None**
   - Build command: *(kosong)*
   - Build output directory: `frontend`
4. Simpan. Setiap `git push` ke branch utama akan men-deploy ulang otomatis. File `frontend/_headers` memasang header keamanan.

**Alternatif GitHub Pages:** Settings → Pages → Deploy from a branch, folder `/frontend` tidak didukung langsung; gunakan GitHub Actions *Static HTML* dengan `path: frontend`. CSP tetap berlaku lewat `<meta>` di `index.html`, tetapi header `_headers` tidak dipakai.

Ganti `GUIDE_URL` di `frontend/assets/js/config.js` ke halaman panduan sekolah Anda.

### A2. Menyiapkan kode untuk sekolah (satu file `Code.gs`)

Sekolah hanya membutuhkan **satu file kode**. Buat dari sumber di `apps-script/`:

```
node tools/build-gs.mjs
```

Hasilnya `dist/Code.gs` (semua modul digabung). Bagikan file ini, misalnya lewat halaman *Releases* di GitHub atau tautan "raw" ke `dist/Code.gs`. Struktur sheet tidak perlu disiapkan manual karena menu **Siapkan Database** membuatnya sendiri.

> Opsional: Anda juga bisa menyediakan spreadsheet template yang sudah berisi kode, lalu membagikan tautan `.../copy`. Jangan jalankan Setup di template itu.
> Untuk pengembang: [clasp](https://github.com/google/clasp) (`clasp push` dari folder `apps-script/`) bisa dipakai sebagai pengganti menyalin manual.

### A3. Merilis versi backend baru

1. Perbarui kode di `apps-script/`, naikkan `APP.VERSION`. Naikkan `APP.API_VERSION` **hanya** jika perubahan tidak kompatibel (dan samakan `CONFIG.API_VERSION` di frontend).
2. Jika ada kolom/sheet baru, tambahkan di `Schema.gs` (jangan ganti nama kolom lama), naikkan `APP.SCHEMA_VERSION`.
3. Jalankan `node --test tests/` dan `node tools/schema-doc.mjs`.
4. Jalankan `node tools/build-gs.mjs`, terbitkan `dist/Code.gs` yang baru, lalu umumkan ke sekolah langkah **B4**.

---

## B. Sekolah

### B1. Buat spreadsheet dan tempel kode

Gunakan akun Google milik perpustakaan/sekolah, bukan akun pribadi petugas yang bisa berganti.

1. Buat Google Spreadsheet baru, mis. **"Database Perpustakaan SD Negeri 1 Contoh"**.
2. **Ekstensi → Apps Script.** Hapus seluruh isi `Code.gs`, lalu tempel seluruh isi file **`Code.gs`** dari pengelola aplikasi. Klik **Simpan** (ikon disket).
3. (Disarankan) **Project Settings** (ikon roda) → **Time zone: (GMT+07:00) Jakarta**.
4. Kembali ke tab spreadsheet dan muat ulang halaman.

### B2. Siapkan database

1. Buka salinan spreadsheet. Tunggu menu **Pustaka Sekolah** muncul (muat ulang halaman jika belum).
2. **Pustaka Sekolah → 1. Siapkan Database.** Saat pertama kali, Google meminta izin: pilih akun → *Advanced* → *Go to … (unsafe)* → *Allow*. (Peringatan ini muncul karena script belum diverifikasi Google; izin yang diminta hanya untuk spreadsheet ini.)
3. Catat **username `admin`** dan **password sementara** yang ditampilkan.

### B3. Deploy Web App

1. **Ekstensi → Apps Script → Deploy → New deployment.**
2. Klik ikon roda → **Web app**.
   - Description: `v0.1.0`
   - Execute as: **Me**
   - Who has access: **Anyone**
3. **Deploy**, izinkan akses bila diminta, lalu salin **Web app URL** (berakhiran `/exec`).

### B4. Memperbarui backend ke versi baru

1. Buka Apps Script, ganti seluruh isi `Code.gs` dengan file `Code.gs` versi terbaru, lalu Simpan.
2. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.** URL tetap sama, jadi aplikasi tidak perlu dihubungkan ulang.
3. Jalankan **Pustaka Sekolah → 1. Siapkan Database** untuk menambah sheet/kolom baru (data lama tidak dihapus).

### B5. Mulai memakai aplikasi

1. Buka alamat aplikasi, tempel URL Web App di layar **Hubungkan ke database sekolah**.
   Tautan siap pakai untuk petugas: `https://<alamat-aplikasi>/#/hubungkan?api=<URL Web App>`
2. Login dengan `admin` + password sementara, lalu buat password baru.
3. Isi **Pengaturan → Profil & Aturan**.
4. Buat akun petugas lain di **Pengaturan → Kelola Pengguna** (opsional).

### Lupa password admin

Buka spreadsheet → **Pustaka Sekolah → 2. Reset Password Admin** → masukkan username. Password sementara baru ditampilkan; akun dibuka kuncinya dan semua sesinya diakhiri. Hanya orang yang punya akses edit spreadsheet yang bisa melakukannya.

### Backup sederhana (sebelum modul Backup Tahap 4 tersedia)

- **File → Buat salinan** secara berkala, simpan di folder Drive privat. Salinan tidak membawa Script Properties, jadi salinan cadangan tidak bisa langsung dipakai login; pemulihan memerlukan **Reset Password Admin**.
- **File → Histori versi** dapat memulihkan isi spreadsheet ke waktu tertentu.

### Keamanan untuk sekolah

- Jangan bagikan spreadsheet ke pihak yang tidak berwenang; siapa pun yang dapat mengedit spreadsheet dapat mereset password admin.
- Jangan sebar URL Web App secara publik.
- Gunakan "Ingat saya" hanya di perangkat pribadi.

---

## C. Pengembangan lokal

```
node tools/dev-server.mjs
```

Buka `http://localhost:8787`, tempel URL `http://localhost:8787/mock/exec`, login dengan `admin` + password sementara yang dicetak di terminal. Backend tiruan menjalankan kode `apps-script/*.gs` yang sebenarnya; data hanya di memori.

```
node --test tests/
```
