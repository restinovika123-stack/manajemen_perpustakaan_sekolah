# Pustaka Sekolah — Aplikasi Manajemen Perpustakaan Sekolah

Aplikasi web untuk petugas perpustakaan SD/SMP/SMA/SMK: koleksi, anggota, peminjaman, kunjungan, inventaris, kegiatan literasi, dan laporan. Spesifikasi lengkap: [PRD](PRD_Aplikasi_Manajemen_Perpustakaan_Sekolah.md).

**Model:** seluruh frontend ada di GitHub (Cloudflare Pages). Sekolah hanya menerima **satu file `Code.gs`** (`dist/Code.gs`, hasil `node tools/build-gs.mjs`), menempelnya di Apps Script spreadsheet mereka, lalu men-deploy Web App dengan akun Google sekolah sendiri. Data setiap sekolah tetap di Drive sekolah tersebut.

Halaman pilihan arah desain: [design/pilihan-desain.html](design/pilihan-desain.html).

## Status

**Tahap 0 — Fondasi (selesai):**

- Skema 31 sheet sesuai PRD, dibuat otomatis oleh menu *Siapkan Database* (idempoten, menambah kolom baru tanpa menghapus data).
- Login/logout, sesi bertoken (8 jam, dapat dicabut), password PBKDF2 + salt + pepper, kunci akun setelah 5 kali gagal, password sementara wajib diganti.
- Kelola akun petugas (admin), profil sekolah & aturan peminjaman, log aktivitas.
- Router API dengan LockService, idempotensi `requestId`, format error terstandar.
- Frontend tanpa build: layar Hubungkan Sekolah, Login, Ganti Password, kerangka navigasi lengkap (menu PRD bagian 4), Dashboard awal, Profil & Aturan, Akun Saya, Kelola Pengguna. Responsif hingga ponsel.
- 17 tes backend (termasuk isolasi antar-sekolah) dan dev-server lokal.

**Berikutnya:** storyboard desain UI → Tahap 1 (buku, eksemplar, kategori, anggota, kelas, peminjaman, pengembalian, kunjungan, dashboard).

## Dokumentasi

- [Arsitektur & keamanan](docs/ARSITEKTUR.md) — termasuk penyesuaian terhadap PRD
- [Kontrak API](docs/API.md)
- [Skema database](docs/SKEMA_DATABASE.md)
- [Panduan deploy](docs/PANDUAN_DEPLOY.md) — untuk pengelola aplikasi dan sekolah

## Mulai cepat (lokal)

```
node tools/dev-server.mjs     # http://localhost:8787, URL Web App: http://localhost:8787/mock/exec
node --test tests/            # jalankan tes backend
node tools/schema-doc.mjs     # perbarui docs/SKEMA_DATABASE.md
```

Membutuhkan Node.js 20+ (hanya untuk tes & pengembangan; aplikasi produksi tidak memerlukan Node).
