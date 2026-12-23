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
| [BUKU](#buku) | Data bibliografi judul buku | 22 |
| [EKSEMPLAR](#eksemplar) | Salinan fisik dan nomor inventaris | 16 |
| [ANGGOTA](#anggota) | Data anggota (siswa, guru, tendik, lainnya) | 18 |
| [PEMINJAMAN](#peminjaman) | Header transaksi peminjaman | 20 |
| [DETAIL_PINJAM](#detail_pinjam) | Eksemplar per transaksi peminjaman | 19 |
| [PENGEMBALIAN](#pengembalian) | Data pengembalian | 12 |
| [KUNJUNGAN](#kunjungan) | Kunjungan perpustakaan | 14 |
| [PENGADAAN](#pengadaan) | Header pengadaan/perolehan | 15 |
| [DETAIL_PENGADAAN](#detail_pengadaan) | Daftar buku dalam pengadaan | 12 |
| [PENERIMAAN](#penerimaan) | Penerimaan buku | 17 |
| [STOCK_OPNAME](#stock_opname) | Sesi pemeriksaan fisik | 14 |
| [DETAIL_STOCK_OPNAME](#detail_stock_opname) | Hasil pemeriksaan per eksemplar | 17 |
| [KONDISI_BUKU](#kondisi_buku) | Riwayat perubahan kondisi/status eksemplar | 13 |
| [KEHILANGAN](#kehilangan) |  | 20 |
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
| [HARI_LIBUR](#hari_libur) | Kalender hari libur (1.1) | 8 |
| [DISTRIBUSI_PAKET](#distribusi_paket) | Distribusi buku paket per kelas (1.1) | 18 |
| [PINJAM_KELAS](#pinjam_kelas) | Peminjaman ke kelas / pojok baca (1.1) | 15 |
| [DETAIL_PINJAM_KELAS](#detail_pinjam_kelas) | Eksemplar per peminjaman kelas (1.1) | 12 |
| [PERPANJANGAN](#perpanjangan) | Riwayat perpanjangan pinjaman (1.1) | 8 |
| [BEBAS_PUSTAKA](#bebas_pustaka) | Surat keterangan bebas pustaka (1.1) | 14 |
| [BUKU_TAMU](#buku_tamu) | Pengunjung bukan anggota (1.1) | 11 |
| [BACA_DI_TEMPAT](#baca_di_tempat) | Buku yang dibaca di tempat (1.1) | 9 |
| [JENIS_KOLEKSI](#jenis_koleksi) | Jenis koleksi (1.1) | 10 |
| [BERSERI](#berseri) | Judul terbitan berseri (1.1) | 15 |
| [EDISI_BERSERI](#edisi_berseri) | Kedatangan edisi terbitan berseri (1.1) | 13 |
| [PERAWATAN](#perawatan) | Perawatan & pelestarian koleksi (1.1) | 16 |
| [USULAN_BUKU](#usulan_buku) | Usulan judul buku (1.1) | 17 |
| [DOKUMEN_LEMBAGA](#dokumen_lembaga) | Dokumen kelembagaan (1.1) | 13 |
| [INDIKATOR_AKREDITASI](#indikator_akreditasi) | Komponen/indikator akreditasi (1.1) | 12 |
| [BUKTI_AKREDITASI](#bukti_akreditasi) | Bukti per indikator akreditasi (1.1) | 11 |
| [STANDAR](#standar) | Indikator cek pemenuhan standar (1.1) | 13 |
| [JURNAL_HARIAN](#jurnal_harian) | Jurnal harian petugas (1.1) | 13 |
| [TUTUP_BUKU](#tutup_buku) |  | 10 |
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
| `jenisKoleksiId` | string |
| `nomorPanggil` | string |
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
| `nisn` | string |
| `sumberData` | string |
| `tanggalKeluar` | date |
| `alasanKeluar` | string |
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
| `jenisPinjam` | string |
| `distribusiId` | string |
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
| `jatuhTempo` | date |
| `jumlahPerpanjangan` | number |
| `dendaStatus` | string |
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

## KEHILANGAN



| Kolom | Tipe |
|---|---|
| `kehilanganId` | string |
| `tanggal` | date |
| `jenis` | string |
| `eksemplarId` | string |
| `nomorIndukSnapshot` | string |
| `judulSnapshot` | string |
| `anggotaId` | string |
| `namaSnapshot` | string |
| `pinjamId` | string |
| `detailPinjamId` | string |
| `penyelesaian` | string |
| `nominal` | number |
| `status` | string |
| `tanggalSelesai` | date |
| `eksemplarPenggantiId` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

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

## HARI_LIBUR

Kalender hari libur (1.1)

| Kolom | Tipe |
|---|---|
| `liburId` | string |
| `tanggal` | date |
| `keterangan` | string |
| `jenis` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## DISTRIBUSI_PAKET

Distribusi buku paket per kelas (1.1)

| Kolom | Tipe |
|---|---|
| `distribusiId` | string |
| `nomor` | string |
| `tahunId` | string |
| `semester` | string |
| `kelasId` | string |
| `kelasSnapshot` | string |
| `tanggalDistribusi` | date |
| `jatuhTempo` | date |
| `judulBuku` | json |
| `jumlahSiswa` | number |
| `jumlahEksemplar` | number |
| `penanggungJawab` | string |
| `status` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## PINJAM_KELAS

Peminjaman ke kelas / pojok baca (1.1)

| Kolom | Tipe |
|---|---|
| `pinjamKelasId` | string |
| `nomor` | string |
| `kelasId` | string |
| `kelasSnapshot` | string |
| `penanggungJawab` | string |
| `tujuan` | string |
| `tanggalPinjam` | date |
| `jatuhTempo` | date |
| `jumlahEksemplar` | number |
| `status` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## DETAIL_PINJAM_KELAS

Eksemplar per peminjaman kelas (1.1)

| Kolom | Tipe |
|---|---|
| `detailId` | string |
| `pinjamKelasId` | string |
| `eksemplarId` | string |
| `judulSnapshot` | string |
| `nomorIndukSnapshot` | string |
| `status` | string |
| `tanggalKembali` | date |
| `kondisiKembali` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## PERPANJANGAN

Riwayat perpanjangan pinjaman (1.1)

| Kolom | Tipe |
|---|---|
| `perpanjanganId` | string |
| `detailId` | string |
| `pinjamId` | string |
| `jatuhTempoLama` | date |
| `jatuhTempoBaru` | date |
| `alasan` | string |
| `createdAt` | datetime |
| `createdBy` | string |

## BEBAS_PUSTAKA

Surat keterangan bebas pustaka (1.1)

| Kolom | Tipe |
|---|---|
| `bebasPustakaId` | string |
| `nomorSurat` | string |
| `anggotaId` | string |
| `namaSnapshot` | string |
| `kelasSnapshot` | string |
| `keperluan` | string |
| `tanggal` | date |
| `hasilPemeriksaan` | json |
| `status` | string |
| `arsipFileId` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## BUKU_TAMU

Pengunjung bukan anggota (1.1)

| Kolom | Tipe |
|---|---|
| `tamuId` | string |
| `tanggal` | date |
| `waktu` | datetime |
| `nama` | string |
| `instansi` | string |
| `keperluan` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## BACA_DI_TEMPAT

Buku yang dibaca di tempat (1.1)

| Kolom | Tipe |
|---|---|
| `bacaId` | string |
| `tanggal` | date |
| `waktu` | datetime |
| `eksemplarId` | string |
| `bukuId` | string |
| `judulSnapshot` | string |
| `anggotaId` | string |
| `createdAt` | datetime |
| `createdBy` | string |

## JENIS_KOLEKSI

Jenis koleksi (1.1)

| Kolom | Tipe |
|---|---|
| `jenisKoleksiId` | string |
| `kode` | string |
| `nama` | string |
| `kelompok` | string |
| `urutan` | number |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## BERSERI

Judul terbitan berseri (1.1)

| Kolom | Tipe |
|---|---|
| `berseriId` | string |
| `judul` | string |
| `penerbit` | string |
| `issn` | string |
| `frekuensi` | string |
| `sumber` | string |
| `bolehDipinjam` | bool |
| `status` | string |
| `kategoriId` | string |
| `bukuId` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## EDISI_BERSERI

Kedatangan edisi terbitan berseri (1.1)

| Kolom | Tipe |
|---|---|
| `edisiId` | string |
| `berseriId` | string |
| `volume` | string |
| `nomor` | string |
| `tanggalTerbit` | date |
| `tanggalTerima` | date |
| `eksemplarId` | string |
| `status` | string |
| `catatan` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## PERAWATAN

Perawatan & pelestarian koleksi (1.1)

| Kolom | Tipe |
|---|---|
| `perawatanId` | string |
| `tanggal` | date |
| `jenisTindakan` | string |
| `sasaran` | string |
| `eksemplarId` | string |
| `lokasi` | string |
| `uraian` | string |
| `biaya` | number |
| `fotoSebelumId` | string |
| `fotoSesudahId` | string |
| `jadwalBerikut` | date |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## USULAN_BUKU

Usulan judul buku (1.1)

| Kolom | Tipe |
|---|---|
| `usulanId` | string |
| `tanggal` | date |
| `judul` | string |
| `pengarang` | string |
| `isbn` | string |
| `pengusul` | string |
| `jenisPengusul` | string |
| `mataPelajaran` | string |
| `alasan` | string |
| `prioritas` | string |
| `status` | string |
| `alasanTolak` | string |
| `pengadaanId` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## DOKUMEN_LEMBAGA

Dokumen kelembagaan (1.1)

| Kolom | Tipe |
|---|---|
| `dokumenId` | string |
| `jenis` | string |
| `judul` | string |
| `nomor` | string |
| `tanggal` | date |
| `berlakuSampai` | date |
| `fileId` | string |
| `keterangan` | string |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## INDIKATOR_AKREDITASI

Komponen/indikator akreditasi (1.1)

| Kolom | Tipe |
|---|---|
| `indikatorId` | string |
| `instrumen` | string |
| `komponen` | string |
| `kode` | string |
| `uraian` | string |
| `buktiDisarankan` | string |
| `urutan` | number |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## BUKTI_AKREDITASI

Bukti per indikator akreditasi (1.1)

| Kolom | Tipe |
|---|---|
| `buktiId` | string |
| `indikatorId` | string |
| `jenisBukti` | string |
| `referensi` | string |
| `fileId` | string |
| `keterangan` | string |
| `status` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## STANDAR

Indikator cek pemenuhan standar (1.1)

| Kolom | Tipe |
|---|---|
| `standarId` | string |
| `kode` | string |
| `uraian` | string |
| `rumus` | string |
| `ambang` | number |
| `satuan` | string |
| `sumberAturan` | string |
| `nilaiManual` | string |
| `aktif` | bool |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## JURNAL_HARIAN

Jurnal harian petugas (1.1)

| Kolom | Tipe |
|---|---|
| `jurnalId` | string |
| `tanggal` | date |
| `userId` | string |
| `namaSnapshot` | string |
| `kategori` | string |
| `uraian` | string |
| `volume` | number |
| `satuan` | string |
| `otomatis` | bool |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |

## TUTUP_BUKU



| Kolom | Tipe |
|---|---|
| `tutupId` | string |
| `tahunId` | string |
| `namaTahun` | string |
| `sampaiTanggal` | date |
| `fileId` | string |
| `backupId` | string |
| `ringkasan` | json |
| `totalBaris` | number |
| `createdAt` | datetime |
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
| `maksPinjamGuru` | `5` |
| `batasDendaPerBuku` | `0` |
| `maksPerpanjangan` | `1` |
| `lamaPerpanjanganHari` | `7` |
| `perpanjangSaatTerlambat` | `false` |
| `hariTutup` | `0` |
| `jenisKegiatan` | `Membaca bersama,Kunjungan kelas,Pojok baca kelas,Lomba literasi,Bedah buku,Pameran buku,Mendongeng,Lainnya` |
| `cetakKertas` | `A4` |
| `cetakBarisKop` | _(kosong)_ |
| `cetakKotaTtd` | _(kosong)_ |
| `cetakTtdKiri` | `kepala_sekolah` |
| `cetakTtdKanan` | `kepala_perpustakaan` |
| `cetakNomorDokumen` | `false` |
| `cetakFormatNomor` | `{no}/PERPUS/{romawi}/{tahun}` |
| `cetakCatatanKaki` | `Dokumen ini merupakan rekap dari aplikasi Pustaka Sekolah dan bukan pengganti dokumen sumber resmi (faktur, kuitansi, berita acara, atau dokumen pengadaan).` |
| `peringkatTampil` | `penuh` |
| `backupTerakhir` | _(kosong)_ |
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

## PENJUALAN

Data pembelian, satu baris per lisensi. Dibuat otomatis saat pembelian pertama dicatat.

| Kolom | Tipe |
|---|---|
| `lisensiId` | string |
| `harga` | number |
| `tanggalBayar` | date |
| `nomorPesanan` | string |
| `statusBayar` | string |
| `createdAt` | datetime |
| `createdBy` | string |
| `updatedAt` | datetime |
| `updatedBy` | string |
