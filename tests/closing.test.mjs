// Tutup buku tahunan: transaksi tahun pelajaran lama dipindah ke spreadsheet arsip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.mjs';

const audit = { createdAt: '2026-01-05T01:00:00.000Z', createdBy: 'x', updatedAt: '2026-01-05T01:00:00.000Z', updatedBy: 'x' };

/** Sekolah dengan TP lama 2025/2026 (berakhir) berisi transaksi lama, ditambah transaksi tahun berjalan. */
function withOldYear() {
  const s = seeded();
  const G = s.b.context;
  const lama = s.ok('tahun.create', { nama: '2025/2026', tanggalMulai: '2025-07-14', tanggalSelesai: '2026-06-30' }).item;
  const v = (id, tgl) => Object.assign({ kunjunganId: id, anggotaId: s.siswa.anggotaId, namaSnapshot: 'Andi', tahunId: lama.tahunId,
    tanggal: tgl, waktuKunjungan: tgl + 'T02:00:00.000Z', tujuan: 'membaca' }, audit);
  G.Table_('KUNJUNGAN').insertMany([v('KJ-O1', '2025-08-01'), v('KJ-O2', '2026-02-10'), v('KJ-O3', '2026-06-30')]);
  const e = s.eks;
  const loan = (id, tgl, status) => Object.assign({ pinjamId: id, nomorTransaksi: 'PJ-' + id, anggotaId: s.siswa.anggotaId,
    tahunId: lama.tahunId, tanggalPinjam: tgl, jatuhTempo: G.addDays_(tgl, 7), jumlahBuku: 1, status, jenisPinjam: 'reguler' }, audit);
  G.Table_('PEMINJAMAN').insertMany([loan('L1', '2025-09-01', 'selesai'), loan('L2', '2026-03-01', 'dipinjam'), loan('L3', '2026-04-01', 'selesai')]);
  G.Table_('DETAIL_PINJAM').insertMany([
    { detailId: 'D1', pinjamId: 'L1', eksemplarId: e[2].eksemplarId, bukuId: e[2].bukuId, status: 'kembali', tanggalKembali: '2025-09-05', denda: 0, pengembalianId: 'R1' },
    { detailId: 'D2', pinjamId: 'L2', eksemplarId: e[2].eksemplarId, bukuId: e[2].bukuId, status: 'dipinjam' },
    { detailId: 'D3', pinjamId: 'L3', eksemplarId: e[2].eksemplarId, bukuId: e[2].bukuId, status: 'kembali', tanggalKembali: '2026-04-20', denda: 2000, dendaStatus: 'belum', pengembalianId: 'R3' },
  ]);
  G.Table_('PENGEMBALIAN').insertMany([
    Object.assign({ pengembalianId: 'R1', pinjamId: 'L1', tanggalKembali: '2025-09-05', jumlahBuku: 1 }, audit),
    Object.assign({ pengembalianId: 'R3', pinjamId: 'L3', tanggalKembali: '2026-04-20', jumlahBuku: 1, totalDenda: 2000 }, audit),
  ]);
  G.resetDbCache_();
  // Tahun berjalan (lewat API): satu kunjungan dan satu peminjaman.
  s.ok('visits.create', { code: '2231', tujuan: 'membaca' });
  s.ok('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [e[0].nomorInduk] });
  return { s, G, lama };
}

test('tutup buku: pratinjau menghitung baris lama, menahan pinjaman berjalan & denda belum lunas', () => {
  const { s, lama } = withOldYear();
  const list = s.ok('closing.list');
  const opsi = Object.fromEntries(list.tahun.map((t) => [t.nama, t]));
  assert.equal(opsi['2025/2026'].bisa, true);
  assert.equal(opsi['2026/2027'].bisa, false);
  const p = s.ok('closing.preview', { tahunId: lama.tahunId });
  const by = Object.fromEntries(p.tabel.map((t) => [t.tabel, t]));
  assert.equal(by.KUNJUNGAN.pindah, 3);
  assert.equal(by.KUNJUNGAN.tetap, 1);
  assert.equal(by.PEMINJAMAN.pindah, 1, 'hanya L1 yang selesai & lunas');
  assert.equal(by.DETAIL_PINJAM.pindah, 1);
  assert.equal(by.PENGEMBALIAN.pindah, 1);
  assert.deepEqual(p.tertahan, { masihDipinjam: 1, dendaBelumLunas: 1 });
  assert.equal(p.pengingat.length, 3);
  assert.equal(s.err('closing.preview', { tahunId: s.tp.tahunId }).code, 'CONFLICT', 'TP aktif tidak bisa ditutup');
});

test('tutup buku: backup dulu, arsip berisi baris lama, data utama berkurang, tidak bisa diulang', () => {
  const { s, G, lama } = withOldYear();
  assert.equal(s.err('closing.run', { tahunId: lama.tahunId, konfirmasi: 'ya' }).code, 'VALIDATION');
  const r = s.ok('closing.run', { tahunId: lama.tahunId, konfirmasi: 'tutup buku' });
  assert.equal(r.item.totalBaris, r.item.ringkasan.KUNJUNGAN + r.item.ringkasan.PEMINJAMAN + r.item.ringkasan.DETAIL_PINJAM +
    r.item.ringkasan.PENGEMBALIAN + r.item.ringkasan.LOG_AKTIVITAS + r.item.ringkasan.BUKU_TAMU + r.item.ringkasan.BACA_DI_TEMPAT +
    r.item.ringkasan.PERPANJANGAN + r.item.ringkasan.DISTRIBUSI_PAKET);
  // Backup sebelum tutup buku tercatat.
  assert.ok(s.ok('backup.list').items.some((b) => b.backupId === r.item.backupId && b.status === 'berhasil'));
  // Arsip: hanya baris lama; data akun dikosongkan.
  const arc = G.SpreadsheetApp.openById(r.item.fileId);
  assert.equal(arc.getSheetByName('KUNJUNGAN').getLastRow() - 1, 3);
  assert.equal(arc.getSheetByName('PEMINJAMAN').getLastRow() - 1, 1);
  assert.ok(arc.getSheetByName('USERS').getLastRow() <= 1, 'akun tidak ikut diarsipkan');
  // Data utama: yang tertahan & tahun berjalan tetap ada.
  G.resetDbCache_();
  assert.deepEqual(G.Table_('KUNJUNGAN').all().map((k) => k.tahunId === lama.tahunId).filter(Boolean).length, 0);
  assert.equal(G.Table_('KUNJUNGAN').all().length, 1);
  const ids = G.Table_('PEMINJAMAN').all().map((h) => h.pinjamId);
  assert.ok(ids.includes('L2') && ids.includes('L3') && !ids.includes('L1'));
  assert.equal(s.ok('fines.list').items.length, 1, 'denda belum lunas tetap bisa ditagih');
  assert.equal(s.ok('visits.today').total, 1);
  // Tidak bisa diulang; riwayat tercatat.
  assert.equal(s.err('closing.run', { tahunId: lama.tahunId, konfirmasi: 'TUTUP BUKU' }).code, 'CONFLICT');
  assert.equal(s.ok('closing.list').riwayat.length, 1);
  // Laporan periode yang sudah ditutup diberi keterangan; periode berjalan tidak.
  assert.ok(s.ok('reports.service', { dari: '2026-01-01', sampai: '2026-06-30' }).tutupBuku);
  assert.equal(s.ok('reports.service', { dari: '2026-07-13', sampai: '2026-12-31' }).tutupBuku, undefined);
});

test('tutup buku hanya untuk admin', () => {
  const { s, lama } = withOldYear();
  const u = s.ok('users.create', { username: 'petugas1', nama: 'Petugas Satu', role: 'petugas' });
  const t1 = s.b.call('auth.login', { username: 'petugas1', password: u.tempPassword }).data.token;
  s.b.call('auth.changePassword', { oldPassword: u.tempPassword, newPassword: 'Petugas-12345' }, t1);
  const token = s.b.call('auth.login', { username: 'petugas1', password: 'Petugas-12345' }).data.token;
  const r = s.b.call('closing.preview', { tahunId: lama.tahunId }, token);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'FORBIDDEN');
});
