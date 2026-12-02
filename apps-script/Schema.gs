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
      'jenjangPembaca', 'deskripsi', 'sampulFileId', 'status'
    ]),

    EKSEMPLAR: withAudit_([
      'eksemplarId', 'bukuId', 'nomorInduk', 'kodeBarcode', 'tanggalPerolehan:date',
      'sumberPerolehan', 'hargaPerolehan:number', 'pengadaanId', 'lokasiRak', 'kondisi',
      'status', 'catatan'
    ]),

    ANGGOTA: withAudit_([
      'anggotaId', 'nomorInduk', 'nama', 'jenisAnggota', 'kelasId', 'kelasSnapshot',
      'angkatan', 'kontak', 'tanggalBergabung:date', 'status'
    ]),

    PEMINJAMAN: withAudit_([
      'pinjamId', 'nomorTransaksi', 'anggotaId', 'anggotaNamaSnapshot', 'kelasSnapshot',
      'jenisAnggotaSnapshot', 'tahunId', 'tanggalPinjam:date', 'jatuhTempo:date',
      'jumlahBuku:number', 'status', 'catatan', 'alasanBatal', 'requestId'
    ]),

    DETAIL_PINJAM: withAudit_([
      'detailId', 'pinjamId', 'eksemplarId', 'bukuId', 'judulSnapshot', 'nomorIndukSnapshot',
      'status', 'tanggalKembali:date', 'kondisiKembali', 'hariTerlambat:number',
      'denda:number', 'pengembalianId'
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

    LOG_AKTIVITAS: c.LOG_AKTIVITAS
  };
  return SCHOOL_SCHEMA_CACHE_;
}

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
  // Lain-lain
  tahunPelajaranAktif: '',
  schemaVersion: '',      // diisi saat setup
  setupAt: ''
};
