// Tahap 2B: stock opname, perawatan, buku hilang/rusak, usulan penghapusan, migrasi otomatis.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.mjs';

const status = (s, code) => s.ok('copies.lookup', { code }).eksemplar.status;

test('stock opname: pindai, selesai → tidak ditemukan, penyesuaian wajib alasan', () => {
  const s = seeded();
  const [e0, e1, e2] = s.eks;
  s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [e2.nomorInduk] });
  const o = s.ok('opname.create', { nama: 'Opname Semester 1' }).item;
  assert.equal(o.totalEksemplar, 3);
  assert.equal(s.err('opname.create', { nama: 'Dobel' }).code, 'CONFLICT');

  assert.equal(s.ok('opname.scan', { opnameId: o.opnameId, code: e0.kodeBarcode }).hasil, 'sesuai');
  const r2 = s.ok('opname.scan', { opnameId: o.opnameId, code: e2.nomorInduk });
  assert.equal(r2.hasil, 'perlu_verifikasi'); // tercatat dipinjam tapi ada di rak
  const det = s.ok('opname.get', { opnameId: o.opnameId, hasil: 'belum' });
  assert.equal(det.items.length, 1);
  assert.equal(det.ringkasan.sesuai, 1);

  assert.equal(s.err('opname.adjust', { opnameId: o.opnameId, detailIds: [det.items[0].detailId], alasan: 'x' }).code, 'CONFLICT'); // belum selesai
  const fin = s.ok('opname.finish', { opnameId: o.opnameId });
  assert.equal(fin.ringkasan.tidak_ditemukan, 1);
  assert.equal(s.err('opname.scan', { opnameId: o.opnameId, code: e0.nomorInduk }).code, 'CONFLICT');

  const selisih = s.ok('opname.get', { opnameId: o.opnameId, hasil: 'tidak_ditemukan' }).items;
  assert.equal(selisih[0].nomorIndukSnapshot, e1.nomorInduk);
  assert.equal(s.err('opname.adjust', { opnameId: o.opnameId, detailIds: [selisih[0].detailId] }).details.field, 'alasan');
  s.ok('opname.adjust', { opnameId: o.opnameId, detailIds: [selisih[0].detailId], alasan: 'Dicari 2 minggu tidak ada' });
  assert.equal(status(s, e1.nomorInduk), 'hilang');
  assert.equal(s.ok('opname.get', { opnameId: o.opnameId }).ringkasan.disesuaikan, 1);
  const hist = s.ok('conditions.history', { filters: { sumber: 'stock_opname' } });
  assert.equal(hist.total, 1);
  assert.equal(s.ok('opname.list', {}).items[0].status, 'selesai');
});

test('perawatan: perbaikan eksemplar → status perbaikan → selesai tersedia; pengingat jadwal', () => {
  const s = seeded();
  const C = s.b.context;
  const m = s.ok('maintenance.create', { jenisTindakan: 'penjilidan_ulang', code: s.eks[0].nomorInduk, uraian: 'Jilid lepas' }).item;
  assert.equal(m.status, 'proses');
  assert.equal(status(s, s.eks[0].nomorInduk), 'perbaikan');
  assert.equal(s.err('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk] }).code, 'CONFLICT');
  s.ok('maintenance.complete', { perawatanId: m.perawatanId, kondisi: 'rusak_ringan' });
  assert.equal(status(s, s.eks[0].nomorInduk), 'tersedia');
  assert.equal(s.err('maintenance.create', { jenisTindakan: 'fumigasi' }).details.field, 'code');
  s.ok('maintenance.create', { jenisTindakan: 'fumigasi', lokasi: 'Ruang baca', jadwalBerikut: C.addDays_(C.todayLocal_(), 10), biaya: 350000 });
  const l = s.ok('maintenance.list', {});
  assert.equal(l.total, 2);
  assert.equal(l.pengingat.length, 1);
  assert.equal(l.pengingat[0].lokasi, 'Ruang baca');
});

test('buku hilang oleh peminjam: pinjaman tertutup, menahan bebas pustaka, ganti buku membuat eksemplar baru', () => {
  const s = seeded();
  const r = s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk, s.eks[1].nomorInduk] });
  const loss = s.ok('losses.create', { detailId: r.detail[0].detailId, jenis: 'hilang', catatan: 'Hilang di bus' }).item;
  assert.equal(status(s, s.eks[0].nomorInduk), 'hilang');
  assert.equal(s.ok('loans.get', { pinjamId: r.pinjaman.pinjamId }).pinjaman.status !== 'selesai', true); // 1 buku masih dipinjam
  const ret = s.ok('returns.process', { pinjamId: r.pinjaman.pinjamId, items: [{ detailId: r.detail[1].detailId, kondisiKembali: 'baik' }] });
  assert.ok(ret);
  const cek = s.ok('clearance.check', { anggotaId: s.siswa.anggotaId });
  assert.equal(cek.bebas, false);
  assert.match(cek.masalah.join(), /hilang\/rusak/);
  assert.equal(s.err('losses.settle', { kehilanganId: loss.kehilanganId, penyelesaian: 'ganti_uang' }).details.field, 'nominal');
  const done = s.ok('losses.settle', { kehilanganId: loss.kehilanganId, penyelesaian: 'ganti_buku' });
  assert.match(done.pengganti.nomorInduk, /^0004\/PUS\//);
  assert.equal(done.pengganti.sumberPerolehan, 'Penggantian oleh Andi Pratama');
  assert.equal(s.ok('clearance.check', { anggotaId: s.siswa.anggotaId }).bebas, true);
  assert.equal(s.err('losses.settle', { kehilanganId: loss.kehilanganId, penyelesaian: 'dibebaskan', catatan: 'x' }).code, 'CONFLICT');
});

test('usulan penghapusan: hanya rusak/hilang, disetujui wajib nomor dokumen → dihapus', () => {
  const s = seeded();
  assert.equal(s.ok('deletions.candidates').items.length, 0);
  s.ok('copies.update', { eksemplarId: s.eks[0].eksemplarId, status: 'rusak', kondisi: 'rusak_berat', alasan: 'Terkena banjir' });
  s.ok('copies.update', { eksemplarId: s.eks[1].eksemplarId, status: 'hilang', alasan: 'Tidak ditemukan' });
  const cand = s.ok('deletions.candidates').items;
  assert.equal(cand.length, 2);
  assert.equal(s.err('deletions.propose', { eksemplarIds: [s.eks[2].eksemplarId], alasan: 'x' }).code, 'CONFLICT');
  s.ok('deletions.propose', { eksemplarIds: cand.map((c) => c.eksemplarId), alasan: 'Tidak layak pakai' });
  assert.equal(s.ok('deletions.candidates').items.length, 0);
  const list = s.ok('deletions.list', {}).items;
  assert.equal(s.err('deletions.decide', { penghapusanIds: [list[0].penghapusanId], keputusan: 'disetujui' }).details.field, 'nomorDokumenPersetujuan');
  s.ok('deletions.decide', { penghapusanIds: [list.find((x) => x.nomorInduk === s.eks[0].nomorInduk).penghapusanId], keputusan: 'disetujui', nomorDokumenPersetujuan: 'SK 421/045/2026' });
  s.ok('deletions.decide', { penghapusanIds: [list.find((x) => x.nomorInduk === s.eks[1].nomorInduk).penghapusanId], keputusan: 'ditolak' });
  assert.equal(status(s, s.eks[0].nomorInduk), 'dihapus');
  assert.equal(status(s, s.eks[1].nomorInduk), 'hilang');
  assert.equal(s.ok('copies.list', {}).total, 2); // yang dihapus tidak tampil di daftar
});

test('migrasi otomatis: sheet baru dibuat saat permintaan pertama setelah versi skema naik', () => {
  const s = seeded();
  const C = s.b.context;
  const ss = C.SpreadsheetApp.getActiveSpreadsheet();
  ss.deleteSheet(ss.getSheetByName('KEHILANGAN'));
  C.PropertiesService.getScriptProperties().setProperty('SCHEMA_APPLIED', '2');
  assert.equal(s.ok('losses.list', {}).total, 0);
  assert.ok(ss.getSheetByName('KEHILANGAN'));
  assert.equal(C.PropertiesService.getScriptProperties().getProperty('SCHEMA_APPLIED'), String(C.APP.SCHEMA_VERSION));
});
