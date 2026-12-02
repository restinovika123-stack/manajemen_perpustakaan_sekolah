# Panduan Deploy

Ada dua peran:

- **Penyedia aplikasi (Anda, super admin):** memelihara repositori GitHub dan frontend, menjalankan **Pusat Lisensi**, menyiapkan **template spreadsheet** yang berisi `Code.gs`, dan membuat kode lisensi untuk setiap pembeli.
- **Sekolah (pembeli):** membuat salinan template, memasukkan kode lisensi, men-deploy Web App, lalu memakai aplikasi.

```mermaid
sequenceDiagram
  participant P as Penyedia (super admin)
  participant Pusat as Pusat Lisensi (Pusat.gs)
  participant S as Sekolah
  participant T as Salinan template (Code.gs)
  P->>Pusat: Buat lisensi → PSTK-XXXX-…
  P->>S: Kirim kode + tautan salin template
  S->>T: Buat salinan, menu "Siapkan Database", masukkan kode
  T->>Pusat: license.check (kode, instanceId)
  Pusat-->>T: aktif → kode terikat ke spreadsheet ini
  S->>T: Deploy Web App, tempel URL di aplikasi, login
  loop setiap 12 jam
    T->>Pusat: license.check
  end
```

---

## A. Penyedia aplikasi (sekali saja)

### A1. Frontend di Cloudflare Pages

Repositori: `restinovika123-stack/manajemen_perpustakaan_sekolah`.

1. Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git** → pilih repositori.
2. Pengaturan build:
   - Framework preset: **None**
   - Build command: *(kosong)*
   - Build output directory: `frontend`
3. Simpan. Setiap `git push` ke `main` men-deploy ulang otomatis.
   - Aplikasi sekolah: `https://<proyek>.pages.dev/`
   - Panel super admin: `https://<proyek>.pages.dev/pusat/`

### A2. Pusat Lisensi (spreadsheet milik Anda)

1. Jalankan `node tools/build-gs.mjs` → menghasilkan `dist/Pusat.gs`.
2. Buat Google Spreadsheet baru di akun Anda, mis. **"Pusat Lisensi Pustaka Sekolah"**. **Jangan bagikan ke siapa pun.**
3. **Ekstensi → Apps Script** → hapus isi `Code.gs` → tempel seluruh isi `dist/Pusat.gs` → Simpan.
4. Muat ulang spreadsheet → menu **Pusat Lisensi → 1. Siapkan Pusat**. Catat username `superadmin` dan password sementaranya.
5. **Deploy → New deployment → Web app**: *Execute as: Me*, *Who has access: Anyone* → salin URL `/exec`.
6. Masukkan URL itu di dua tempat:
   - `build.config.json` → `"licenseServerUrl": "<URL /exec Pusat>"`
   - `frontend/assets/js/config.js` → `CENTRAL_API_URL: '<URL /exec Pusat>'`
7. Commit dan push. Buka `/pusat/`, login sebagai `superadmin`, lalu ganti password.

### A3. Template spreadsheet untuk sekolah

1. Jalankan `node tools/build-gs.mjs`. Pastikan outputnya menulis `lisensi: aktif`. Artinya URL Pusat sudah tertanam di `dist/Code.gs`.
2. Buat Google Spreadsheet baru, mis. **"Pustaka Sekolah — Database (Template)"**.
3. **Ekstensi → Apps Script** → hapus isi `Code.gs` → tempel seluruh isi `dist/Code.gs` → Simpan.
4. Project Settings → *Time zone*: **(GMT+07:00) Jakarta**.
5. **Jangan jalankan menu Siapkan Database di template.** Biarkan kosong.
6. Share → *General access: Anyone with the link — Viewer*. Tautan untuk pembeli:
   `https://docs.google.com/spreadsheets/d/<ID_TEMPLATE>/copy`

Saat sekolah membuat salinan, Google ikut menyalin kodenya, tetapi **tidak** menyalin Script Properties. Karena itu setiap salinan mendapat identitas (`instanceId`), pepper password, dan status lisensinya sendiri.

### A4. Menjual / memberikan akses ke sekolah baru

1. Panel `/pusat/` → **Buat lisensi baru**: nama pembeli, kontak, nama sekolah, tanggal berlaku (opsional).
2. Kirim ke pembeli: **kode lisensi** dan **tautan salin template**, beserta bagian **B** panduan ini.
3. Pantau kolom **Pemakaian**. Setelah sekolah melakukan aktivasi, kolom ini menampilkan "Terpasang", tanggal cek terakhir, versi, dan jumlah akun.

Tindakan lain di panel:

| Kebutuhan | Tindakan | Kapan berlaku di sekolah |
|---|---|---|
| Hentikan akses (belum bayar, langganan selesai) | **Nonaktifkan** | Pengecekan berikutnya (paling lambat ±12 jam) |
| Perpanjang langganan | **Ubah** → ganti *Berlaku sampai* | Pengecekan berikutnya |
| Sekolah pindah akun Google / membuat salinan baru | **Lepas ikatan**, lalu sekolah memasukkan kode di spreadsheet baru | Langsung; spreadsheet lama ditolak pada pengecekan berikutnya |
| Tambah staf penjualan | **Akun pusat** → peran *Operator* (hanya mengelola lisensi) | — |

> **Batasan yang perlu diketahui:** kode Apps Script di spreadsheet sekolah dapat dilihat dan diubah oleh pemiliknya. Pemeriksaan lisensi berfungsi sebagai pengendali administratif, bukan perlindungan anti-pembajakan mutlak.

### A5. Merilis versi backend baru

1. Ubah kode di `apps-script/` (dan/atau `central-script/`), lalu naikkan `APP.VERSION`. Naikkan `APP.API_VERSION` **hanya** jika perubahan tidak kompatibel, dan samakan `CONFIG.API_VERSION` di frontend.
2. Jika ada kolom/sheet baru, tambahkan di `Schema.gs`. Jangan mengganti nama kolom yang sudah ada.
3. `node --test tests/`, `node tools/build-gs.mjs`, `node tools/schema-doc.mjs`.
4. Perbarui `Code.gs` di template (untuk pembeli baru). Umumkan langkah **B4** ke sekolah lama.

---

## B. Sekolah (pembeli)

Gunakan akun Google milik perpustakaan/sekolah, bukan akun pribadi petugas yang bisa berganti.

### B1. Buat salinan template

Buka tautan salin dari penyedia → **Buat salinan**. Kode aplikasi (`Code.gs`) sudah terpasang di dalamnya.

### B2. Siapkan database

1. Buka salinan spreadsheet. Tunggu menu **Pustaka Sekolah** muncul (muat ulang halaman jika belum).
2. **Pustaka Sekolah → 1. Siapkan Database.** Saat pertama kali, Google meminta izin: pilih akun → *Advanced* → *Go to … (unsafe)* → *Allow*. Peringatan ini muncul karena script belum diverifikasi Google. Izin yang diminta hanya untuk spreadsheet ini dan untuk menghubungi server lisensi.
3. Masukkan **kode lisensi** (`PSTK-XXXX-XXXX-XXXX-XXXX`).
4. Catat **username `admin`** dan **password sementara** yang ditampilkan.

### B3. Deploy Web App

1. **Ekstensi → Apps Script → Deploy → New deployment.**
2. Klik ikon roda → **Web app**: *Execute as: **Me***, *Who has access: **Anyone***.
3. **Deploy**, izinkan akses bila diminta, lalu salin **Web app URL** (berakhiran `/exec`).

### B4. Memperbarui ke versi baru

1. Buka Apps Script, ganti seluruh isi `Code.gs` dengan versi terbaru dari penyedia, lalu Simpan.
2. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.** URL tidak berubah.
3. Jalankan **Pustaka Sekolah → 1. Siapkan Database** untuk menambah sheet/kolom baru. Data lama tidak dihapus.

### B5. Mulai memakai aplikasi

1. Buka alamat aplikasi, lalu tempel URL Web App di layar **Hubungkan ke database sekolah**.
   Tautan siap pakai untuk petugas: `https://<alamat-aplikasi>/#/hubungkan?api=<URL Web App>`
2. Login dengan `admin` + password sementara, lalu buat password baru.
3. Isi **Pengaturan → Profil & Aturan**. Buat akun petugas lain di **Kelola Pengguna** bila perlu.

### Masalah umum

| Pesan | Penyebab & solusi |
|---|---|
| *Lisensi belum diaktifkan* | Jalankan menu **Aktivasi / Ganti Kode Lisensi**. |
| *Kode lisensi ini sudah terpasang di spreadsheet lain* | Kode sudah dipakai di salinan lain. Minta penyedia melepas ikatannya. |
| *Lisensi dinonaktifkan / masa berlaku berakhir* | Hubungi penyedia aplikasi. Data sekolah tetap aman di spreadsheet. |
| *Lisensi tidak dapat diverifikasi lebih dari 7 hari* | Server lisensi tidak terjangkau. Periksa koneksi atau hubungi penyedia. |
| Lupa password admin | Menu **2. Reset Password Admin** di spreadsheet. |

### Backup sederhana (sebelum modul Backup Tahap 4)

- **File → Histori versi** dapat memulihkan isi spreadsheet ke waktu tertentu.
- **File → Buat salinan** secara berkala ke folder Drive privat. Salinan tidak membawa Script Properties, sehingga salinan cadangan baru dapat dipakai setelah lisensi dipindahkan dan password admin direset.

### Keamanan untuk sekolah

- Jangan bagikan spreadsheet ke pihak yang tidak berwenang. Siapa pun yang dapat mengedit spreadsheet dapat mereset password admin.
- Jangan sebar URL Web App atau kode lisensi secara publik.
- Gunakan "Ingat saya" hanya di perangkat pribadi.

---

## C. Pengembangan lokal

```
node tools/dev-server.mjs
```

| | URL | Login |
|---|---|---|
| Aplikasi sekolah | `http://localhost:8787` → URL Web App `http://localhost:8787/mock/exec` | `admin` + password sementara (dicetak di terminal) |
| Panel super admin | `http://localhost:8787/pusat/` → URL Pusat `http://localhost:8787/mock-pusat/exec` | `superadmin` + password sementara |

Backend tiruan menjalankan kode Apps Script yang sebenarnya. Data hanya tersimpan di memori. Satu lisensi demo sudah aktif di sekolah tiruan.

```
node --test tests/
```
