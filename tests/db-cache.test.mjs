// Lapisan data: salinan isi sheet per eksekusi harus selalu sama dengan sheet,
// dan jumlah panggilan ke Sheets per aksi tetap rendah.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.mjs';
import { IO } from './gas-mock.mjs';

test('salinan tabel: insert, update, clear, deleteRow tetap konsisten dengan sheet', () => {
  const s = seeded();
  const g = s.b.context;
  g.resetDbCache_();
  const t = g.Table_('HARI_LIBUR');
  const before = t.all().length;
  const a = t.insert({ liburId: 'L-A', tanggal: '2026-12-24', keterangan: 'A', jenis: 'sekolah' });
  const b = t.insert({ liburId: 'L-B', tanggal: '2026-12-26', keterangan: 'B', jenis: 'sekolah' });
  assert.equal(t.all().length, before + 2);
  assert.equal(t.findOne('liburId', 'L-B').keterangan, 'B');

  t.update(b._row, { keterangan: 'B2', jenis: 'semester' });
  assert.equal(t.findOne('liburId', 'L-B').keterangan, 'B2');
  t.deleteRow(a._row);
  assert.equal(t.findOne('liburId', 'L-A'), null);
  assert.equal(t.findOne('liburId', 'L-B')._row, b._row - 1);

  // Bandingkan dengan isi sheet sebenarnya (eksekusi baru).
  g.resetDbCache_();
  const fresh = g.Table_('HARI_LIBUR');
  assert.deepEqual(t.all(), fresh.all());
  assert.equal(fresh.findOne('liburId', 'L-B').jenis, 'semester');

  const row = fresh.findRowNumber('liburId', 'L-B');
  fresh.clear(row);
  assert.equal(fresh.findOne('liburId', 'L-B'), null);
  g.resetDbCache_();
  assert.equal(g.Table_('HARI_LIBUR').findOne('liburId', 'L-B'), null);
});

test('update menulis kolom yang berubah dalam satu panggilan, kolom lain tidak berubah', () => {
  const s = seeded();
  const g = s.b.context;
  g.resetDbCache_();
  const t = g.Table_('ANGGOTA');
  const m = t.findOne('anggotaId', s.siswa.anggotaId);
  IO.reset();
  t.update(m._row, { nama: 'Andi P.', status: 'nonaktif' });
  assert.equal(IO.write, 1);
  g.resetDbCache_();
  const after = g.Table_('ANGGOTA').findOne('anggotaId', s.siswa.anggotaId);
  for (const k of Object.keys(m)) {
    if (k === 'nama' || k === 'status') continue;
    assert.deepEqual(after[k], m[k], 'kolom ' + k + ' berubah');
  }
  assert.equal(after.nama, 'Andi P.');
  assert.equal(after.status, 'nonaktif');
});

test('data dibaca ulang setelah kunci didapat (perubahan permintaan lain terlihat)', () => {
  const s = seeded();
  const g = s.b.context;
  g.resetDbCache_();
  const stale = g.Table_('KATEGORI');
  const n = stale.all().length;
  // permintaan lain menambah kategori langsung ke sheet
  s.b.ss.getSheetByName('KATEGORI').getRange(n + 2, 1).setValue('KAT-LAIN');
  g.withLock_(() => {
    assert.equal(g.Table_('KATEGORI').all().length, n + 1);
  });
});

test('anggaran panggilan Sheets per aksi', () => {
  const s = seeded();
  const budget = { 'dashboard.summary': 30, 'books.list': 15, 'loans.checkMember': 18 };
  for (const [a, max] of Object.entries(budget)) {
    IO.reset();
    s.ok(a, a === 'loans.checkMember' ? { anggotaId: s.siswa.anggotaId } : {});
    const total = IO.read + IO.write + IO.meta;
    assert.ok(total <= max, `${a}: ${total} panggilan (batas ${max})`);
  }
  IO.reset();
  s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk] });
  assert.ok(IO.read + IO.write + IO.meta <= 35, 'loans.create: ' + (IO.read + IO.write + IO.meta));
});

test('aksi tulis menandai meta.saved setelah flush; aksi baca tidak', () => {
  const s = seeded();
  let flushed = 0;
  s.b.context.SpreadsheetApp.flush = () => { flushed++; };
  const w = s.b.call('kategori.create', { kode: '901', nama: 'Uji' }, s.token, 'req-saved-0001');
  assert.equal(w.ok, true);
  assert.equal(w.meta.saved, true);
  assert.ok(flushed >= 1, 'flush dipanggil sebelum menjawab');
  const r = s.b.call('kategori.list', {}, s.token);
  assert.equal(r.meta.saved, undefined);
  const e = s.b.call('kategori.create', { kode: '', nama: '' }, s.token, 'req-saved-0002');
  assert.equal(e.ok, false);
  assert.equal(e.meta.saved, undefined);
});
