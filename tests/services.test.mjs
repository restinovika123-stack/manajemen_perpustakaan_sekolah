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

test('kunjungan dibaca dari bawah (recent) sama dengan membaca semua, termasuk lintas potongan', () => {
  const s = seeded();
  const G = s.b.context;
  const t = G.Table_('KUNJUNGAN');
  const audit = { createdAt: '2026-01-01T00:00:00.000Z', createdBy: 'x', updatedAt: '2026-01-01T00:00:00.000Z', updatedBy: 'x' };
  const rows = [];
  for (let i = 0; i < 1600; i++) {
    const tgl = G.addDays_('2026-01-01', Math.floor(i / 10));
    rows.push(Object.assign({ kunjunganId: 'KJ-T' + i, anggotaId: s.siswa.anggotaId, namaSnapshot: 'A', kelasSnapshot: '', jenisAnggotaSnapshot: 'siswa',
      tahunId: '', tanggal: tgl, waktuKunjungan: tgl + 'T02:00:00.000Z', tujuan: 'membaca', catatan: '' }, audit));
  }
  t.insertMany(rows);
  for (const min of ['2026-05-20', '2026-03-01', '2025-12-01']) {
    G.resetDbCache_();
    const viaRecent = G.Table_('KUNJUNGAN').recent('tanggal', min).map((k) => k.kunjunganId);
    G.resetDbCache_();
    const viaAll = G.Table_('KUNJUNGAN').all().filter((k) => k.tanggal >= min).map((k) => k.kunjunganId);
    assert.deepEqual(viaRecent, viaAll, 'min ' + min);
  }
});

test('ringkasan dashboard memakai cache dan langsung diperbarui setelah ada penyimpanan', () => {
  const s = seeded();
  const a = s.ok('dashboard.summary');
  assert.equal(s.ok('dashboard.summary').kunjunganBulanIni, a.kunjunganBulanIni);
  s.ok('visits.create', { code: '2231', tujuan: 'membaca' });
  assert.equal(s.ok('dashboard.summary').kunjunganBulanIni, a.kunjunganBulanIni + 1);
});
