#!/bin/bash
# Rekam semua video berurutan. Pakai: bash semua.sh [nama ...]
cd "$(dirname "$0")"; unset CEPAT
mkdir ../kerja/kunci 2>/dev/null || { echo "Antrean lain masih berjalan (hapus video/kerja/kunci bila tidak)"; exit 1; }
trap "rmdir ../kerja/kunci" EXIT
daftar="$@"; [ -z "$daftar" ] && daftar="01-mengenal-aplikasi 02-data-master 03-transaksi 04-kunjungan-layanan 05-inventaris-pengadaan 06-program-kegiatan 07-sarana-tenaga 08-akreditasi 09-pusat-laporan 10-pengaturan iklan-youtube iklan-hp"
for n in $daftar; do node rekam.mjs $n || node rekam.mjs $n; done
