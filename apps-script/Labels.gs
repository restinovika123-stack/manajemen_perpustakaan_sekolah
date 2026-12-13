/** Data cetak label buku (punggung & barcode) dan kartu anggota (PRD 5.25). */

function labelsData_(payload) {
  var p = payload || {};
  var s = readSettings_();
  var kop = { namaSekolah: s.namaSekolah, namaPerpustakaan: s.namaPerpustakaan };
  if (p.jenis === 'kartu') {
    var members = Table_('ANGGOTA').all().filter(function (a) {
      if (a.status !== 'aktif') return false;
      if (Array.isArray(p.anggotaIds) && p.anggotaIds.length) return p.anggotaIds.indexOf(a.anggotaId) >= 0;
      if (p.kelasId) return a.kelasId === p.kelasId;
      if (p.jenisAnggota) return a.jenisAnggota === p.jenisAnggota;
      return false;
    }).sort(function (x, y) { return String(x.nama).localeCompare(String(y.nama), 'id'); });
    if (members.length > 400) throw AppError_(ERR.VALIDATION, 'Maksimal 400 kartu sekali cetak.');
    return { kop: kop, items: members.map(function (a) {
      return { anggotaId: a.anggotaId, nama: a.nama, nomorInduk: a.nomorInduk, nisn: a.nisn, kelas: a.kelasSnapshot, jenis: a.jenisAnggota };
    }) };
  }
  var books = indexBy_(Table_('BUKU').all(), 'bukuId');
  var copies = Table_('EKSEMPLAR').all().filter(function (e) {
    if (e.status === 'dihapus') return false;
    if (p.bukuId) return e.bukuId === p.bukuId;
    if (p.dari || p.sampai) {
      var n = String(e.nomorInduk);
      return (!p.dari || n.localeCompare(String(p.dari), 'id', { numeric: true }) >= 0) &&
        (!p.sampai || n.localeCompare(String(p.sampai), 'id', { numeric: true }) <= 0);
    }
    if (p.tanggal) return String(e.createdAt).slice(0, 10) >= p.tanggal;
    return false;
  }).sort(byText_('nomorInduk'));
  if (copies.length > 600) throw AppError_(ERR.VALIDATION, 'Maksimal 600 label sekali cetak. Persempit rentang nomor induk.');
  return { kop: kop, items: copies.map(function (e) {
    var b = books[e.bukuId] || {};
    var np = String(b.nomorPanggil || '').split(' ');
    return { nomorInduk: e.nomorInduk, kodeBarcode: e.kodeBarcode || e.nomorInduk, judul: b.judul || '',
      klasifikasi: np[0] || b.nomorKlasifikasi || '', pengarang3: np[1] || '', judul1: np[2] || '', lokasiRak: e.lokasiRak };
  }) };
}
