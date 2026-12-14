/** Terbitan berseri (PRD 5.30): judul majalah/koran/buletin/jurnal dan kedatangan per edisi. */

var FREKUENSI = { harian: 1, mingguan: 7, dwimingguan: 14, bulanan: 30, dwibulanan: 61, triwulanan: 91, semesteran: 182, tahunan: 365, tidak_tentu: 0 };

var BERSERI_SPEC = {
  judul: { label: 'Judul', req: true, max: 200 },
  penerbit: { label: 'Penerbit', max: 150 },
  issn: { label: 'ISSN', max: 20, pattern: /^\d{4}-?\d{3}[\dXx]$/, patternMessage: 'ISSN berformat 1234-567X.' },
  frekuensi: { label: 'Frekuensi', req: true, oneOf: Object.keys(FREKUENSI) },
  sumber: { label: 'Sumber', max: 100 },
  bolehDipinjam: { label: 'Boleh dipinjam', type: 'bool' },
  kategoriId: { label: 'Kategori', max: 40 },
  status: { label: 'Status', oneOf: ['aktif', 'berhenti'] },
  catatan: { label: 'Catatan', max: 300 }
};

/** Perkiraan edisi berikutnya + tanda terlambat (toleransi ½ periode, minimal 3 hari). */
function serialSchedule_(s, last, today) {
  var hari = FREKUENSI[s.frekuensi] || 0;
  if (!hari || !last || s.status !== 'aktif') return { perkiraanBerikut: '', terlambat: false };
  var base = last.tanggalTerbit || last.tanggalTerima;
  var next = addDays_(base, hari);
  return { perkiraanBerikut: next, terlambat: today > addDays_(next, Math.max(3, Math.round(hari / 2))) };
}

function serialsList_(payload) {
  var today = todayLocal_();
  var lastBy = {}, countBy = {};
  Table_('EDISI_BERSERI').all().forEach(function (e) {
    if (e.status !== 'diterima') return;
    countBy[e.berseriId] = (countBy[e.berseriId] || 0) + 1;
    var k = e.tanggalTerbit || e.tanggalTerima;
    var cur = lastBy[e.berseriId];
    if (!cur || k > (cur.tanggalTerbit || cur.tanggalTerima)) lastBy[e.berseriId] = e;
  });
  var p = Object.assign({}, payload);
  p.filters = Object.assign({ status: 'aktif' }, payload && payload.filters);
  if (p.filters.status === 'semua') delete p.filters.status;
  return listQuery_(Table_('BERSERI').all(), p, {
    search: ['judul', 'penerbit', 'issn'], filters: ['status', 'frekuensi'],
    sort: byText_('judul'),
    map: function (r) {
      var o = stripRow_(r);
      var last = lastBy[r.berseriId];
      o.jumlahEdisi = countBy[r.berseriId] || 0;
      o.edisiTerakhir = last ? { volume: last.volume, nomor: last.nomor, tanggalTerbit: last.tanggalTerbit, tanggalTerima: last.tanggalTerima } : null;
      var sch = serialSchedule_(r, last, today);
      o.perkiraanBerikut = sch.perkiraanBerikut; o.terlambat = sch.terlambat;
      return o;
    }
  });
}

function serialsCreate_(payload, ctx) {
  var data = cleanFields_(payload, BERSERI_SPEC);
  if (data.kategoriId) getById_(Table_('KATEGORI'), 'kategoriId', data.kategoriId, 'Kategori');
  data.berseriId = newId_('BRS');
  data.status = data.status || 'aktif';
  data.bukuId = '';
  var row = Table_('BERSERI').insert(Object.assign(data, auditNew_(ctx)));
  logActivity_(ctx, 'serials.create', 'BERSERI', row.berseriId, 'Terbitan berseri "' + data.judul + '"');
  return { item: stripRow_(row) };
}

function serialsUpdate_(payload, ctx) {
  var t = Table_('BERSERI');
  var row = getById_(t, 'berseriId', payload.berseriId, 'Terbitan berseri');
  var patch = cleanFields_(payload, BERSERI_SPEC, true);
  if (patch.kategoriId) getById_(Table_('KATEGORI'), 'kategoriId', patch.kategoriId, 'Kategori');
  return { item: applyUpdate_(t, row, patch, ctx) };
}

function serialsIssues_(payload) {
  var s = getById_(Table_('BERSERI'), 'berseriId', payload.berseriId, 'Terbitan berseri');
  var copies = indexBy_(Table_('EKSEMPLAR').all(), 'eksemplarId');
  var items = Table_('EDISI_BERSERI').all().filter(function (e) { return e.berseriId === s.berseriId; })
    .sort(function (a, b) { return String(b.tanggalTerbit || b.tanggalTerima).localeCompare(String(a.tanggalTerbit || a.tanggalTerima)); })
    .map(function (e) { var o = stripRow_(e); var c = copies[e.eksemplarId]; o.nomorInduk = c ? c.nomorInduk : ''; o.statusEksemplar = c ? c.status : ''; return o; });
  var last = items.filter(function (e) { return e.status === 'diterima'; })[0];
  var o = stripRow_(s);
  var sch = serialSchedule_(s, last, todayLocal_());
  o.perkiraanBerikut = sch.perkiraanBerikut; o.terlambat = sch.terlambat;
  return { item: o, items: items };
}

/** Buku katalog penampung eksemplar edisi (dibuat sekali per judul berseri). */
function serialBook_(s, ctx) {
  if (s.bukuId) { var b = Table_('BUKU').findOne('bukuId', s.bukuId); if (b) return b; }
  var kategoriId = s.kategoriId;
  if (!kategoriId) throw AppError_(ERR.VALIDATION, 'Pilih kategori pada data "' + s.judul + '" agar edisi bisa dijadikan eksemplar.', { field: 'kategoriId' });
  var jenis = Table_('JENIS_KOLEKSI').findOne('kode', 'BERSERI');
  if (!jenis) throw AppError_(ERR.NOT_SETUP, 'Jenis koleksi "Terbitan berseri" (kode BERSERI) tidak ditemukan.');
  var row = Table_('BUKU').insert(Object.assign({
    bukuId: newId_('BK'), nomorKlasifikasi: '', isbn: '', judul: s.judul, pengarang: s.penerbit || s.judul, editorPenerjemah: '',
    penerbit: s.penerbit || '-', kotaTerbit: '', tahunTerbit: +todayLocal_().slice(0, 4), edisi: '', bahasa: '', kategoriId: kategoriId,
    jenjangPembaca: '', deskripsi: 'Terbitan berseri' + (s.issn ? ' · ISSN ' + s.issn : ''), sampulFileId: '', status: 'aktif',
    jenisKoleksiId: jenis.jenisKoleksiId, nomorPanggil: ''
  }, auditNew_(ctx)));
  Table_('BERSERI').update(s._row, { bukuId: row.bukuId, updatedAt: nowIso_(), updatedBy: ctx.user.userId });
  return row;
}

/** Catat kedatangan satu edisi; opsional langsung jadi eksemplar (boleh dipinjam / baca di tempat). */
function serialsReceive_(payload, ctx) {
  var t = Table_('BERSERI');
  var s = getById_(t, 'berseriId', payload.berseriId, 'Terbitan berseri');
  var volume = optionalString_(payload, 'volume', { label: 'Volume', max: 20 });
  var nomor = requireString_(payload, 'nomor', { label: 'Nomor / edisi', max: 40 });
  var terbit = optionalString_(payload, 'tanggalTerbit', { label: 'Tanggal terbit', max: 10 });
  var terima = optionalString_(payload, 'tanggalTerima', { label: 'Tanggal terima', max: 10 }) || todayLocal_();
  if ((terbit && !DATE_RE.test(terbit)) || !DATE_RE.test(terima)) throw AppError_(ERR.VALIDATION, 'Tanggal tidak valid.');
  var et = Table_('EDISI_BERSERI');
  var dup = et.all().filter(function (e) { return e.berseriId === s.berseriId && String(e.volume) === volume && String(e.nomor) === nomor && e.status === 'diterima'; })[0];
  if (dup) throw AppError_(ERR.CONFLICT, 'Edisi ' + (volume ? 'Vol. ' + volume + ' ' : '') + 'No. ' + nomor + ' sudah tercatat diterima.');
  var copy = null;
  if (payload.jadikanEksemplar) {
    var b = serialBook_(s, ctx);
    copy = createCopies_(b, { jumlah: 1, tanggalPerolehan: terima, sumberPerolehan: s.sumber || 'Langganan', hargaPerolehan: '', lokasiRak: optionalString_(payload, 'lokasiRak', { max: 30 }) || 'Rak majalah', kondisi: 'baik' }, ctx)[0];
    var ct = Table_('EKSEMPLAR');
    var c = ct.findOne('eksemplarId', copy.eksemplarId);
    ct.update(c._row, { catatan: (volume ? 'Vol. ' + volume + ' ' : '') + 'No. ' + nomor + (s.bolehDipinjam ? '' : ' · baca di tempat') });
  }
  var row = et.insert(Object.assign({
    edisiId: newId_('ED'), berseriId: s.berseriId, volume: volume, nomor: nomor, tanggalTerbit: terbit, tanggalTerima: terima,
    eksemplarId: copy ? copy.eksemplarId : '', status: 'diterima', catatan: optionalString_(payload, 'catatan', { max: 300 })
  }, auditNew_(ctx)));
  return { item: stripRow_(row), eksemplar: copy };
}

/** Tandai edisi yang tidak datang (untuk klaim ke penerbit/pemasok). */
function serialsMissing_(payload, ctx) {
  var s = getById_(Table_('BERSERI'), 'berseriId', payload.berseriId, 'Terbitan berseri');
  var row = Table_('EDISI_BERSERI').insert(Object.assign({
    edisiId: newId_('ED'), berseriId: s.berseriId, volume: optionalString_(payload, 'volume', { max: 20 }),
    nomor: requireString_(payload, 'nomor', { label: 'Nomor / edisi', max: 40 }), tanggalTerbit: optionalString_(payload, 'tanggalTerbit', { max: 10 }),
    tanggalTerima: '', eksemplarId: '', status: 'tidak_datang', catatan: optionalString_(payload, 'catatan', { max: 300 })
  }, auditNew_(ctx)));
  return { item: stripRow_(row) };
}
