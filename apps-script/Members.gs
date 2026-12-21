/** Data anggota (PRD 5.6) dan ringkasan dashboard (PRD 5.2). */

var JENIS_ANGGOTA = ['siswa', 'guru', 'tendik', 'lainnya'];
var STATUS_ANGGOTA = ['aktif', 'nonaktif', 'lulus', 'pindah'];

var ANGGOTA_SPEC = {
  nomorInduk: { label: 'Nomor induk (NIS/NIP)', req: true, max: 30 },
  nama: { label: 'Nama lengkap', req: true, max: 120 },
  jenisAnggota: { label: 'Jenis anggota', req: true, oneOf: JENIS_ANGGOTA },
  kelasId: { label: 'Kelas', max: 40 },
  nisn: { label: 'NISN', max: 10, pattern: /^\d{10}$/, patternMessage: 'NISN harus 10 digit angka.' },
  angkatan: { label: 'Angkatan', max: 9 },
  kontak: { label: 'Kontak', max: 60 },
  tanggalBergabung: { label: 'Tanggal bergabung', type: 'date' },
  status: { label: 'Status', oneOf: STATUS_ANGGOTA }
};

/** Jumlah pinjaman aktif per anggota (dipakai daftar anggota & sirkulasi). */
function activeLoanCounts_() {
  var out = {};
  var pinjam = indexBy_(Table_('PEMINJAMAN').all(), 'pinjamId');
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    if (d.status !== 'dipinjam') return;
    var p = pinjam[d.pinjamId];
    if (!p || p.status === 'batal') return;
    out[p.anggotaId] = (out[p.anggotaId] || 0) + 1;
  });
  return out;
}

function resolveKelas_(data) {
  if (data.jenisAnggota === 'siswa' && !data.kelasId) {
    throw AppError_(ERR.VALIDATION, 'Kelas wajib dipilih untuk anggota siswa.', { field: 'kelasId' });
  }
  if (!data.kelasId) { data.kelasSnapshot = data.jenisAnggota === 'guru' ? 'Guru' : (data.jenisAnggota === 'tendik' ? 'Tendik' : ''); return; }
  var kelas = getById_(Table_('KELAS'), 'kelasId', data.kelasId, 'Kelas');
  data.kelasSnapshot = kelas.namaRombel;
}

function membersList_(payload) {
  var loans = activeLoanCounts_();
  var p = Object.assign({}, payload);
  p.filters = Object.assign({ status: 'aktif' }, payload && payload.filters);
  if (p.filters.status === 'semua') delete p.filters.status;
  return listQuery_(Table_('ANGGOTA').all(), p, {
    search: ['nama', 'nomorInduk', 'nisn', 'kelasSnapshot'],
    filters: ['jenisAnggota', 'kelasId', 'status'],
    sort: function (a, b) {
      return String(a.kelasSnapshot || '').localeCompare(String(b.kelasSnapshot || ''), 'id', { numeric: true }) ||
        String(a.nama).localeCompare(String(b.nama), 'id');
    },
    map: function (r) { var o = stripRow_(r); o.pinjamanAktif = loans[r.anggotaId] || 0; return o; }
  });
}

function membersCreate_(payload, ctx) {
  var data = cleanFields_(payload, ANGGOTA_SPEC);
  var t = Table_('ANGGOTA');
  var rows = t.all();
  assertUnique_(rows, 'nomorInduk', data.nomorInduk, 'anggotaId', null, 'Nomor induk');
  if (data.nisn) assertUnique_(rows, 'nisn', data.nisn, 'anggotaId', null, 'NISN');
  resolveKelas_(data);
  data.anggotaId = newId_('AGT');
  data.status = data.status || 'aktif';
  data.tanggalBergabung = data.tanggalBergabung || todayLocal_();
  data.sumberData = 'manual';
  var row = t.insert(Object.assign(data, auditNew_(ctx)));
  logActivity_(ctx, 'members.create', 'ANGGOTA', row.anggotaId, 'Anggota ' + data.nama + ' (' + (data.kelasSnapshot || data.jenisAnggota) + ')');
  return { item: stripRow_(row) };
}

function membersUpdate_(payload, ctx) {
  var t = Table_('ANGGOTA');
  var row = getById_(t, 'anggotaId', payload.anggotaId, 'Anggota');
  var patch = cleanFields_(payload, ANGGOTA_SPEC, true);
  var rows = null;
  if (patch.nomorInduk) { rows = t.all(); assertUnique_(rows, 'nomorInduk', patch.nomorInduk, 'anggotaId', row.anggotaId, 'Nomor induk'); }
  if (patch.nisn) { rows = rows || t.all(); assertUnique_(rows, 'nisn', patch.nisn, 'anggotaId', row.anggotaId, 'NISN'); }
  if (patch.kelasId !== undefined || patch.jenisAnggota !== undefined) {
    var merged = { jenisAnggota: patch.jenisAnggota || row.jenisAnggota, kelasId: patch.kelasId !== undefined ? patch.kelasId : row.kelasId };
    if (merged.jenisAnggota !== 'siswa' && patch.kelasId === undefined) merged.kelasId = '';
    resolveKelas_(merged);
    patch.kelasId = merged.kelasId;
    patch.kelasSnapshot = merged.kelasSnapshot;
  }
  if (patch.status && patch.status !== 'aktif' && row.status === 'aktif') patch.tanggalKeluar = todayLocal_();
  if (patch.status === 'aktif') patch.tanggalKeluar = '';
  var item = applyUpdate_(t, row, patch, ctx);
  logActivity_(ctx, 'members.update', 'ANGGOTA', row.anggotaId, 'Mengubah anggota ' + item.nama, patch);
  return { item: item };
}

/** Angka ringkasan dashboard. Statistik sirkulasi terisi setelah modul transaksi berjalan. */
var DASH_CACHE_KEY_ = 'dash:summary';

/** Ringkasan dashboard, disimpan di cache 2 menit; dikosongkan setiap ada penyimpanan data (handleRequest_). */
function dashboardSummary_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get(DASH_CACHE_KEY_);
  if (hit) {
    try { var cached = JSON.parse(hit); if (cached && cached._hari === todayLocal_()) return cached; } catch (e) { /* abaikan */ }
  }
  var res = dashboardCompute_();
  res._hari = todayLocal_();
  try { var str = JSON.stringify(res); if (str.length < 90000) cache.put(DASH_CACHE_KEY_, str, 120); } catch (e) { /* abaikan */ }
  return res;
}

function dashboardCompute_() {
  var eks = Table_('EKSEMPLAR').all().filter(function (e) { return e.status !== 'dihapus'; });
  var count = function (st) { return eks.filter(function (e) { return st.indexOf(e.status) >= 0; }).length; };
  var buku = Table_('BUKU').all().filter(function (b) { return b.status !== 'arsip'; });
  var anggota = Table_('ANGGOTA').all().filter(function (a) { return a.status === 'aktif'; });
  var today = todayLocal_();
  var month = today.slice(0, 7);
  var circ = circulationDashboard_();
  var pinjam = Table_('PEMINJAMAN').all().filter(function (p) { return p.status !== 'batal'; });
  var terlambat = 0;
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    if (d.status === 'dipinjam' && d.jatuhTempo && d.jatuhTempo < today) terlambat++;
  });
  var kunjungan = Table_('KUNJUNGAN').recent('tanggal', month + '-01').filter(function (k) { return String(k.tanggal).slice(0, 7) === month; }).length;
  var kondisi = { baik: 0, rusak_ringan: 0, rusak_berat: 0, hilang: 0 };
  eks.forEach(function (e) {
    if (e.status === 'hilang') kondisi.hilang++;
    else if (kondisi[e.kondisi] !== undefined) kondisi[e.kondisi]++;
  });
  return {
    judul: buku.length,
    eksemplar: eks.length,
    tersedia: count(['tersedia']),
    dipinjam: count(['dipinjam', 'di_kelas']),
    anggotaAktif: anggota.length,
    siswaAktif: anggota.filter(function (a) { return a.jenisAnggota === 'siswa'; }).length,
    transaksiHariIni: pinjam.filter(function (p) { return p.tanggalPinjam === today; }).length,
    terlambat: terlambat,
    kunjunganBulanIni: kunjungan,
    kondisi: kondisi,
    jatuhTempo: circ.jatuhTempo,
    transaksiTerbaru: circ.transaksiTerbaru,
    grafikPinjam: loanChart_(pinjam, today, 30),
    populer: popularBooks_(pinjam, 3),
    aktivitas: recentActivity_(6)
  };
}

/** Jumlah buku dipinjam per hari untuk n hari terakhir (termasuk hari ini). */
function loanChart_(pinjam, today, n) {
  var byDate = {};
  pinjam.forEach(function (p) { byDate[p.tanggalPinjam] = (byDate[p.tanggalPinjam] || 0) + (Number(p.jumlahBuku) || 0); });
  var out = [];
  for (var i = n - 1; i >= 0; i--) {
    var d = addDays_(today, -i);
    out.push({ tanggal: d, jumlah: byDate[d] || 0 });
  }
  return out;
}

/** Judul paling sering dipinjam (semua waktu, transaksi batal tidak dihitung). */
function popularBooks_(pinjam, n) {
  var valid = {};
  pinjam.forEach(function (p) { valid[p.pinjamId] = true; });
  var count = {};
  var judul = {};
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    if (!valid[d.pinjamId] || d.status === 'batal' || !d.bukuId) return;
    count[d.bukuId] = (count[d.bukuId] || 0) + 1;
    judul[d.bukuId] = d.judulSnapshot;
  });
  return Object.keys(count).sort(function (a, b) { return count[b] - count[a]; }).slice(0, n).map(function (id) {
    return { bukuId: id, judul: judul[id] || '', jumlah: count[id] };
  });
}

/** Baris terakhir LOG_AKTIVITAS tanpa membaca seluruh sheet. */
function recentActivity_(n) {
  var t = Table_('LOG_AKTIVITAS');
  var last = t.sheet.getLastRow();
  if (last < 2) return [];
  var start = Math.max(2, last - n * 3 + 1);
  var values = t.sheet.getRange(start, 1, last - start + 1, t.width).getValues();
  var out = [];
  for (var r = values.length - 1; r >= 0 && out.length < n; r--) {
    if (isEmptyRow_(values[r])) continue;
    var o = rowToObject_(t, values[r], start + r);
    if (/^auth\./.test(o.aksi)) continue; // login/logout tidak relevan untuk dashboard
    out.push({ waktu: o.waktu, aksi: o.aksi, ringkasan: o.ringkasan, username: o.username });
  }
  return out;
}
