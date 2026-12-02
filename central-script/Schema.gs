/** Skema spreadsheet Pusat Lisensi. Lihat SchemaCommon.gs untuk aturan format kolom. */
var CENTRAL_SCHEMA_CACHE_ = null;

function getSchema_() {
  if (CENTRAL_SCHEMA_CACHE_) return CENTRAL_SCHEMA_CACHE_;
  var c = commonSchema_();
  CENTRAL_SCHEMA_CACHE_ = {
    LISENSI: withAudit_([
      'lisensiId', 'kodeLisensi', 'namaPemegang', 'kontak', 'namaSekolah', 'status',
      'berlakuSampai:date', 'catatan',
      // Diisi otomatis saat sekolah melakukan aktivasi / pengecekan:
      'instanceId', 'terikatAt:datetime', 'lastCheckAt:datetime', 'lastVersion',
      'namaSekolahTerlapor', 'npsnTerlapor', 'jumlahAkun:number'
    ]),
    USERS: c.USERS,
    SESSIONS: c.SESSIONS,
    LOG_AKTIVITAS: c.LOG_AKTIVITAS
  };
  return CENTRAL_SCHEMA_CACHE_;
}
