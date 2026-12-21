// Tahap 1B: sirkulasi — hari libur, peminjaman, pengembalian, perpanjangan, keterlambatan, denda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.mjs';

const C = (s) => s.b.context;

test('hari layanan: jatuh tempo digeser dari Minggu/libur; hari terlambat tidak menghitung hari tutup', () => {
  const s = seeded();
  const cal = C(s).serviceCalendar_();
  // 2026-12-19 Sabtu; +1 hari = Minggu 20 (tutup) → Senin 21
  assert.equal(C(s).dueDate_(cal, '2026-12-19', 1), '2026-12-21');
  s.ok('holidays.create', { tanggal: '2026-12-21', keterangan: 'Rapat guru', jenis: 'sekolah' });
  const cal2 = C(s).serviceCalendar_();
  assert.equal(C(s).dueDate_(cal2, '2026-12-19', 1), '2026-12-22');
  // jatuh tempo Jumat 18 → kembali Selasa 22: Sab 19 (buka), Min 20 (tutup), Sen 21 (libur), Sel 22 → 2 hari
  assert.equal(C(s).lateServiceDays_(cal2, '2026-12-18', '2026-12-22'), 2);
  assert.equal(C(s).lateServiceDays_(cal2, '2026-12-18', '2026-12-18'), 0);
});

test('hari libur: rentang tanggal, impor libur nasional tetap tanpa duplikat, hapus', () => {
  const s = seeded();
  assert.equal(s.ok('holidays.create', { tanggal: '2026-12-22', sampai: '2026-12-26', keterangan: 'Libur semester', jenis: 'semester' }).added, 5);
  assert.equal(s.ok('holidays.importFixed', { tahun: 2026 }).added, 4, '25 Des sudah ada dari rentang');
  assert.equal(s.ok('holidays.importFixed', { tahun: 2026 }).added, 0);
  const list = s.ok('holidays.list', { tahun: 2026 }).items;
  assert.ok(list.some((h) => h.tanggal === '2026-08-17'));
  s.ok('holidays.delete', { liburId: list[0].liburId });
  assert.equal(s.ok('holidays.list', { tahun: 2026 }).items.length, list.length - 1);
  assert.equal(s.err('holidays.create', { tanggal: '2026-12-10', sampai: '2026-12-01', keterangan: 'x' }).details.field, 'sampai');
});

test('peminjaman: eksemplar jadi dipinjam, nomor transaksi berurutan, batas & ketersediaan diperiksa', () => {
  const s = seeded();
  const chk = s.ok('loans.checkMember', { anggotaId: s.siswa.anggotaId });
  assert.equal(chk.batas, 3);
  assert.equal(chk.sisaKuota, 3);
  assert.equal(chk.blocked, '');
  const r = s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].kodeBarcode, s.eks[1].nomorInduk] });
  assert.match(r.pinjaman.nomorTransaksi, /^PJ-\d{2}-0001$/);
  assert.equal(r.detail.length, 2);
  assert.equal(r.pinjaman.kelasSnapshot, '8A');
  assert.equal(s.ok('copies.lookup', { code: s.eks[0].nomorInduk }).dipinjamOleh.nama, 'Andi Pratama');
  assert.equal(s.ok('books.list').items[0].eksTersedia, 1);
  // eksemplar yang sedang dipinjam ditolak
  assert.match(s.err('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [s.eks[0].nomorInduk] }).message, /tidak tersedia/);
  // batas 3: sudah 2, minta 2 lagi → tolak
  s.ok('copies.create', { bukuId: s.buku.bukuId, jumlah: 3, tanggalPerolehan: '2026-02-01' });
  const free = s.ok('copies.list', { filters: { status: 'tersedia' } }).items.map((e) => e.nomorInduk);
  assert.match(s.err('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: free.slice(0, 2) }).message, /batas pinjaman/);
  // dua kali eksemplar yang sama
  assert.match(s.err('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [free[0], free[0]] }).message, /dua kali/);
  const r2 = s.ok('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [free[0]] });
  assert.match(r2.pinjaman.nomorTransaksi, /-0002$/);
  // anggota nonaktif
  s.ok('members.update', { anggotaId: s.guru.anggotaId, status: 'nonaktif' });
  assert.equal(s.err('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [free[1]] }).code, 'CONFLICT');
});

test('peminjaman idempoten: requestId sama tidak membuat transaksi ganda', () => {
  const s = seeded();
  const p = { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk] };
  const a = s.b.call('loans.create', p, s.token, 'dobel-12345678');
  const b = s.b.call('loans.create', p, s.token, 'dobel-12345678');
  assert.equal(a.ok, true);
  assert.deepEqual(b, a);
  assert.equal(s.ok('loans.list').total, 1);
});

test('pengembalian sebagian, kondisi rusak berat, denda dengan batas, transaksi selesai', () => {
  const s = seeded();
  s.ok('settings.update', { values: { dendaAktif: 'true', dendaPerHari: 500, batasDendaPerBuku: 1000 } });
  const today = C(s).todayLocal_();
  const pinjam = C(s).addDays_(today, -20);
  const r = s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk, s.eks[1].nomorInduk], tanggalPinjam: pinjam, jatuhTempo: C(s).addDays_(pinjam, 7) });
  const look = s.ok('returns.lookup', { code: s.eks[1].kodeBarcode });
  assert.equal(look.pinjaman.pinjamId, r.pinjaman.pinjamId);
  assert.equal(look.focusDetailId, r.detail[1].detailId);
  assert.ok(look.detail[0].hariTerlambat > 0);
  // kembali 1 buku rusak berat
  const ret1 = s.ok('returns.process', { pinjamId: r.pinjaman.pinjamId, items: [{ detailId: r.detail[1].detailId, kondisiKembali: 'rusak_berat' }] });
  assert.equal(ret1.sisa, 1);
  assert.equal(ret1.items[0].denda, 1000, 'denda dibatasi Rp 1.000 per buku');
  const eks1 = s.ok('copies.list', { q: s.eks[1].nomorInduk }).items[0];
  assert.equal(eks1.status, 'rusak');
  assert.equal(eks1.kondisi, 'rusak_berat');
  assert.equal(s.ok('books.get', { bukuId: s.buku.bukuId }).riwayat[0].sumber, 'pengembalian');
  assert.equal(s.ok('loans.get', { pinjamId: r.pinjaman.pinjamId }).pinjaman.statusEfektif, 'terlambat');
  // kembali sisanya
  const ret2 = s.ok('returns.process', { pinjamId: r.pinjaman.pinjamId, items: [{ detailId: r.detail[0].detailId, kondisiKembali: 'baik' }] });
  assert.equal(ret2.sisa, 0);
  assert.equal(s.ok('loans.get', { pinjamId: r.pinjaman.pinjamId }).pinjaman.statusEfektif, 'selesai');
  assert.equal(s.err('returns.process', { pinjamId: r.pinjaman.pinjamId, items: [{ detailId: r.detail[0].detailId }] }).code, 'CONFLICT');
  // denda belum lunas → lunas
  const fines = s.ok('fines.list').items;
  assert.equal(fines.length, 2);
  assert.equal(s.ok('fines.settle', { detailIds: fines.map((f) => f.detailId), cara: 'lunas' }).total, 2000);
  assert.equal(s.ok('fines.list').total, 0);
});

test('tanpa denda bila kebijakan denda nonaktif', () => {
  const s = seeded();
  const today = C(s).todayLocal_();
  const pinjam = C(s).addDays_(today, -30);
  const r = s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk], tanggalPinjam: pinjam, jatuhTempo: C(s).addDays_(pinjam, 7) });
  const ret = s.ok('returns.process', { pinjamId: r.pinjaman.pinjamId, items: [{ detailId: r.detail[0].detailId }] });
  assert.ok(ret.items[0].hariTerlambat > 0);
  assert.equal(ret.totalDenda, 0);
  assert.equal(s.ok('fines.list').total, 0);
});

test('pembatalan: eksemplar kembali tersedia; ditolak setelah ada pengembalian; wajib alasan', () => {
  const s = seeded();
  const r = s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk, s.eks[1].nomorInduk] });
  assert.equal(s.err('loans.cancel', { pinjamId: r.pinjaman.pinjamId }).details.field, 'alasan');
  const r2 = s.ok('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [s.eks[2].nomorInduk] });
  s.ok('loans.cancel', { pinjamId: r2.pinjaman.pinjamId, alasan: 'Salah anggota' });
  assert.equal(s.ok('copies.list', { q: s.eks[2].nomorInduk }).items[0].status, 'tersedia');
  assert.equal(s.ok('loans.get', { pinjamId: r2.pinjaman.pinjamId }).pinjaman.statusEfektif, 'batal');
  s.ok('returns.process', { pinjamId: r.pinjaman.pinjamId, items: [{ detailId: r.detail[0].detailId }] });
  assert.equal(s.err('loans.cancel', { pinjamId: r.pinjaman.pinjamId, alasan: 'x' }).code, 'CONFLICT');
});

test('perpanjangan: batas jumlah, tolak bila terlambat, geser hari libur', () => {
  const s = seeded();
  const today = C(s).todayLocal_();
  const r = s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk] });
  const d = r.detail[0];
  const res = s.ok('loans.renew', { detailIds: [d.detailId] });
  const cal = C(s).serviceCalendar_();
  assert.equal(res.items[0].jatuhTempoBaru, C(s).dueDate_(cal, d.jatuhTempo, 7));
  assert.match(s.err('loans.renew', { detailIds: [d.detailId] }).message, /batas maksimal/);
  const g = s.ok('loans.get', { pinjamId: r.pinjaman.pinjamId });
  assert.equal(g.perpanjangan.length, 1);
  assert.equal(g.pinjaman.jatuhTempo, res.items[0].jatuhTempoBaru);
  // terlambat
  const pinjam = C(s).addDays_(today, -20);
  const late = s.ok('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [s.eks[1].nomorInduk], tanggalPinjam: pinjam, jatuhTempo: C(s).addDays_(pinjam, 3) });
  assert.match(s.err('loans.renew', { detailIds: [late.detail[0].detailId] }).message, /terlambat/);
  s.ok('settings.update', { values: { maksPerpanjangan: 0 } });
  assert.match(s.err('loans.renew', { detailIds: [late.detail[0].detailId] }).message, /tidak diaktifkan/);
});

test('daftar keterlambatan, riwayat dengan filter status, dan dashboard', () => {
  const s = seeded();
  const today = C(s).todayLocal_();
  const pinjam = C(s).addDays_(today, -15);
  s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk], tanggalPinjam: pinjam, jatuhTempo: C(s).addDays_(pinjam, 5) });
  s.ok('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [s.eks[1].nomorInduk] });
  const od = s.ok('overdue.list');
  assert.equal(od.total, 1);
  assert.equal(od.items[0].nama, 'Andi Pratama');
  assert.ok(od.items[0].hariTerlambat > 0);
  assert.equal(s.ok('loans.list', { filters: { statusEfektif: 'terlambat' } }).total, 1);
  assert.equal(s.ok('loans.list', { q: 'dewi' }).total, 1);
  const d = s.ok('dashboard.summary');
  assert.equal(d.dipinjam, 2);
  assert.equal(d.terlambat, 1);
  assert.equal(d.jatuhTempo[0].nama, 'Andi Pratama');
  assert.equal(d.transaksiTerbaru.length, 2);
  assert.equal(s.ok('members.list', { q: 'andi' }).items[0].pinjamanAktif, 1);
});

test('dashboard: grafik 30 hari, buku terpopuler, dan aktivitas terbaru', () => {
  const s = seeded();
  const today = C(s).todayLocal_();
  s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk, s.eks[1].nomorInduk] });
  const batal = s.ok('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [s.eks[2].nomorInduk] });
  s.ok('loans.cancel', { pinjamId: batal.pinjaman.pinjamId, alasan: 'Salah input' });
  const d = s.ok('dashboard.summary');
  assert.equal(d.grafikPinjam.length, 30);
  assert.deepEqual(d.grafikPinjam[29], { tanggal: today, jumlah: 2 }); // transaksi batal tidak dihitung
  assert.equal(d.grafikPinjam[0].tanggal, C(s).addDays_(today, -29));
  assert.deepEqual(d.populer.map((p) => [p.judul, p.jumlah]), [['Laskar Pelangi', 2]]);
  assert.ok(d.aktivitas.length > 0 && d.aktivitas.length <= 6);
  assert.equal(d.aktivitas[0].aksi, 'loans.cancel'); // terbaru lebih dulu
  assert.ok(d.aktivitas.every((a) => !a.aksi.startsWith('auth.')));
});
