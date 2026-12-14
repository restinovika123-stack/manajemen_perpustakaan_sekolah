// Tahap 2C: terbitan berseri, laporan inventaris & pelayanan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.mjs';

test('berseri: edisi diterima, dobel ditolak, jadi eksemplar, keterlambatan edisi', () => {
  const s = seeded();
  const C = s.b.context;
  assert.equal(s.err('serials.create', { judul: 'Bobo', frekuensi: 'mingguan', issn: '12' }).details.field, 'issn');
  const m = s.ok('serials.create', { judul: 'Majalah Bobo', penerbit: 'Kompas Gramedia', frekuensi: 'mingguan', issn: '0215-9406', sumber: 'Langganan', bolehDipinjam: true }).item;
  // tanpa kategori → tidak bisa jadi eksemplar
  assert.equal(s.err('serials.receive', { berseriId: m.berseriId, nomor: '12', jadikanEksemplar: true }).details.field, 'kategoriId');
  s.ok('serials.update', { berseriId: m.berseriId, kategoriId: s.kat.kategoriId });
  const old = C.addDays_(C.todayLocal_(), -30);
  const r1 = s.ok('serials.receive', { berseriId: m.berseriId, volume: '54', nomor: '12', tanggalTerbit: old, jadikanEksemplar: true });
  assert.ok(r1.eksemplar.nomorInduk);
  assert.equal(s.err('serials.receive', { berseriId: m.berseriId, volume: '54', nomor: '12' }).code, 'CONFLICT');
  const r2 = s.ok('serials.receive', { berseriId: m.berseriId, volume: '54', nomor: '13', tanggalTerbit: C.addDays_(old, 7), jadikanEksemplar: true });
  const list = s.ok('serials.list', {}).items[0];
  assert.equal(list.jumlahEdisi, 2);
  assert.equal(list.edisiTerakhir.nomor, '13');
  assert.equal(list.terlambat, true); // edisi berikutnya seharusnya datang ±16 hari lalu
  const issues = s.ok('serials.issues', { berseriId: m.berseriId });
  assert.equal(issues.items[0].nomorInduk, r2.eksemplar.nomorInduk);
  // satu buku katalog penampung untuk semua edisi
  const b = s.ok('books.list', { q: 'Majalah Bobo' }).items;
  assert.equal(b.length, 1);
  assert.equal(b[0].eksTotal, 2);
  s.ok('serials.missing', { berseriId: m.berseriId, volume: '54', nomor: '14', catatan: 'Diklaim ke agen' });
  assert.equal(s.ok('serials.issues', { berseriId: m.berseriId }).items.filter((x) => x.status === 'tidak_datang').length, 1);
});

test('laporan inventaris: posisi, komposisi, mutasi periode', () => {
  const s = seeded();
  s.ok('copies.update', { eksemplarId: s.eks[0].eksemplarId, status: 'rusak', kondisi: 'rusak_berat', alasan: 'Banjir' });
  const today = s.b.context.todayLocal_();
  const r = s.ok('reports.inventory', { dari: '2026-01-01', sampai: today });
  assert.equal(r.ringkasan.judul, 1);
  assert.equal(r.ringkasan.eksemplar, 3);
  assert.equal(r.ringkasan.nilaiPerolehan, 3 * 89000);
  assert.deepEqual(r.komposisi[0], { label: 'Fiksi', kelompok: 'Buku nonteks', judul: 1, eksemplar: 3 });
  assert.equal(r.perStatus.find((x) => x.label === 'rusak').jumlah, 1);
  assert.equal(r.mutasi.masuk, 3); // diperoleh 2026-01-12
  assert.equal(r.mutasi.rusak, 1);
  assert.equal(s.err('reports.inventory', { dari: '2026-05-01', sampai: '2026-01-01' }).code, 'VALIDATION');
});

test('laporan pelayanan: sirkulasi, keterlambatan, denda, terpopuler, kunjungan', () => {
  const s = seeded();
  const C = s.b.context;
  s.ok('settings.update', { values: { dendaAktif: 'true', dendaPerHari: '500' } });
  const pinjam = C.addDays_(C.todayLocal_(), -20);
  const a = s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk], tanggalPinjam: pinjam, jatuhTempo: C.addDays_(pinjam, 5) });
  s.ok('returns.process', { pinjamId: a.pinjaman.pinjamId, items: [{ detailId: a.detail[0].detailId, kondisiKembali: 'baik' }] });
  s.ok('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [s.eks[0].nomorInduk, s.eks[1].nomorInduk] });
  s.ok('visits.create', { code: '2231', tujuan: 'meminjam' });
  const r = s.ok('reports.service', { dari: C.addDays_(C.todayLocal_(), -60), sampai: C.todayLocal_() });
  assert.equal(r.sirkulasi.transaksi, 2);
  assert.equal(r.sirkulasi.eksemplarDipinjam, 3);
  assert.equal(r.sirkulasi.peminjamBerbeda, 2);
  assert.equal(r.sirkulasi.dikembalikan, 1);
  assert.equal(r.sirkulasi.terlambat, 1);
  assert.equal(r.sirkulasi.masihDipinjam, 2);
  assert.ok(r.denda.total > 0);
  assert.equal(r.denda.belum, r.denda.total);
  assert.deepEqual(r.bukuTerpopuler[0], { label: 'Laskar Pelangi', jumlah: 3 });
  assert.equal(r.peminjamTeraktif[0].label, 'Dewi Lestari (Guru)');
  assert.equal(r.kunjungan.total, 1);
});
