# Pustaka Sekolah — Aplikasi Manajemen Perpustakaan Sekolah

Aplikasi web untuk petugas perpustakaan SD/SMP/SMA/SMK: koleksi, anggota, peminjaman, kunjungan, inventaris, kegiatan literasi, dan laporan. Spesifikasi lengkap: [PRD](PRD_Aplikasi_Manajemen_Perpustakaan_Sekolah.md).

## Model

- **Frontend** (repositori ini, folder `frontend/`) di-host di Cloudflare Pages. Semua sekolah memakai alamat yang sama.
- **Sekolah** memasang lewat installer **`/pasang/`** (±2–3 menit): mendapat **salinan template spreadsheet** yang sudah berisi `Code.gs`. Mereka menjalankan Setup dengan kode lisensi, lalu men-deploy Web App dengan akun Google sekolah sendiri. Data setiap sekolah tetap di Drive sekolah tersebut.
- **Super admin (penyedia)** mengelola lisensi sekolah di **Pusat Lisensi** (`dist/Pusat.gs`) melalui panel `/pusat/`: membuat kode, menonaktifkan, memperpanjang, dan memindahkan lisensi. Pusat tidak melihat data perpustakaan sekolah.

## Status

**Tahap 0 — Fondasi (selesai):**

- Skema 31 sheet sesuai PRD, dibuat otomatis oleh menu *Siapkan Database* (idempoten, menambah kolom baru tanpa menghapus data).
- Login/logout, sesi bertoken (8 jam, dapat dicabut), password PBKDF2 + salt + pepper, kunci akun setelah 5 kali gagal, password sementara wajib diganti.
- Kelola akun petugas (admin), profil sekolah & aturan peminjaman, log aktivitas.
- **Pusat Lisensi + panel super admin:** kode lisensi terikat ke satu spreadsheet, pengecekan tiap 12 jam, toleransi 7 hari saat offline, peran superadmin/operator.
- Frontend tanpa build: Hubungkan Sekolah, Login, Ganti Password, kerangka navigasi lengkap (menu PRD bagian 4), Dashboard awal, Profil & Aturan, Akun Saya, Kelola Pengguna. Responsif hingga ponsel.
- 28 tes (backend sekolah, isolasi antar-sekolah, integrasi lisensi) dan dev-server lokal.

**Desain & spesifikasi:** storyboard lengkap arah **B · Formal** dan PRD versi 1.1 (19 fitur pelengkap P1–P3: buku paket per kelas, bebas pustaka, hari libur, akreditasi, ekspor IPLM, dll.).

**Berikutnya:** menerapkan sistem desain B · Formal ke frontend → Tahap 1 (buku, eksemplar, kategori, anggota, kelas, peminjaman, pengembalian, kunjungan, dashboard).

## Dokumentasi

- [Panduan deploy](docs/PANDUAN_DEPLOY.md) — penyedia (Pusat, template, lisensi) dan sekolah (installer `/pasang/` ±2–3 menit)
- [Arsitektur & keamanan](docs/ARSITEKTUR.md) — termasuk penyesuaian terhadap PRD
- [Kontrak API](docs/API.md)
- [Skema database](docs/SKEMA_DATABASE.md)
- [Storyboard B · Formal](design/storyboard.html) — sistem desain + 69 layar (komputer & ponsel) dengan anotasi; `?alur=05` untuk satu alur
- [Pilihan arah desain](design/pilihan-desain.html)

## Perintah

```
node tools/build-gs.mjs       # dist/Code.gs (template sekolah) + dist/Pusat.gs
node tools/dev-server.mjs     # http://localhost:8787 (sekolah) dan /pusat/ (super admin), backend tiruan
node --test tests/            # semua tes
node tools/schema-doc.mjs     # perbarui docs/SKEMA_DATABASE.md
```

Membutuhkan Node.js 20+ hanya untuk build, tes, dan pengembangan. Aplikasi produksi tidak memerlukan Node.
