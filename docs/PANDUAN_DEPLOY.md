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
  P->>S: Kirim kode + alamat installer /pasang/
  S->>T: Installer /pasang/ → buat salinan, menu "Pasang Otomatis", masukkan kode
  T->>Pusat: license.check (kode, instanceId)
  Pusat-->>T: aktif → kode terikat ke spreadsheet ini
  S->>T: Deploy Web App → tombol "Buka aplikasi" → login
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
   - `build.config.json` → `"frontendUrl": "https://<proyek>.pages.dev"` (alamat aplikasi, untuk tombol **Buka aplikasi** di dialog pemasangan)
7. Commit dan push. Buka `/pusat/`, login sebagai `superadmin`, lalu ganti password.

### A3. Template spreadsheet untuk sekolah

1. Jalankan `node tools/build-gs.mjs`. Pastikan outputnya menulis `lisensi: aktif` dan `tombol "Buka aplikasi": https://…`. Artinya URL Pusat dan alamat aplikasi sudah tertanam di `dist/Code.gs`.
2. Buat Google Spreadsheet baru, mis. **"Pustaka Sekolah — Database (Template)"**.
3. **Ekstensi → Apps Script** → hapus isi `Code.gs` → tempel seluruh isi `dist/Code.gs` → Simpan.
4. Project Settings → *Time zone*: **(GMT+07:00) Jakarta**.
5. **Jangan jalankan menu Pasang Otomatis di template.** Biarkan kosong.
6. Share → *General access: Anyone with the link — Viewer*. Tautan untuk pembeli:
   `https://docs.google.com/spreadsheets/d/<ID_TEMPLATE>/copy`
7. Isi tautan itu di `frontend/assets/js/config.js` → `TEMPLATE_COPY_URL`, lalu commit dan push. Installer `/pasang/` memakai tautan ini.

Saat sekolah membuat salinan, Google ikut menyalin kodenya, tetapi **tidak** menyalin Script Properties. Karena itu setiap salinan mendapat identitas (`instanceId`), pepper password, dan status lisensinya sendiri.

### A4. Menjual / memberikan akses ke sekolah baru

1. Panel `/pusat/` → **Buat Lisensi**: nama pembeli, **nomor WhatsApp**, nama sekolah, tanggal berlaku (opsional), harga, tanggal bayar, dan nomor pesanan. Data pembelian tersimpan di sheet PENJUALAN.
2. Klik **Kirim ke WhatsApp pembeli** (atau dari halaman detail pembeli): WhatsApp terbuka dengan pesan berisi **kode lisensi**, panduan instalasi, dan alamat installer **`https://pustaka-sekolah-delta.vercel.app/pasang/`**. Installer memandu sekolah dari salin template sampai aplikasi terbuka.
3. Pantau **Dashboard**: bagian *Perlu ditindaklanjuti* menampilkan pembeli yang belum memasang, lama tidak aktif, memakai versi lama, atau belum punya nomor WhatsApp. Halaman detail pembeli menampilkan tanggal pemasangan, versi, dan jumlah akun.

**Memperbarui kode Pusat Lisensi** (perlu bila `dist/Pusat.gs` berubah): buka spreadsheet Pusat → **Ekstensi → Apps Script**, ganti seluruh isi kode dengan `dist/Pusat.gs`, simpan, lalu **Terapkan → Kelola deployment → ikon pensil → Versi: Versi baru → Terapkan**. Jangan membuat deployment baru, karena URL-nya akan berubah dan pengecekan lisensi sekolah gagal. Sheet PENJUALAN dibuat otomatis saat pembelian pertama dicatat.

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
4. Tambahkan entri di `CATATAN_RILIS` (`frontend/assets/js/pages/update.js`): versi, tanggal, dan perubahan dalam bahasa petugas.
5. Build juga menulis `frontend/pembaruan/Code.gs` dan `frontend/assets/js/rilis.js`. Setelah di-push, admin setiap sekolah otomatis melihat spanduk **“Versi baru aplikasi tersedia”** dan halaman **Pengaturan → Pembaruan Aplikasi** (langkah B4).
6. Perbarui `Code.gs` di template (untuk pembeli baru).

---

## B. Sekolah (pembeli)

Gunakan akun Google milik perpustakaan/sekolah, bukan akun pribadi petugas yang bisa berganti.

### B1. Cara cepat: installer (±2–3 menit, disarankan)

Panduan bergambar dengan video untuk pembeli: **`https://<alamat-aplikasi>/panduan-instalasi/`**.

Buka **`https://<alamat-aplikasi>/pasang/`** dan ikuti 4 langkah:

| Langkah | Yang dilakukan | Waktu |
|---|---|---|
| 1. Kode lisensi | Masukkan kode `PSTK-…`; installer memeriksa keabsahannya tanpa mengikatnya | ±20 detik |
| 2. Salin template | Klik **Buat salinan template** → **Buat salinan** di Google | ±20 detik |
| 3. Pasang Otomatis | Di spreadsheet: menu **Pustaka Sekolah → ▶ Pasang Otomatis**, izinkan akses Google, tempel kode lisensi. Jendela pemasangan langsung terbuka lalu menyiapkan database, akun admin, dan jadwal otomatis (eksekusi terpisah, sehingga lamanya mengisi izin/lisensi tidak memotong batas 6 menit Google) | ±40 detik |
| 4. Aktifkan & buka | Di jendela pemasangan: **Buka editor Apps Script** → **Deploy → New deployment → Web app** (*Execute as: Me*, *Who has access: Anyone*) → **Salin** URL `/exec` → kembali, klik **Saya sudah deploy — cek sekarang** → tempel URL bila diminta → **Periksa & lanjut** → **Buka aplikasi & login** | ±60 detik |

Jendela pemasangan memeriksa URL Web App sungguhan (harus dapat dibuka publik dan menjawab sebagai Pustaka Sekolah) sebelum menampilkan **Buka aplikasi & login**. URL tersimpan di Script Properties `WEBAPP_URL`, sehingga menu **Buka Aplikasi / Info Pemasangan** selalu memberi tautan yang benar. `ScriptApp.getService().getUrl()` tidak dipakai mentah-mentah karena dapat mengembalikan URL deployment HEAD yang tidak publik.

> Peringatan "Google belum memverifikasi aplikasi ini" saat memberi izin itu normal: script dibuat khusus untuk spreadsheet sekolah dan hanya meminta akses ke spreadsheet tersebut serta ke server lisensi.

### B2. Cara manual (tanpa installer)

1. Buka tautan salin template → **Buat salinan**.
2. Di salinan: menu **Pustaka Sekolah → ▶ Pasang Otomatis** (izinkan akses, masukkan kode lisensi). Catat **username `admin`** dan **password sementara**.
3. **Ekstensi → Apps Script → Deploy → New deployment** → ikon roda → **Web app** (*Execute as: **Me***, *Who has access: **Anyone***) → **Deploy** → salin URL `/exec`.
4. Buka alamat aplikasi dan tempel URL tersebut di layar **Hubungkan ke database sekolah**.

Menu **Buka Aplikasi / Info Pemasangan** dapat dibuka kapan saja untuk menampilkan ulang tautan aplikasi sekolah.

### B4. Memperbarui ke versi baru

Admin melihat popup **“Pembaruan aplikasi tersedia”** (sekali sehari sampai diperbarui; petugas tidak melihatnya) dan spanduk **“Versi baru aplikasi tersedia”** di aplikasi. Buka **Pengaturan → Pembaruan Aplikasi**, lalu:

1. Buat backup (tombol di halaman tersebut).
2. Tekan **Salin kode terbaru** (atau Unduh berkas Code.gs).
3. **Buka editor Apps Script** (tombol tersedia), pilih `Code.gs`, `Ctrl+A` → `Ctrl+V` → `Ctrl+S`.
4. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.** URL tidak berubah.
5. Tekan **Saya sudah selesai, cek ulang** — versi server harus sama dengan versi terbaru.

Sheet/kolom baru ditambahkan otomatis saat permintaan pertama setelah pembaruan (`autoMigrate_`). Menu **Pustaka Sekolah → Perbarui Struktur Database** tetap tersedia bila ingin menjalankannya manual. Data lama tidak dihapus.

### B5. Mulai memakai aplikasi

1. Petugas lain cukup membuka tautan dari menu **Buka Aplikasi / Info Pemasangan** (bentuknya `https://<alamat-aplikasi>/#/hubungkan?api=<URL Web App>&auto=1`), atau menempel URL Web App di layar **Hubungkan ke database sekolah**.
2. Login dengan `admin` + password sementara, lalu buat password baru.
3. Isi **Pengaturan → Profil & Aturan**. Buat akun petugas lain di **Kelola Pengguna** bila perlu.

### Masalah umum

| Pesan | Penyebab & solusi |
|---|---|
| *Lisensi belum diaktifkan* | Jalankan menu **Aktivasi / Ganti Kode Lisensi**. |
| *Kode lisensi ini sudah terpasang di spreadsheet lain* | Kode sudah dipakai di salinan lain. Minta penyedia melepas ikatannya. |
| *Lisensi dinonaktifkan / masa berlaku berakhir* | Hubungi penyedia aplikasi. Data sekolah tetap aman di spreadsheet. |
| *Lisensi tidak dapat diverifikasi lebih dari 7 hari* | Server lisensi tidak terjangkau. Periksa koneksi atau hubungi penyedia. |
| Lupa password admin / jendela pemasangan tertutup sebelum dicatat | Menu **Reset Password Admin** di spreadsheet. |
| Menu **Pustaka Sekolah** tidak muncul | Tunggu 10–20 detik (script ±350 KB dimuat dulu) atau muat ulang halaman; salinan baru kadang perlu dibuka ulang sekali. |
| *URL belum bisa dibuka* saat menempel URL | Akses deployment harus **Siapa saja / Anyone**. |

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
