/**
 * Skema database SEKOLAH (Google Sheets). Lihat SchemaCommon.gs untuk aturan format kolom.
 */
var SCHOOL_SCHEMA_CACHE_ = null;

function getSchema_() {
  if (SCHOOL_SCHEMA_CACHE_) return SCHOOL_SCHEMA_CACHE_;
  var c = commonSchema_();
  SCHOOL_SCHEMA_CACHE_ = {
    SETTINGS: ['key', 'value', 'updatedAt:datetime', 'updatedBy'],

    USERS: c.USERS,
    SESSIONS: c.SESSIONS,

    TAHUN_PELAJARAN: withAudit_([
      'tahunId', 'nama', 'tanggalMulai:date', 'tanggalSelesai:date', 'semesterAktif', 'isAktif:bool'
    ]),

    KELAS: withAudit_([
      'kelasId', 'tahunId', 'tingkat', 'namaRombel', 'waliKelas', 'status'
    ]),

    KATEGORI: withAudit_([
      'kategoriId', 'kode', 'nama', 'nomorKlasifikasi', 'deskripsi', 'status'
    ]),

    BUKU: withAudit_([
      'bukuId', 'nomorKlasifikasi', 'isbn', 'judul', 'pengarang', 'editorPenerjemah',
      'penerbit', 'kotaTerbit', 'tahunTerbit:number', 'edisi', 'bahasa', 'kategoriId',
      'jenjangPembaca', 'deskripsi', 'sampulFileId', 'status',
      'jenisKoleksiId', 'nomorPanggil'                       // 1.1
    ]),

    EKSEMPLAR: withAudit_([
      'eksemplarId', 'bukuId', 'nomorInduk', 'kodeBarcode', 'tanggalPerolehan:date',
      'sumberPerolehan', 'hargaPerolehan:number', 'pengadaanId', 'lokasiRak', 'kondisi',
      'status', 'catatan'
    ]),

    ANGGOTA: withAudit_([
      'anggotaId', 'nomorInduk', 'nama', 'jenisAnggota', 'kelasId', 'kelasSnapshot',
      'angkatan', 'kontak', 'tanggalBergabung:date', 'status',
      'nisn', 'sumberData', 'tanggalKeluar:date', 'alasanKeluar'  // 1.1 (Dapodik, bebas pustaka)
    ]),

    PEMINJAMAN: withAudit_([
      'pinjamId', 'nomorTransaksi', 'anggotaId', 'anggotaNamaSnapshot', 'kelasSnapshot',
      'jenisAnggotaSnapshot', 'tahunId', 'tanggalPinjam:date', 'jatuhTempo:date',
      'jumlahBuku:number', 'status', 'catatan', 'alasanBatal', 'requestId',
      'jenisPinjam', 'distribusiId'                          // 1.1: reguler | paket
    ]),

    DETAIL_PINJAM: withAudit_([
      'detailId', 'pinjamId', 'eksemplarId', 'bukuId', 'judulSnapshot', 'nomorIndukSnapshot',
      'status', 'tanggalKembali:date', 'kondisiKembali', 'hariTerlambat:number',
      'denda:number', 'pengembalianId',
      'jatuhTempo:date', 'jumlahPerpanjangan:number', 'dendaStatus'  // 1.1
    ]),

    PENGEMBALIAN: withAudit_([
      'pengembalianId', 'pinjamId', 'tanggalKembali:date', 'jumlahBuku:number',
      'totalHariTerlambat:number', 'totalDenda:number', 'catatan', 'requestId'
    ]),

    KUNJUNGAN: withAudit_([
      'kunjunganId', 'anggotaId', 'namaSnapshot', 'kelasSnapshot', 'jenisAnggotaSnapshot',
      'tahunId', 'tanggal:date', 'waktuKunjungan:datetime', 'tujuan', 'catatan'
    ]),

    PENGADAAN: withAudit_([
      'pengadaanId', 'nomorPengadaan', 'tanggal:date', 'sumberDana', 'penyedia',
      'referensiDokumen', 'totalJudul:number', 'totalEksemplar:number', 'totalHarga:number',
      'status', 'catatan'
    ]),

    DETAIL_PENGADAAN: withAudit_([
      'detailId', 'pengadaanId', 'bukuId', 'judulSnapshot', 'jumlahDipesan:number',
      'hargaSatuan:number', 'subtotal:number', 'catatan'
    ]),

    PENERIMAAN: withAudit_([
      'penerimaanId', 'pengadaanId', 'detailPengadaanId', 'bukuId', 'nomorReferensi',
      'tanggalTerima:date', 'pihakPenyerah', 'pihakPenerima', 'jumlahDipesan:number',
      'jumlahDiterima:number', 'kondisi', 'lampiranFileId', 'catatan'
    ]),

    STOCK_OPNAME: withAudit_([
      'opnameId', 'nama', 'tanggalMulai:date', 'tanggalSelesai:date', 'status', 'pemeriksa',
      'totalEksemplar:number', 'totalSesuai:number', 'totalSelisih:number', 'catatan'
    ]),

    DETAIL_STOCK_OPNAME: withAudit_([
      'detailId', 'opnameId', 'eksemplarId', 'nomorIndukSnapshot', 'judulSnapshot',
      'statusSistem', 'hasil', 'kondisiFisik', 'diperiksaOleh', 'diperiksaAt:datetime',
      'catatan', 'penyesuaianDilakukan:bool', 'alasanPenyesuaian'
    ]),

    KONDISI_BUKU: [
      'riwayatId', 'eksemplarId', 'kondisiLama', 'kondisiBaru', 'statusLama', 'statusBaru',
      'tanggal:date', 'alasan', 'sumber', 'referensiId', 'lampiranFileId',
      'createdAt:datetime', 'createdBy'
    ],

    KEHILANGAN: withAudit_([                                 // 3: buku hilang/rusak oleh peminjam
      'kehilanganId', 'tanggal:date', 'jenis', 'eksemplarId', 'nomorIndukSnapshot', 'judulSnapshot',
      'anggotaId', 'namaSnapshot', 'pinjamId', 'detailPinjamId', 'penyelesaian', 'nominal:number',
      'status', 'tanggalSelesai:date', 'eksemplarPenggantiId', 'catatan'
    ]),

    PENGHAPUSAN: withAudit_([
      'penghapusanId', 'eksemplarId', 'tanggalUsulan:date', 'alasan', 'status',
      'nomorDokumenPersetujuan', 'tanggalKeputusan:date', 'catatan'
    ]),

    PROGRAM_KERJA: withAudit_([
      'programId', 'nama', 'tujuan', 'sasaran', 'jenisPeriode', 'periodeMulai:date',
      'periodeSelesai:date', 'penanggungJawab', 'indikator', 'target', 'rencanaWaktu',
      'anggaran:number', 'status'
    ]),

    KEGIATAN: withAudit_([
      'kegiatanId', 'programId', 'nama', 'jenis', 'tanggal:date', 'lokasi', 'sasaran',
      'jumlahPeserta:number', 'deskripsi', 'hasil', 'kendala', 'tindakLanjut', 'status'
    ]),

    DOKUMENTASI: [
      'dokumentasiId', 'refTipe', 'refId', 'namaFile', 'driveFileId', 'mimeType',
      'ukuran:number', 'keterangan', 'createdAt:datetime', 'createdBy'
    ],

    EVALUASI: withAudit_([
      'evaluasiId', 'periode', 'programId', 'indikator', 'target', 'realisasi', 'capaian',
      'kendala', 'rekomendasi', 'tindakLanjut', 'penanggungJawab', 'tenggat:date', 'status'
    ]),

    SARPRAS: withAudit_([
      'sarprasId', 'nama', 'kategori', 'jumlah:number', 'kondisi', 'lokasi',
      'tahunPerolehan:number', 'catatan', 'fotoFileId', 'status'
    ]),

    // Data tenaga perpustakaan (bisa berbeda dari akun login di USERS).
    TENAGA: withAudit_([
      'tenagaId', 'nama', 'jabatan', 'statusPenugasan', 'kualifikasi', 'userId', 'status'
    ]),

    PELATIHAN: withAudit_([
      'pelatihanId', 'tenagaId', 'namaPelatihan', 'tanggal:date', 'penyelenggara',
      'sertifikatFileId', 'catatan'
    ]),

    KERJA_SAMA: withAudit_([
      'kerjaSamaId', 'mitra', 'bentuk', 'tujuan', 'periodeMulai:date', 'periodeSelesai:date',
      'dokumenFileId', 'hasil', 'status'
    ]),

    ARSIP_LAPORAN: [
      'arsipId', 'jenisLaporan', 'judul', 'periodeMulai:date', 'periodeSelesai:date',
      'parameter:json', 'snapshotFileId', 'createdAt:datetime', 'createdBy'
    ],

    BACKUP_LOG: [
      'backupId', 'waktu:datetime', 'fileId', 'status', 'keterangan', 'createdBy'
    ],

    // ---------- Revisi 1.1: fitur pelengkap (PRD 5.21–5.39) ----------

    HARI_LIBUR: withAudit_([
      'liburId', 'tanggal:date', 'keterangan', 'jenis'              // nasional | sekolah | semester
    ]),

    DISTRIBUSI_PAKET: withAudit_([
      'distribusiId', 'nomor', 'tahunId', 'semester', 'kelasId', 'kelasSnapshot',
      'tanggalDistribusi:date', 'jatuhTempo:date', 'judulBuku:json', 'jumlahSiswa:number',
      'jumlahEksemplar:number', 'penanggungJawab', 'status', 'catatan'
    ]),

    PINJAM_KELAS: withAudit_([
      'pinjamKelasId', 'nomor', 'kelasId', 'kelasSnapshot', 'penanggungJawab', 'tujuan',
      'tanggalPinjam:date', 'jatuhTempo:date', 'jumlahEksemplar:number', 'status', 'catatan'
    ]),

    DETAIL_PINJAM_KELAS: withAudit_([
      'detailId', 'pinjamKelasId', 'eksemplarId', 'judulSnapshot', 'nomorIndukSnapshot',
      'status', 'tanggalKembali:date', 'kondisiKembali'
    ]),

    PERPANJANGAN: [
      'perpanjanganId', 'detailId', 'pinjamId', 'jatuhTempoLama:date', 'jatuhTempoBaru:date',
      'alasan', 'createdAt:datetime', 'createdBy'
    ],

    BEBAS_PUSTAKA: withAudit_([
      'bebasPustakaId', 'nomorSurat', 'anggotaId', 'namaSnapshot', 'kelasSnapshot',
      'keperluan', 'tanggal:date', 'hasilPemeriksaan:json', 'status', 'arsipFileId'
    ]),

    BUKU_TAMU: withAudit_([
      'tamuId', 'tanggal:date', 'waktu:datetime', 'nama', 'instansi', 'keperluan', 'catatan'
    ]),

    BACA_DI_TEMPAT: [
      'bacaId', 'tanggal:date', 'waktu:datetime', 'eksemplarId', 'bukuId', 'judulSnapshot',
      'anggotaId', 'createdAt:datetime', 'createdBy'
    ],

    JENIS_KOLEKSI: withAudit_([
      'jenisKoleksiId', 'kode', 'nama', 'kelompok', 'urutan:number', 'status'
    ]),

    BERSERI: withAudit_([
      'berseriId', 'judul', 'penerbit', 'issn', 'frekuensi', 'sumber', 'bolehDipinjam:bool', 'status',
      'kategoriId', 'bukuId', 'catatan'                     // 3: eksemplar edisi
    ]),

    EDISI_BERSERI: withAudit_([
      'edisiId', 'berseriId', 'volume', 'nomor', 'tanggalTerbit:date', 'tanggalTerima:date',
      'eksemplarId', 'status', 'catatan'
    ]),

    PERAWATAN: withAudit_([
      'perawatanId', 'tanggal:date', 'jenisTindakan', 'sasaran', 'eksemplarId', 'lokasi',
      'uraian', 'biaya:number', 'fotoSebelumId', 'fotoSesudahId', 'jadwalBerikut:date', 'status'
    ]),

    USULAN_BUKU: withAudit_([
      'usulanId', 'tanggal:date', 'judul', 'pengarang', 'isbn', 'pengusul', 'jenisPengusul',
      'mataPelajaran', 'alasan', 'prioritas', 'status', 'alasanTolak', 'pengadaanId'
    ]),

    DOKUMEN_LEMBAGA: withAudit_([
      'dokumenId', 'jenis', 'judul', 'nomor', 'tanggal:date', 'berlakuSampai:date',
      'fileId', 'keterangan', 'status'
    ]),

    INDIKATOR_AKREDITASI: withAudit_([
      'indikatorId', 'instrumen', 'komponen', 'kode', 'uraian', 'buktiDisarankan', 'urutan:number', 'status'
    ]),

    BUKTI_AKREDITASI: withAudit_([
      'buktiId', 'indikatorId', 'jenisBukti', 'referensi', 'fileId', 'keterangan', 'status'
    ]),

    STANDAR: withAudit_([
      'standarId', 'kode', 'uraian', 'rumus', 'ambang:number', 'satuan', 'sumberAturan', 'nilaiManual', 'aktif:bool'
    ]),

    JURNAL_HARIAN: withAudit_([
      'jurnalId', 'tanggal:date', 'userId', 'namaSnapshot', 'kategori', 'uraian',
      'volume:number', 'satuan', 'otomatis:bool'
    ]),

    TUTUP_BUKU: [                                            // 6: tutup buku tahunan
      'tutupId', 'tahunId', 'namaTahun', 'sampaiTanggal:date', 'fileId', 'backupId',
      'ringkasan:json', 'totalBaris:number', 'createdAt:datetime', 'createdBy'
    ],

    LOG_AKTIVITAS: c.LOG_AKTIVITAS
  };
  return SCHOOL_SCHEMA_CACHE_;
}

/** Jenis koleksi bawaan (PRD 5.29). Dibuat saat setup bila sheet masih kosong; dapat diubah sekolah. */
var DEFAULT_JENIS_KOLEKSI = [
  ['TEKS', 'Buku teks pelajaran', 'Buku teks'],
  ['NONTEKS', 'Buku pengayaan / nonteks', 'Buku nonteks'],
  ['REF', 'Referensi', 'Buku nonteks'],
  ['FIKSI', 'Fiksi', 'Buku nonteks'],
  ['BERSERI', 'Terbitan berseri', 'Nonbuku'],
  ['AV', 'Audio-visual', 'Nonbuku'],
  ['DIGITAL', 'Koleksi digital', 'Nonbuku'],
  ['MULOK', 'Muatan lokal', 'Buku nonteks']
];

/** Nilai awal SETTINGS. Kunci di luar SETTING_RULES ditolak oleh settings.update. */
var DEFAULT_SETTINGS = {
  // Profil sekolah
  namaSekolah: '',
  npsn: '',
  jenjang: '',            // SD | SMP | SMA | SMK (dan sederajat)
  alamat: '',
  kabupatenKota: '',
  provinsi: '',
  kepalaSekolah: '',
  nipKepalaSekolah: '',
  // Profil perpustakaan
  namaPerpustakaan: '',
  kepalaPerpustakaan: '',
  nipKepalaPerpustakaan: '',
  // Aturan peminjaman
  lamaPinjamHari: '7',
  maksPinjamPerAnggota: '3',
  dendaAktif: 'false',
  dendaPerHari: '0',
  jedaKunjunganMenit: '30',
  maksPinjamGuru: '5',
  batasDendaPerBuku: '0',        // 0 = tanpa batas
  maksPerpanjangan: '1',
  lamaPerpanjanganHari: '7',
  perpanjangSaatTerlambat: 'false',
  hariTutup: '0',                // 0 = Minggu; mis. "0,6" untuk Sabtu–Minggu
  // Tahap 3: administrasi
  jenisKegiatan: 'Membaca bersama,Kunjungan kelas,Pojok baca kelas,Lomba literasi,Bedah buku,Pameran buku,Mendongeng,Lainnya',
  // Tahap 4: pengaturan cetak (PRD 6.6)
  cetakKertas: 'A4',
  cetakBarisKop: '',
  cetakKotaTtd: '',
  cetakTtdKiri: 'kepala_sekolah',
  cetakTtdKanan: 'kepala_perpustakaan',
  cetakNomorDokumen: 'false',
  cetakFormatNomor: '{no}/PERPUS/{romawi}/{tahun}',
  cetakCatatanKaki: 'Dokumen ini merupakan rekap dari aplikasi Pustaka Sekolah dan bukan pengganti dokumen sumber resmi (faktur, kuitansi, berita acara, atau dokumen pengadaan).',
  peringkatTampil: 'penuh',      // penuh | inisial | sembunyi (PRD 5.39)
  backupTerakhir: '',
  // Lain-lain
  tahunPelajaranAktif: '',
  schemaVersion: '',      // diisi saat setup
  setupAt: ''
};
