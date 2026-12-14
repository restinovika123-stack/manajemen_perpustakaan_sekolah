/**
 * Surat keterangan bebas pustaka (PRD 5.23) dan import anggota dari Dapodik/Excel (PRD 5.24).
 */

// ---------------------------------------------------------------- Bebas pustaka

/** Periksa kewajiban satu anggota: pinjaman aktif (termasuk buku paket), denda belum lunas. */
function clearanceCheckOne_(a, ctx2) {
  var c = ctx2 || clearanceContext_();
  var aktif = c.loansBy[a.anggotaId] || [];
  var denda = c.finesBy[a.anggotaId] || [];
  var totalDenda = denda.reduce(function (s, d) { return s + (+d.denda || 0); }, 0);
  var ganti = c.lossBy[a.anggotaId] || [];
  var masalah = [];
  if (aktif.length) masalah.push(aktif.length + ' buku belum dikembalikan');
  if (totalDenda) masalah.push('denda Rp' + totalDenda.toLocaleString('id-ID') + ' belum lunas');
  if (ganti.length) masalah.push(ganti.length + ' buku hilang/rusak belum diganti');
  return {
    anggotaId: a.anggotaId, nama: a.nama, nomorInduk: a.nomorInduk, kelas: a.kelasSnapshot || '', status: a.status,
    bebas: !masalah.length, masalah: masalah,
    pinjaman: aktif.map(function (d) { return { judul: d.judulSnapshot, nomorInduk: d.nomorIndukSnapshot, jatuhTempo: d.jatuhTempo, paket: d.paket }; }),
    denda: totalDenda,
    gantiRugi: ganti.map(function (g) { return { judul: g.judulSnapshot, nomorInduk: g.nomorIndukSnapshot, jenis: g.jenis }; })
  };
}

function clearanceContext_() {
  var heads = indexBy_(Table_('PEMINJAMAN').all().filter(function (p) { return p.status !== 'batal'; }), 'pinjamId');
  var loansBy = {};
  var finesBy = {};
  Table_('DETAIL_PINJAM').all().forEach(function (d) {
    var h = heads[d.pinjamId];
    if (!h) return;
    if (d.status === 'dipinjam') {
      (loansBy[h.anggotaId] = loansBy[h.anggotaId] || []).push(Object.assign({ paket: h.jenisPinjam === 'paket' }, d));
    }
    if (d.dendaStatus === 'belum' && +d.denda > 0) (finesBy[h.anggotaId] = finesBy[h.anggotaId] || []).push(d);
  });
  var lossBy = {};
  Table_('KEHILANGAN').all().forEach(function (k) { if (k.status === 'belum') (lossBy[k.anggotaId] = lossBy[k.anggotaId] || []).push(k); });
  return { loansBy: loansBy, finesBy: finesBy, lossBy: lossBy };
}

function clearanceCheck_(payload) {
  var a = payload.anggotaId ? getById_(Table_('ANGGOTA'), 'anggotaId', payload.anggotaId, 'Anggota') : findMemberByCode_(payload.code);
  if (!a) throw AppError_(ERR.NOT_FOUND, 'Anggota tidak ditemukan.');
  return clearanceCheckOne_(a);
}

/** Pemeriksaan massal: seluruh siswa aktif satu kelas atau satu tingkat (mis. kelas 9 menjelang kelulusan). */
function clearanceCheckBulk_(payload) {
  var kelasList = Table_('KELAS').all().filter(function (k) {
    if (payload.kelasId) return k.kelasId === payload.kelasId;
    return k.tahunId === activeTahunId_() && String(k.tingkat) === String(payload.tingkat || '');
  });
  if (!kelasList.length) throw AppError_(ERR.VALIDATION, 'Pilih kelas atau tingkat.');
  var ids = indexBy_(kelasList, 'kelasId');
  var c = clearanceContext_();
  var issued = {};
  Table_('BEBAS_PUSTAKA').all().forEach(function (b) { if (b.status === 'terbit') issued[b.anggotaId] = b.nomorSurat; });
  var rows = Table_('ANGGOTA').all().filter(function (a) { return ids[a.kelasId] && a.status === 'aktif'; })
    .sort(function (x, y) { return String(x.kelasSnapshot).localeCompare(String(y.kelasSnapshot), 'id', { numeric: true }) || String(x.nama).localeCompare(String(y.nama), 'id'); })
    .map(function (a) { var r = clearanceCheckOne_(a, c); r.nomorSurat = issued[a.anggotaId] || ''; return r; });
  return { items: rows, bebas: rows.filter(function (r) { return r.bebas; }).length, belum: rows.filter(function (r) { return !r.bebas; }).length };
}

function clearanceNumber_() {
  var y = todayLocal_().slice(0, 4);
  var re = /^(\d+)\//;
  var max = 0;
  Table_('BEBAS_PUSTAKA').all().forEach(function (b) {
    if (String(b.nomorSurat).slice(-4) !== y) return;
    var m = re.exec(String(b.nomorSurat));
    if (m && +m[1] > max) max = +m[1];
  });
  var n = String(max + 1);
  while (n.length < 3) n = '0' + n;
  return n + '/PUS/BP/' + y;
}

/** Terbitkan surat untuk satu atau beberapa anggota yang sudah bebas kewajiban. */
function clearanceIssue_(payload, ctx) {
  var ids = Array.isArray(payload.anggotaIds) ? payload.anggotaIds : (payload.anggotaId ? [payload.anggotaId] : []);
  if (!ids.length) throw AppError_(ERR.VALIDATION, 'Pilih anggota.');
  if (ids.length > 500) throw AppError_(ERR.VALIDATION, 'Maksimal 500 surat per proses.');
  var keperluan = optionalString_(payload, 'keperluan', { label: 'Keperluan', max: 100 }) || 'Kelulusan';
  var t = Table_('BEBAS_PUSTAKA');
  var at = Table_('ANGGOTA');
  var c = clearanceContext_();
  var existing = {};
  t.all().forEach(function (b) { if (b.status === 'terbit') existing[b.anggotaId] = b; });
  var out = [];
  var ditolak = [];
  ids.forEach(function (id) {
    var a = getById_(at, 'anggotaId', id, 'Anggota');
    var hasil = clearanceCheckOne_(a, c);
    if (!hasil.bebas) { ditolak.push({ nama: a.nama, masalah: hasil.masalah }); return; }
    if (existing[id] && !payload.terbitUlang) { out.push(stripRow_(existing[id])); return; }
    var row = t.insert(Object.assign({
      bebasPustakaId: newId_('BP'), nomorSurat: clearanceNumber_(), anggotaId: a.anggotaId, namaSnapshot: a.nama,
      kelasSnapshot: a.kelasSnapshot || '', keperluan: keperluan, tanggal: todayLocal_(),
      hasilPemeriksaan: { pinjaman: 0, denda: 0, diperiksaPada: nowIso_() }, status: 'terbit', arsipFileId: ''
    }, auditNew_(ctx)));
    existing[id] = row;
    out.push(stripRow_(row));
  });
  if (ids.length === 1 && ditolak.length) throw AppError_(ERR.CONFLICT, ditolak[0].nama + ' belum bebas pustaka: ' + ditolak[0].masalah.join(', ') + '.');
  if (out.length) logActivity_(ctx, 'clearance.issue', 'BEBAS_PUSTAKA', out[0].bebasPustakaId, out.length + ' surat bebas pustaka (' + keperluan + ')');
  var s = readSettings_();
  return {
    items: out, ditolak: ditolak,
    kop: { namaSekolah: s.namaSekolah, namaPerpustakaan: s.namaPerpustakaan, alamat: s.alamat, kabupatenKota: s.kabupatenKota,
      kepalaPerpustakaan: s.kepalaPerpustakaan, nipKepalaPerpustakaan: s.nipKepalaPerpustakaan }
  };
}

function clearanceList_(payload) {
  return listQuery_(Table_('BEBAS_PUSTAKA').all(), payload, {
    search: ['nomorSurat', 'namaSnapshot', 'kelasSnapshot', 'keperluan'], filters: ['status'],
    sort: function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }
  });
}

// ---------------------------------------------------------------- Import anggota

var IMPORT_FIELDS = ['nomorInduk', 'nisn', 'nama', 'jenisAnggota', 'kelas', 'angkatan', 'kontak'];

/**
 * Import anggota dari baris yang sudah dipetakan di frontend (CSV/tempel dari Excel/ekspor Dapodik).
 * Cocokkan dengan NISN lalu nomor induk: ada → perbarui nama/kelas; tidak ada → tambah.
 * mode 'preview' tidak menulis apa pun.
 * Kolom sensitif (NIK, alamat, nama ibu, dsb.) tidak pernah dikirim/disimpan — frontend hanya mengirim IMPORT_FIELDS.
 */
function membersImport_(payload, ctx) {
  var rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (!rows.length) throw AppError_(ERR.VALIDATION, 'Tidak ada baris untuk diimpor.');
  if (rows.length > 2000) throw AppError_(ERR.VALIDATION, 'Maksimal 2.000 baris per impor.');
  var commit = payload.mode === 'commit';
  var jenisDefault = JENIS_ANGGOTA.indexOf(payload.jenisAnggota) >= 0 ? payload.jenisAnggota : 'siswa';
  var tahunId = activeTahunId_();
  var kelasByName = {};
  Table_('KELAS').all().forEach(function (k) { if (k.tahunId === tahunId) kelasByName[normRombel_(k.namaRombel)] = k; });
  var kelasMap = payload.kelasMap || {}; // { "VII A": "kelasId" } dari pemetaan rombel di layar

  var t = Table_('ANGGOTA');
  var all = t.all();
  var byNisn = {}, byInduk = {};
  all.forEach(function (a) { if (a.nisn) byNisn[a.nisn] = a; byInduk[String(a.nomorInduk)] = a; });

  var hasil = { baru: 0, diperbarui: 0, sama: 0, galat: [], rombelTakDikenal: {} };
  var inserts = [];
  var seen = {};
  var audit = auditNew_(ctx);
  rows.forEach(function (raw, i) {
    var r = {};
    IMPORT_FIELDS.forEach(function (f) { r[f] = raw && raw[f] !== undefined && raw[f] !== null ? String(raw[f]).trim() : ''; });
    var line = i + 2; // baris 1 = judul kolom
    if (!r.nisn && !r.nomorInduk) { hasil.galat.push({ baris: line, pesan: 'NIS/NISN kosong' }); return; }
    if (!r.nama) { hasil.galat.push({ baris: line, pesan: 'Nama kosong' }); return; }
    if (r.nisn && !/^\d{10}$/.test(r.nisn)) { hasil.galat.push({ baris: line, pesan: 'NISN "' + r.nisn.slice(0, 20) + '" bukan 10 digit' }); return; }
    if (r.nama.length > 120) { hasil.galat.push({ baris: line, pesan: 'Nama terlalu panjang' }); return; }
    var key = r.nisn || r.nomorInduk;
    if (seen[key]) { hasil.galat.push({ baris: line, pesan: 'Duplikat dengan baris ' + seen[key] }); return; }
    seen[key] = line;
    var jenis = JENIS_ANGGOTA.indexOf(r.jenisAnggota.toLowerCase()) >= 0 ? r.jenisAnggota.toLowerCase() : jenisDefault;
    var kelas = null;
    if (r.kelas) {
      var kid = kelasMap[r.kelas];
      kelas = kid ? Table_('KELAS').findOne('kelasId', kid) : kelasByName[normRombel_(r.kelas)];
      if (!kelas) { hasil.rombelTakDikenal[r.kelas] = (hasil.rombelTakDikenal[r.kelas] || 0) + 1; }
    }
    if (jenis === 'siswa' && !kelas) { if (!r.kelas) hasil.galat.push({ baris: line, pesan: 'Kelas kosong' }); return; }

    var ada = (r.nisn && byNisn[r.nisn]) || (r.nomorInduk && byInduk[r.nomorInduk]);
    if (ada) {
      var patch = {};
      if (r.nama && r.nama !== ada.nama) patch.nama = r.nama;
      if (kelas && kelas.kelasId !== ada.kelasId) { patch.kelasId = kelas.kelasId; patch.kelasSnapshot = kelas.namaRombel; }
      if (r.nisn && !ada.nisn) patch.nisn = r.nisn;
      if (ada.status !== 'aktif' && payload.aktifkanKembali) patch.status = 'aktif';
      if (!Object.keys(patch).length) { hasil.sama++; return; }
      hasil.diperbarui++;
      if (commit) t.update(ada._row, Object.assign(patch, { updatedAt: audit.updatedAt, updatedBy: ctx.user.userId }));
      return;
    }
    var nomorInduk = r.nomorInduk || r.nisn;
    if (byInduk[nomorInduk]) { hasil.galat.push({ baris: line, pesan: 'Nomor induk ' + nomorInduk + ' sudah dipakai anggota lain' }); return; }
    hasil.baru++;
    inserts.push(Object.assign({
      anggotaId: newId_('AGT'), nomorInduk: nomorInduk, nama: r.nama, jenisAnggota: jenis,
      kelasId: kelas ? kelas.kelasId : '', kelasSnapshot: kelas ? kelas.namaRombel : (jenis === 'guru' ? 'Guru' : jenis === 'tendik' ? 'Tendik' : ''),
      angkatan: r.angkatan.slice(0, 9), kontak: r.kontak.slice(0, 60), tanggalBergabung: todayLocal_(), status: 'aktif',
      nisn: r.nisn, sumberData: payload.sumber === 'dapodik' ? 'dapodik' : 'import', tanggalKeluar: '', alasanKeluar: ''
    }, audit));
    byInduk[nomorInduk] = true;
  });
  hasil.rombelTakDikenal = Object.keys(hasil.rombelTakDikenal).map(function (k) { return { rombel: k, jumlah: hasil.rombelTakDikenal[k] }; });
  if (commit) {
    if (hasil.rombelTakDikenal.length) throw AppError_(ERR.VALIDATION, 'Masih ada rombel yang belum dipetakan ke kelas.', { rombel: hasil.rombelTakDikenal });
    if (inserts.length) t.insertMany(inserts);
    logActivity_(ctx, 'members.import', 'ANGGOTA', '', 'Import anggota: ' + hasil.baru + ' baru, ' + hasil.diperbarui + ' diperbarui');
  }
  hasil.mode = commit ? 'commit' : 'preview';
  return hasil;
}

/** "VII-A", "7 A", "kelas 7a" → "7A" agar rombel Dapodik cocok dengan nama kelas di aplikasi. */
function normRombel_(s) {
  var x = String(s || '').toUpperCase().replace(/^KELAS\s*/, '').replace(/[\s.\-_]/g, '');
  var roman = { XII: '12', XI: '11', X: '10', IX: '9', VIII: '8', VII: '7', VI: '6', V: '5', IV: '4', III: '3', II: '2', I: '1' };
  var m = /^(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)(?=[A-Z0-9]|$)/.exec(x);
  if (m && !/^\d/.test(x)) x = roman[m[1]] + x.slice(m[1].length);
  return x;
}
