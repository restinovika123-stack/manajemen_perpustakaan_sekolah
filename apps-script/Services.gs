/** Layanan: kunjungan, buku tamu, baca di tempat (PRD 5.11, 5.27). */

var TUJUAN_KUNJUNGAN = ['membaca', 'meminjam', 'belajar', 'kegiatan', 'lainnya'];

function nowLocalParts_() {
  var now = new Date();
  return { tanggal: todayLocal_(), iso: now.toISOString() };
}

/** Cari anggota dari kode kartu / nomor induk / NISN / id. */
function findMemberByCode_(code) {
  var c = String(code || '').trim();
  if (!c) return null;
  var t = Table_('ANGGOTA');
  return t.findOne('nomorInduk', c) || t.findOne('nisn', c) || t.findOne('anggotaId', c);
}

// ---------------------------------------------------------------- Kunjungan anggota

function visitsCreate_(payload, ctx) {
  var a = payload.anggotaId ? getById_(Table_('ANGGOTA'), 'anggotaId', payload.anggotaId, 'Anggota') : findMemberByCode_(payload.code);
  if (!a) throw AppError_(ERR.NOT_FOUND, 'Anggota "' + String(payload.code || '').slice(0, 40) + '" tidak ditemukan.');
  if (a.status !== 'aktif') throw AppError_(ERR.CONFLICT, a.nama + ' berstatus ' + a.status + '.');
  var tujuan = requireString_(payload, 'tujuan', { label: 'Tujuan', oneOf: TUJUAN_KUNJUNGAN });
  var t = Table_('KUNJUNGAN');
  var now = nowLocalParts_();
  var jeda = +readSettings_().jedaKunjunganMenit || 0;
  if (jeda > 0) {
    var batas = new Date(Date.now() - jeda * 60000).toISOString();
    var last = t.recent('waktuKunjungan', batas).filter(function (k) { return k.anggotaId === a.anggotaId; })[0];
    if (last && !payload.paksa) {
      var menit = Math.max(1, Math.round((Date.now() - new Date(last.waktuKunjungan).getTime()) / 60000));
      throw AppError_(ERR.CONFLICT, a.nama + (a.kelasSnapshot ? ' (' + a.kelasSnapshot + ')' : '') + ' sudah tercatat ' + menit +
        ' menit lalu. Kunjungan tidak dicatat dua kali.', { duplicate: true, nama: a.nama });
    }
  }
  var row = t.insert(Object.assign({
    kunjunganId: newId_('KJ'), anggotaId: a.anggotaId, namaSnapshot: a.nama, kelasSnapshot: a.kelasSnapshot || '',
    jenisAnggotaSnapshot: a.jenisAnggota, tahunId: activeTahunId_(), tanggal: now.tanggal, waktuKunjungan: now.iso,
    tujuan: tujuan, catatan: optionalString_(payload, 'catatan', { label: 'Catatan', max: 200 })
  }, auditNew_(ctx)));
  return { item: stripRow_(row) };
}

/** Kunjungan rombongan satu kelas (mis. jam literasi): satu catatan per siswa aktif. */
function visitsCreateClass_(payload, ctx) {
  var kelas = getById_(Table_('KELAS'), 'kelasId', payload.kelasId, 'Kelas');
  var tujuan = requireString_(payload, 'tujuan', { label: 'Tujuan', oneOf: TUJUAN_KUNJUNGAN });
  var siswa = Table_('ANGGOTA').all().filter(function (a) { return a.kelasId === kelas.kelasId && a.status === 'aktif'; });
  if (!siswa.length) throw AppError_(ERR.CONFLICT, 'Belum ada siswa aktif di kelas ' + kelas.namaRombel + '.');
  var now = nowLocalParts_();
  var audit = auditNew_(ctx);
  var catatan = optionalString_(payload, 'catatan', { label: 'Catatan', max: 200 }) || ('Kunjungan kelas ' + kelas.namaRombel);
  var rows = siswa.map(function (a) {
    return Object.assign({
      kunjunganId: newId_('KJ'), anggotaId: a.anggotaId, namaSnapshot: a.nama, kelasSnapshot: a.kelasSnapshot || kelas.namaRombel,
      jenisAnggotaSnapshot: a.jenisAnggota, tahunId: activeTahunId_(), tanggal: now.tanggal, waktuKunjungan: now.iso,
      tujuan: tujuan, catatan: catatan
    }, audit);
  });
  Table_('KUNJUNGAN').insertMany(rows);
  logActivity_(ctx, 'visits.createClass', 'KUNJUNGAN', kelas.kelasId, 'Kunjungan kelas ' + kelas.namaRombel + ' (' + rows.length + ' siswa)');
  return { jumlah: rows.length, kelas: kelas.namaRombel };
}

function visitsToday_(payload) {
  var tgl = (payload && payload.tanggal) || todayLocal_();
  var rows = Table_('KUNJUNGAN').recent('tanggal', tgl).filter(function (k) { return k.tanggal === tgl; })
    .sort(function (a, b) { return String(b.waktuKunjungan).localeCompare(String(a.waktuKunjungan)); });
  var perTujuan = {};
  TUJUAN_KUNJUNGAN.forEach(function (t) { perTujuan[t] = 0; });
  rows.forEach(function (k) { perTujuan[k.tujuan] = (perTujuan[k.tujuan] || 0) + 1; });
  var tamu = Table_('BUKU_TAMU').all().filter(function (g) { return g.tanggal === tgl; }).length;
  var baca = Table_('BACA_DI_TEMPAT').all().filter(function (b) { return b.tanggal === tgl; }).length;
  return { tanggal: tgl, total: rows.length, perTujuan: perTujuan, tamu: tamu, bacaDiTempat: baca, items: rows.slice(0, 100).map(stripRow_) };
}

function visitsDelete_(payload, ctx) {
  var t = Table_('KUNJUNGAN');
  var row = getById_(t, 'kunjunganId', payload.kunjunganId, 'Kunjungan');
  if (row.tanggal !== todayLocal_()) throw AppError_(ERR.CONFLICT, 'Hanya kunjungan hari ini yang dapat dihapus (salah catat).');
  t.deleteRow(row._row);
  logActivity_(ctx, 'visits.delete', 'KUNJUNGAN', row.kunjunganId, 'Menghapus kunjungan salah catat: ' + row.namaSnapshot);
  return { deleted: true };
}

/**
 * Rekap kunjungan.
 * periode: 'bulanan' (per hari dalam satu bulan), 'tahunan' (per bulan dalam satu tahun),
 *          'rentang' (dari–sampai, per hari).
 */
function visitsRecap_(payload) {
  var p = payload || {};
  var today = todayLocal_();
  var dari, sampai, unit;
  if (p.periode === 'tahunan') {
    var y = String(p.tahun || today.slice(0, 4));
    dari = y + '-01-01'; sampai = y + '-12-31'; unit = 'bulan';
  } else if (p.periode === 'rentang') {
    dari = p.dari || today; sampai = p.sampai || today; unit = 'hari';
    if (!DATE_RE.test(dari) || !DATE_RE.test(sampai) || sampai < dari) throw AppError_(ERR.VALIDATION, 'Rentang tanggal tidak valid.');
  } else {
    var ym = String(p.bulan || today.slice(0, 7));
    if (!/^\d{4}-\d{2}$/.test(ym)) throw AppError_(ERR.VALIDATION, 'Bulan tidak valid.');
    dari = ym + '-01'; sampai = fmtDate_(new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0))); unit = 'hari';
  }
  var inRange = function (d) { return d >= dari && d <= sampai; };
  var visits = Table_('KUNJUNGAN').all().filter(function (k) { return inRange(k.tanggal); });
  var guests = Table_('BUKU_TAMU').all().filter(function (g) { return inRange(g.tanggal); });
  var reads = Table_('BACA_DI_TEMPAT').all().filter(function (b) { return inRange(b.tanggal); });

  var keyOf = function (d) { return unit === 'bulan' ? d.slice(0, 7) : d; };
  var series = {};
  if (unit === 'bulan') { for (var m = 1; m <= 12; m++) series[dari.slice(0, 4) + '-' + (m < 10 ? '0' : '') + m] = 0; }
  else { for (var d = dari, i = 0; d <= sampai && i < 400; d = addDays_(d, 1), i++) series[d] = 0; }
  visits.forEach(function (k) { var key = keyOf(k.tanggal); if (series[key] !== undefined) series[key]++; });

  var group = function (rows, field, fallback) {
    var out = {};
    rows.forEach(function (r) { var k = r[field] || fallback; out[k] = (out[k] || 0) + 1; });
    return Object.keys(out).map(function (k) { return { label: k, jumlah: out[k] }; }).sort(function (a, b) { return b.jumlah - a.jumlah; });
  };
  var cal = serviceCalendar_();
  var hariLayanan = 0;
  for (var x = dari, j = 0; x <= sampai && x <= today && j < 400; x = addDays_(x, 1), j++) if (cal.isOpen(x)) hariLayanan++;
  return {
    dari: dari, sampai: sampai, unit: unit,
    total: visits.length, tamu: guests.length, bacaDiTempat: reads.length,
    pengunjungUnik: Object.keys(indexBy_(visits, 'anggotaId')).length,
    hariLayanan: hariLayanan,
    rataPerHari: hariLayanan ? Math.round((visits.length + guests.length) / hariLayanan * 10) / 10 : 0,
    series: Object.keys(series).map(function (k) { return { label: k, jumlah: series[k] }; }),
    perKelas: group(visits, 'kelasSnapshot', 'Lainnya'),
    perTujuan: group(visits, 'tujuan', 'lainnya'),
    perJenis: group(visits, 'jenisAnggotaSnapshot', 'lainnya')
  };
}

// ---------------------------------------------------------------- Buku tamu

var TAMU_SPEC = {
  nama: { label: 'Nama', req: true, max: 120 },
  instansi: { label: 'Instansi / hubungan', max: 120 },
  keperluan: { label: 'Keperluan', req: true, max: 200 },
  catatan: { label: 'Catatan', max: 200 }
};

function guestsCreate_(payload, ctx) {
  var data = cleanFields_(payload, TAMU_SPEC);
  var now = nowLocalParts_();
  data.tamuId = newId_('TM');
  data.tanggal = now.tanggal;
  data.waktu = now.iso;
  var row = Table_('BUKU_TAMU').insert(Object.assign(data, auditNew_(ctx)));
  return { item: stripRow_(row) };
}

function guestsList_(payload) {
  var p = Object.assign({}, payload);
  var f = p.filters || {};
  var rows = Table_('BUKU_TAMU').all().filter(function (g) {
    return (!f.dari || g.tanggal >= f.dari) && (!f.sampai || g.tanggal <= f.sampai);
  });
  return listQuery_(rows, { q: p.q, page: p.page, pageSize: p.pageSize }, {
    search: ['nama', 'instansi', 'keperluan'],
    sort: function (a, b) { return String(b.waktu).localeCompare(String(a.waktu)); }
  });
}

// ---------------------------------------------------------------- Baca di tempat

function inLibraryUseCreate_(payload, ctx) {
  var e = findCopyByCode_(payload.code);
  if (!e) throw AppError_(ERR.NOT_FOUND, 'Eksemplar "' + String(payload.code || '').slice(0, 40) + '" tidak ditemukan.');
  var b = Table_('BUKU').findOne('bukuId', e.bukuId) || {};
  var now = nowLocalParts_();
  var row = Table_('BACA_DI_TEMPAT').insert({
    bacaId: newId_('BC'), tanggal: now.tanggal, waktu: now.iso, eksemplarId: e.eksemplarId, bukuId: e.bukuId,
    judulSnapshot: b.judul || '', anggotaId: payload.anggotaId || '', createdAt: now.iso, createdBy: ctx.user.userId
  });
  return { item: stripRow_(row), nomorInduk: e.nomorInduk };
}

function inLibraryUseList_(payload) {
  var p = Object.assign({}, payload);
  var f = p.filters || {};
  var rows = Table_('BACA_DI_TEMPAT').all().filter(function (r) {
    return (!f.dari || r.tanggal >= f.dari) && (!f.sampai || r.tanggal <= f.sampai);
  });
  var perJudul = {};
  rows.forEach(function (r) { perJudul[r.judulSnapshot] = (perJudul[r.judulSnapshot] || 0) + 1; });
  var res = listQuery_(rows, { q: p.q, page: p.page, pageSize: p.pageSize }, {
    search: ['judulSnapshot'], sort: function (a, b) { return String(b.waktu).localeCompare(String(a.waktu)); }
  });
  res.terbanyak = Object.keys(perJudul).map(function (k) { return { judul: k, jumlah: perJudul[k] }; })
    .sort(function (a, b) { return b.jumlah - a.jumlah; }).slice(0, 10);
  return res;
}
