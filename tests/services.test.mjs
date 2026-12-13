// Tahap 1C: kunjungan, rombongan kelas, rekap, buku tamu, baca di tempat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.mjs';

test('kunjungan: lewat kode kartu, jeda anti-dobel, bisa dipaksa, setelah jeda boleh lagi', () => {
  const s = seeded();
  const v = s.ok('visits.create', { code: '2231', tujuan: 'membaca' }).item;
  assert.equal(v.namaSnapshot, 'Andi Pratama');
  assert.equal(v.kelasSnapshot, '8A');
  const dup = s.err('visits.create', { code: '2231', tujuan: 'meminjam' });
  assert.equal(dup.code, 'CONFLICT');
  assert.equal(dup.details.duplicate, true);
  s.ok('visits.create', { anggotaId: s.siswa.anggotaId, tujuan: 'kegiatan', paksa: true });
  s.b.clock.offsetMs += 31 * 60000;
  s.ok('visits.create', { code: '2231', tujuan: 'belajar' });
  assert.equal(s.err('visits.create', { code: '9999', tujuan: 'membaca' }).code, 'NOT_FOUND');
  assert.equal(s.err('visits.create', { code: '1980', tujuan: 'tidur' }).code, 'VALIDATION');
  const today = s.ok('visits.today');
  assert.equal(today.total, 3);
  assert.equal(today.perTujuan.membaca, 1);
});

test('kunjungan rombongan kelas mencatat setiap siswa aktif; hapus salah catat hari ini', () => {
  const s = seeded();
  s.ok('members.create', { nomorInduk: '2240', nama: 'Siswa Dua', jenisAnggota: 'siswa', kelasId: s.kelas.kelasId });
  const r = s.ok('visits.createClass', { kelasId: s.kelas.kelasId, tujuan: 'kegiatan' });
  assert.equal(r.jumlah, 2);
  const t = s.ok('visits.today');
  assert.equal(t.total, 2);
  s.ok('visits.delete', { kunjunganId: t.items[0].kunjunganId });
  assert.equal(s.ok('visits.today').total, 1);
});

test('rekap kunjungan bulanan/tahunan termasuk tamu, baca di tempat, per kelas & tujuan', () => {
  const s = seeded();
  s.ok('visits.create', { code: '2231', tujuan: 'membaca' });
  s.ok('visits.create', { code: '1980', tujuan: 'meminjam' });
  s.ok('guests.create', { nama: 'Ibu Marni', instansi: 'Orang tua', keperluan: 'Mengembalikan buku anak' });
  s.ok('inLibraryUse.create', { code: s.eks[0].kodeBarcode });
  s.ok('inLibraryUse.create', { code: s.eks[1].nomorInduk });
  const today = s.b.context.todayLocal_();
  const m = s.ok('visits.recap', { periode: 'bulanan', bulan: today.slice(0, 7) });
  assert.equal(m.total, 2);
  assert.equal(m.tamu, 1);
  assert.equal(m.bacaDiTempat, 2);
  assert.equal(m.pengunjungUnik, 2);
  assert.equal(m.series.find((x) => x.label === today).jumlah, 2);
  assert.deepEqual(m.perKelas.map((x) => x.label).sort(), ['8A', 'Guru']);
  const y = s.ok('visits.recap', { periode: 'tahunan', tahun: today.slice(0, 4) });
  assert.equal(y.series.length, 12);
  assert.equal(y.series.find((x) => x.label === today.slice(0, 7)).jumlah, 2);
  assert.equal(s.err('visits.recap', { periode: 'rentang', dari: '2026-12-10', sampai: '2026-12-01' }).code, 'VALIDATION');
});

test('buku tamu & baca di tempat: daftar dan judul terbanyak', () => {
  const s = seeded();
  assert.equal(s.err('guests.create', { nama: 'Tanpa keperluan' }).details.field, 'keperluan');
  s.ok('guests.create', { nama: 'Drs. Suparno', instansi: 'Dinas Pendidikan', keperluan: 'Monitoring' });
  assert.equal(s.ok('guests.list', { q: 'dinas' }).total, 1);
  s.ok('inLibraryUse.create', { code: s.eks[0].nomorInduk });
  s.ok('inLibraryUse.create', { code: s.eks[1].nomorInduk });
  const r = s.ok('inLibraryUse.list');
  assert.equal(r.total, 2);
  assert.deepEqual(r.terbanyak[0], { judul: 'Laskar Pelangi', jumlah: 2 });
  assert.equal(s.err('inLibraryUse.create', { code: 'tidak-ada' }).code, 'NOT_FOUND');
  assert.equal(s.ok('visits.today').bacaDiTempat, 2);
});
