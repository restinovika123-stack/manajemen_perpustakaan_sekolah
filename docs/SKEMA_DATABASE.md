# Skema Database (Google Sheets)

> Dihasilkan otomatis dari `apps-script/Schema.gs` dengan `node tools/schema-doc.mjs`. Jangan diedit manual.

Satu spreadsheet = satu sekolah. Baris 1 setiap sheet adalah header; kolom diakses berdasarkan nama header.
Kolom `createdAt/createdBy/updatedAt/updatedBy` adalah kolom audit.

| Tipe | Penyimpanan di sel |
|---|---|
| string | teks biasa (format `@`) |
| number | angka |
| bool | TRUE/FALSE |
| date | teks `YYYY-MM-DD` (zona waktu Asia/Jakarta) |
| datetime | teks ISO 8601 UTC, mis. `2026-12-02T03:15:00.000Z` |
| json | teks JSON |

## Daftar sheet

| Sheet | Kegunaan | Jumlah kolom |
|---|---|---|
| [SETTINGS](#settings) | Identitas sekolah/perpustakaan dan aturan (key-value) | 4 |
| [USERS](#users) | Akun petugas yang dapat login | 16 |
| [SESSIONS](#sessions) | Sesi login (hanya hash token yang disimpan) | 8 |
| [TAHUN_PELAJARAN](#tahun_pelajaran) | Tahun pelajaran | 10 |
| [KELAS](#kelas) | Tingkat dan rombongan belajar | 10 |
| [KATEGORI](#kategori) | Kategori/klasifikasi buku | 10 |
| [BUKU](#buku) | Data bibliografi judul buku | 20 |
| [EKSEMPLAR](#eksemplar) | Salinan fisik dan nomor inventaris | 16 |
| [ANGGOTA](#anggota) | Data anggota (siswa, guru, tendik, lainnya) | 14 |
| [PEMINJAMAN](#peminjaman) | Header transaksi peminjaman | 18 |
| [DETAIL_PINJAM](#detail_pinjam) | Eksemplar per transaksi peminjaman | 16 |
| [PENGEMBALIAN](#pengembalian) | Data pengembalian | 12 |
| [KUNJUNGAN](#kunjungan) | Kunjungan perpustakaan | 14 |
| [PENGADAAN](#pengadaan) | Header pengadaan/perolehan | 15 |
| [DETAIL_PENGADAAN](#detail_pengadaan) | Daftar buku dalam pengadaan | 12 |
| [PENERIMAAN](#penerimaan) | Penerimaan buku | 17 |
| [STOCK_OPNAME](#stock_opname) | Sesi pemeriksaan fisik | 14 |
| [DETAIL_STOCK_OPNAME](#detail_stock_opname) | Hasil pemeriksaan per eksemplar | 17 |
| [KONDISI_BUKU](#kondisi_buku) | Riwayat perubahan kondisi/status eksemplar | 13 |
| [PENGHAPUSAN](#penghapusan) | Usulan dan status penghapusan | 12 |
| [PROGRAM_KERJA](#program_kerja) | Program kerja perpustakaan | 17 |
| [KEGIATAN](#kegiatan) | Kegiatan literasi | 17 |
| [DOKUMENTASI](#dokumentasi) | Metadata file dokumentasi | 10 |
| [EVALUASI](#evaluasi) | Evaluasi dan tindak lanjut | 17 |
| [SARPRAS](#sarpras) | Sarana-prasarana | 14 |
| [TENAGA](#tenaga) | Data tenaga perpustakaan | 11 |
| [PELATIHAN](#pelatihan) | Pelatihan/pengembangan kompetensi | 11 |
| [KERJA_SAMA](#kerja_sama) | Kerja sama | 13 |
| [ARSIP_LAPORAN](#arsip_laporan) | Metadata laporan yang diarsipkan | 9 |
| [BACKUP_LOG](#backup_log) | Catatan backup | 6 |
| [LOG_AKTIVITAS](#log_aktivitas) | Jejak aktivitas | 9 |

## SETTINGS

Identitas sekolah/perpustakaan dan aturan (key-value)

| Kolom | Tipe |
|---|---|
| `key` | string |
| `value` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## USERS

Akun petugas yang dapat login

| Kolom | Tipe |
|---|---|
| `userId` | string |
| `username` | string |
| `nama` | string |
| `role` | string |
| `status` | string |
| `passwordHash` | string |
| `salt` | string |
| `iterations` | number |
| `mustChangePassword` | bool |
| `failedAttempts` | number |
| `lockedUntil` | datetime |
| `lastLoginAt` | datetime |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## SESSIONS

Sesi login (hanya hash token yang disimpan)

| Kolom | Tipe |
|---|---|
| `sessionId` | string |
| `tokenHash` | string |
| `userId` | string |
| `createdAt` | datetime |
| `expiresAt` | datetime |
| `lastSeenAt` | datetime |
| `revokedAt` | datetime |
| `userAgent` | string |

## TAHUN_PELAJARAN

Tahun pelajaran

| Kolom | Tipe |
|---|---|
| `tahunId` | string |
| `nama` | string |
| `tanggalMulai` | date |
| `tanggalSelesai` | date |
| `semesterAktif` | string |
| `isAktif` | bool |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## KELAS

Tingkat dan rombongan belajar

| Kolom | Tipe |
|---|---|
| `kelasId` | string |
| `tahunId` | string |
| `tingkat` | string |
| `namaRombel` | string |
| `waliKelas` | string |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## KATEGORI

Kategori/klasifikasi buku

| Kolom | Tipe |
|---|---|
| `kategoriId` | string |
| `kode` | string |
| `nama` | string |
| `nomorKlasifikasi` | string |
| `deskripsi` | string |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## BUKU

Data bibliografi judul buku

| Kolom | Tipe |
|---|---|
| `bukuId` | string |
| `nomorKlasifikasi` | string |
| `isbn` | string |
| `judul` | string |
| `pengarang` | string |
| `editorPenerjemah` | string |
| `penerbit` | string |
| `kotaTerbit` | string |
| `tahunTerbit` | number |
| `edisi` | string |
| `bahasa` | string |
| `kategoriId` | string |
| `jenjangPembaca` | string |
| `deskripsi` | string |
| `sampulFileId` | string |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## EKSEMPLAR

Salinan fisik dan nomor inventaris

| Kolom | Tipe |
|---|---|
| `eksemplarId` | string |
| `bukuId` | string |
| `nomorInduk` | string |
| `kodeBarcode` | string |
| `tanggalPerolehan` | date |
| `sumberPerolehan` | string |
| `hargaPerolehan` | number |
| `pengadaanId` | string |
| `lokasiRak` | string |
| `kondisi` | string |
| `status` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## ANGGOTA

Data anggota (siswa, guru, tendik, lainnya)

| Kolom | Tipe |
|---|---|
| `anggotaId` | string |
| `nomorInduk` | string |
| `nama` | string |
| `jenisAnggota` | string |
| `kelasId` | string |
| `kelasSnapshot` | string |
| `angkatan` | string |
| `kontak` | string |
| `tanggalBergabung` | date |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## PEMINJAMAN

Header transaksi peminjaman

| Kolom | Tipe |
|---|---|
| `pinjamId` | string |
| `nomorTransaksi` | string |
| `anggotaId` | string |
| `anggotaNamaSnapshot` | string |
| `kelasSnapshot` | string |
| `jenisAnggotaSnapshot` | string |
| `tahunId` | string |
| `tanggalPinjam` | date |
| `jatuhTempo` | date |
| `jumlahBuku` | number |
| `status` | string |
| `catatan` | string |
| `alasanBatal` | string |
| `requestId` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## DETAIL_PINJAM

Eksemplar per transaksi peminjaman

| Kolom | Tipe |
|---|---|
| `detailId` | string |
| `pinjamId` | string |
| `eksemplarId` | string |
| `bukuId` | string |
| `judulSnapshot` | string |
| `nomorIndukSnapshot` | string |
| `status` | string |
| `tanggalKembali` | date |
| `kondisiKembali` | string |
| `hariTerlambat` | number |
| `denda` | number |
| `pengembalianId` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## PENGEMBALIAN

Data pengembalian

| Kolom | Tipe |
|---|---|
| `pengembalianId` | string |
| `pinjamId` | string |
| `tanggalKembali` | date |
| `jumlahBuku` | number |
| `totalHariTerlambat` | number |
| `totalDenda` | number |
| `catatan` | string |
| `requestId` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## KUNJUNGAN

Kunjungan perpustakaan

| Kolom | Tipe |
|---|---|
| `kunjunganId` | string |
| `anggotaId` | string |
| `namaSnapshot` | string |
| `kelasSnapshot` | string |
| `jenisAnggotaSnapshot` | string |
| `tahunId` | string |
| `tanggal` | date |
| `waktuKunjungan` | datetime |
| `tujuan` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## PENGADAAN

Header pengadaan/perolehan

| Kolom | Tipe |
|---|---|
| `pengadaanId` | string |
| `nomorPengadaan` | string |
| `tanggal` | date |
| `sumberDana` | string |
| `penyedia` | string |
| `referensiDokumen` | string |
| `totalJudul` | number |
| `totalEksemplar` | number |
| `totalHarga` | number |
| `status` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## DETAIL_PENGADAAN

Daftar buku dalam pengadaan

| Kolom | Tipe |
|---|---|
| `detailId` | string |
| `pengadaanId` | string |
| `bukuId` | string |
| `judulSnapshot` | string |
| `jumlahDipesan` | number |
| `hargaSatuan` | number |
| `subtotal` | number |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## PENERIMAAN

Penerimaan buku

| Kolom | Tipe |
|---|---|
| `penerimaanId` | string |
| `pengadaanId` | string |
| `detailPengadaanId` | string |
| `bukuId` | string |
| `nomorReferensi` | string |
| `tanggalTerima` | date |
| `pihakPenyerah` | string |
| `pihakPenerima` | string |
| `jumlahDipesan` | number |
| `jumlahDiterima` | number |
| `kondisi` | string |
| `lampiranFileId` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## STOCK_OPNAME

Sesi pemeriksaan fisik

| Kolom | Tipe |
|---|---|
| `opnameId` | string |
| `nama` | string |
| `tanggalMulai` | date |
| `tanggalSelesai` | date |
| `status` | string |
| `pemeriksa` | string |
| `totalEksemplar` | number |
| `totalSesuai` | number |
| `totalSelisih` | number |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## DETAIL_STOCK_OPNAME

Hasil pemeriksaan per eksemplar

| Kolom | Tipe |
|---|---|
| `detailId` | string |
| `opnameId` | string |
| `eksemplarId` | string |
| `nomorIndukSnapshot` | string |
| `judulSnapshot` | string |
| `statusSistem` | string |
| `hasil` | string |
| `kondisiFisik` | string |
| `diperiksaOleh` | string |
| `diperiksaAt` | datetime |
| `catatan` | string |
| `penyesuaianDilakukan` | bool |
| `alasanPenyesuaian` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## KONDISI_BUKU

Riwayat perubahan kondisi/status eksemplar

| Kolom | Tipe |
|---|---|
| `riwayatId` | string |
| `eksemplarId` | string |
| `kondisiLama` | string |
| `kondisiBaru` | string |
| `statusLama` | string |
| `statusBaru` | string |
| `tanggal` | date |
| `alasan` | string |
| `sumber` | string |
| `referensiId` | string |
| `lampiranFileId` | string |
| `createdAt` | datetime |
| `createdBy` | string |

## PENGHAPUSAN

Usulan dan status penghapusan

| Kolom | Tipe |
|---|---|
| `penghapusanId` | string |
| `eksemplarId` | string |
| `tanggalUsulan` | date |
| `alasan` | string |
| `status` | string |
| `nomorDokumenPersetujuan` | string |
| `tanggalKeputusan` | date |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## PROGRAM_KERJA

Program kerja perpustakaan

| Kolom | Tipe |
|---|---|
| `programId` | string |
| `nama` | string |
| `tujuan` | string |
| `sasaran` | string |
| `jenisPeriode` | string |
| `periodeMulai` | date |
| `periodeSelesai` | date |
| `penanggungJawab` | string |
| `indikator` | string |
| `target` | string |
| `rencanaWaktu` | string |
| `anggaran` | number |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## KEGIATAN

Kegiatan literasi

| Kolom | Tipe |
|---|---|
| `kegiatanId` | string |
| `programId` | string |
| `nama` | string |
| `jenis` | string |
| `tanggal` | date |
| `lokasi` | string |
| `sasaran` | string |
| `jumlahPeserta` | number |
| `deskripsi` | string |
| `hasil` | string |
| `kendala` | string |
| `tindakLanjut` | string |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## DOKUMENTASI

Metadata file dokumentasi

| Kolom | Tipe |
|---|---|
| `dokumentasiId` | string |
| `refTipe` | string |
| `refId` | string |
| `namaFile` | string |
| `driveFileId` | string |
| `mimeType` | string |
| `ukuran` | number |
| `keterangan` | string |
| `createdAt` | datetime |
| `createdBy` | string |

## EVALUASI

Evaluasi dan tindak lanjut

| Kolom | Tipe |
|---|---|
| `evaluasiId` | string |
| `periode` | string |
| `programId` | string |
| `indikator` | string |
| `target` | string |
| `realisasi` | string |
| `capaian` | string |
| `kendala` | string |
| `rekomendasi` | string |
| `tindakLanjut` | string |
| `penanggungJawab` | string |
| `tenggat` | date |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## SARPRAS

Sarana-prasarana

| Kolom | Tipe |
|---|---|
| `sarprasId` | string |
| `nama` | string |
| `kategori` | string |
| `jumlah` | number |
| `kondisi` | string |
| `lokasi` | string |
| `tahunPerolehan` | number |
| `catatan` | string |
| `fotoFileId` | string |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## TENAGA

Data tenaga perpustakaan

| Kolom | Tipe |
|---|---|
| `tenagaId` | string |
| `nama` | string |
| `jabatan` | string |
| `statusPenugasan` | string |
| `kualifikasi` | string |
| `userId` | string |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## PELATIHAN

Pelatihan/pengembangan kompetensi

| Kolom | Tipe |
|---|---|
| `pelatihanId` | string |
| `tenagaId` | string |
| `namaPelatihan` | string |
| `tanggal` | date |
| `penyelenggara` | string |
| `sertifikatFileId` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## KERJA_SAMA

Kerja sama

| Kolom | Tipe |
|---|---|
| `kerjaSamaId` | string |
| `mitra` | string |
| `bentuk` | string |
| `tujuan` | string |
| `periodeMulai` | date |
| `periodeSelesai` | date |
| `dokumenFileId` | string |
| `hasil` | string |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## ARSIP_LAPORAN

Metadata laporan yang diarsipkan

| Kolom | Tipe |
|---|---|
| `arsipId` | string |
| `jenisLaporan` | string |
| `judul` | string |
| `periodeMulai` | date |
| `periodeSelesai` | date |
| `parameter` | json |
| `snapshotFileId` | string |
| `createdAt` | datetime |
| `createdBy` | string |

## BACKUP_LOG

Catatan backup

| Kolom | Tipe |
|---|---|
| `backupId` | string |
| `waktu` | datetime |
| `fileId` | string |
| `status` | string |
| `keterangan` | string |
| `createdBy` | string |

## LOG_AKTIVITAS

Jejak aktivitas

| Kolom | Tipe |
|---|---|
| `logId` | string |
| `waktu` | datetime |
| `userId` | string |
| `username` | string |
| `aksi` | string |
| `entitas` | string |
| `entitasId` | string |
| `ringkasan` | string |
| `data` | json |

## Nilai awal SETTINGS

| Key | Default |
|---|---|
| `namaSekolah` | _(kosong)_ |
| `npsn` | _(kosong)_ |
| `jenjang` | _(kosong)_ |
| `alamat` | _(kosong)_ |
| `kabupatenKota` | _(kosong)_ |
| `provinsi` | _(kosong)_ |
| `kepalaSekolah` | _(kosong)_ |
| `nipKepalaSekolah` | _(kosong)_ |
| `namaPerpustakaan` | _(kosong)_ |
| `kepalaPerpustakaan` | _(kosong)_ |
| `nipKepalaPerpustakaan` | _(kosong)_ |
| `lamaPinjamHari` | `7` |
| `maksPinjamPerAnggota` | `3` |
| `dendaAktif` | `false` |
| `dendaPerHari` | `0` |
| `jedaKunjunganMenit` | `30` |
| `tahunPelajaranAktif` | _(kosong)_ |
| `schemaVersion` | _(kosong)_ |
| `setupAt` | _(kosong)_ |

---

# Spreadsheet Pusat Lisensi (milik penyedia aplikasi)

Berisi sheet USERS, SESSIONS, dan LOG_AKTIVITAS dengan kolom yang sama seperti di atas, ditambah:

## LISENSI

Daftar lisensi sekolah. Kolom `instanceId` sampai `jumlahAkun` diisi otomatis saat sekolah melakukan aktivasi/pengecekan.

| Kolom | Tipe |
|---|---|
| `lisensiId` | string |
| `kodeLisensi` | string |
| `namaPemegang` | string |
| `kontak` | string |
| `namaSekolah` | string |
| `status` | string |
| `berlakuSampai` | date |
| `catatan` | string |
| `instanceId` | string |
| `terikatAt` | datetime |
| `lastCheckAt` | datetime |
| `lastVersion` | string |
| `namaSekolahTerlapor` | string |
| `npsnTerlapor` | string |
| `jumlahAkun` | number |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |
