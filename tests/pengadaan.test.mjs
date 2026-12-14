// Tahap 2A: usulan buku, pengadaan, penerimaan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.mjs';

test('usulan: dibuat, ditolak wajib alasan, disetujui, ditarik ke pengadaan jadi dibeli', () => {
  const s = seeded();
  const u = s.ok('proposals.create', { judul: 'Atlas Indonesia', pengusul: 'Pak Budi', jenisPengusul: 'guru', mataPelajaran: 'IPS', prioritas: 'tinggi' }).item;
  assert.equal(u.status, 'diusulkan');
  assert.equal(s.err('procurements.create', { tanggal: '2026-08-01', sumberDana: 'BOSP', items: [{ usulanId: u.usulanId, jumlahDipesan: 2 }] }).code, 'CONFLICT');
  assert.equal(s.err('proposals.setStatus', { usulanId: u.usulanId, status: 'ditolak' }).details.field, 'alasanTolak');
  s.ok('proposals.setStatus', { usulanId: u.usulanId, status: 'disetujui' });
  const p = s.ok('procurements.create', { tanggal: '2026-08-01', sumberDana: 'BOSP', items: [{ usulanId: u.usulanId, jumlahDipesan: 2, hargaSatuan: 120000 }] }).item;
  assert.match(p.nomorPengadaan, /^PGD-26-0001$/);
  assert.equal(p.totalHarga, 240000);
  const after = s.ok('proposals.list', {}).items[0];
  assert.equal(after.status, 'dibeli');
  assert.equal(after.pengadaanId, p.pengadaanId);
  assert.equal(s.err('proposals.update', { usulanId: u.usulanId, judul: 'X' }).code, 'CONFLICT');
  // batal → usulan kembali disetujui
  s.ok('procurements.cancel', { pengadaanId: p.pengadaanId, alasan: 'Anggaran dialihkan' });
  assert.equal(s.ok('proposals.list', {}).items[0].status, 'disetujui');
});

test('pengadaan & penerimaan bertahap: eksemplar dibuat, judul baru wajib dikatalogkan, tidak boleh lebih', () => {
  const s = seeded();
  const p = s.ok('procurements.create', {
    tanggal: '2026-08-01', sumberDana: 'BOSP', penyedia: 'CV Pustaka', referensiDokumen: 'SPK 12/2026',
    items: [{ bukuId: s.buku.bukuId, jumlahDipesan: 3, hargaSatuan: 89000 }, { judul: 'Ensiklopedia Sains', jumlahDipesan: 2 }],
  }).item;
  assert.equal(p.totalEksemplar, 5);
  assert.equal(p.status, 'dipesan');
  const g = s.ok('procurements.get', { pengadaanId: p.pengadaanId });
  const [dLama, dBaru] = g.detail;

  // judul baru belum dikatalogkan
  const e1 = s.err('receipts.create', { pengadaanId: p.pengadaanId, items: [{ detailId: dBaru.detailId, jumlahDiterima: 1 }] });
  assert.equal(e1.details.needsCatalog, true);
  // lebih dari sisa
  assert.equal(s.err('receipts.create', { pengadaanId: p.pengadaanId, items: [{ detailId: dLama.detailId, jumlahDiterima: 4 }] }).code, 'CONFLICT');

  const r1 = s.ok('receipts.create', { pengadaanId: p.pengadaanId, nomorReferensi: 'BA-01', items: [{ detailId: dLama.detailId, jumlahDiterima: 2 }] });
  assert.equal(r1.eksemplar.length, 2);
  assert.equal(r1.status, 'sebagian');
  assert.equal(r1.eksemplar[0].nomorInduk, '0004/PUS/' + s.b.context.todayLocal_().slice(0, 4));
  assert.equal(r1.eksemplar[0].hargaPerolehan, 89000);
  assert.equal(r1.eksemplar[0].sumberPerolehan, 'BOSP');

  const baru = s.ok('books.create', { judul: 'Ensiklopedia Sains', pengarang: 'Tim Redaksi', penerbit: 'Erlangga', tahunTerbit: 2024, kategoriId: s.kat.kategoriId, jenisKoleksiId: s.jenis.value }).buku;
  const r2 = s.ok('receipts.create', { pengadaanId: p.pengadaanId, items: [
    { detailId: dLama.detailId, jumlahDiterima: 1 },
    { detailId: dBaru.detailId, jumlahDiterima: 2, bukuId: baru.bukuId, kondisi: 'rusak_ringan' },
  ] });
  assert.equal(r2.status, 'selesai');
  const g2 = s.ok('procurements.get', { pengadaanId: p.pengadaanId });
  assert.equal(g2.item.status, 'selesai');
  assert.equal(g2.eksemplar.length, 5);
  assert.equal(g2.detail[1].bukuId, baru.bukuId);
  assert.equal(s.ok('receipts.list', {}).total, 3);
  assert.equal(s.ok('procurements.list', {}).items[0].diterima, 5);
  assert.equal(s.err('procurements.cancel', { pengadaanId: p.pengadaanId, alasan: 'x' }).code, 'CONFLICT');
  const eksBaru = s.ok('copies.list', { filters: { bukuId: baru.bukuId } }).items;
  assert.equal(eksBaru[0].kondisi, 'rusak_ringan');
});
