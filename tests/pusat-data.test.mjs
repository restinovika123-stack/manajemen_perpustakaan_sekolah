// Perhitungan panel super admin (frontend/assets/js/pusat/data.js) dan pilihan pesan WhatsApp.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaHarga, barisCsv, kondisi, perluTindak, ringkasPenjualan, saring, versiLama } from '../frontend/assets/js/pusat/data.js';
import { PESAN, tautanWa } from '../frontend/assets/js/pusat/wa.js';

const NOW = Date.parse('2026-12-24T03:00:00Z');
const lalu = (h) => new Date(NOW - h * 86400000).toISOString();
const L = (x = {}) => ({ namaPemegang: 'Bu Rina', kontak: '081234567890', kodeLisensi: 'PSTK-AAAA-BBBB-CCCC-DDDD', statusEfektif: 'aktif', terikat: true, createdAt: lalu(60), lastCheckAt: lalu(1), lastVersion: '0.4.1', penjualan: null, ...x });
const P = (harga, tanggalBayar, statusBayar = 'lunas') => ({ penjualan: { harga, tanggalBayar, nomorPesanan: 'LYNK-7', statusBayar } });

test('kondisi, saringan, dan pencarian nomor pesanan', () => {
  const items = [L(), L({ terikat: false }), L({ statusEfektif: 'nonaktif' }), L({ statusEfektif: 'kedaluwarsa', ...P(1, '2026-01-01') })];
  assert.deepEqual(items.map(kondisi), ['aktif', 'belum', 'nonaktif', 'kedaluwarsa']);
  assert.equal(saring(items, { status: 'belum' }).length, 1);
  assert.equal(saring(items, { q: 'lynk-7' }).length, 1);
});

test('perlu tindak: alasan & pesan sesuai keadaan', () => {
  const j = (x) => perluTindak([L(x)], '0.4.1', NOW)[0]?.jenis;
  assert.equal(j(), undefined);
  assert.equal(j({ kontak: '' }), '');
  assert.equal(j({ terikat: false }), 'kendala');
  assert.equal(j({ terikat: false, createdAt: lalu(0.5) }), undefined);
  assert.equal(j({ lastCheckAt: lalu(31) }), 'sapa');
  assert.equal(j({ lastVersion: '0.3.9' }), 'pembaruan');
  assert.equal(j({ statusEfektif: 'nonaktif', kontak: '' }), undefined);
  assert.equal(j({ terikat: false, ...P(99000, '2026-12-01', 'refund') }), '');
  assert.equal(versiLama('0.10.0', '0.9.9'), false);
  assert.equal(versiLama('', '0.4.1'), false);
});

test('omzet per bulan melewati pergantian tahun; refund tidak dihitung', () => {
  const r = ringkasPenjualan([L(P(99000, '2027-01-02')), L(P(99000, '2026-12-31')), L(P(50000, '2026-12-01')), L(P(99000, '2026-12-05', 'refund')), L()], '2027-01-15');
  assert.deepEqual(r.seri.map((x) => x.kunci), ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01']);
  assert.equal(r.seri[4].omzet, 149000);
  assert.equal(r.seri[5].omzet, 99000);
  assert.deepEqual([r.total, r.jumlah, r.refund, r.tanpaCatatan], [248000, 3, 1, 1]);
});

test('harga, CSV, dan tautan pesan', () => {
  assert.deepEqual(['99.000', 'Rp 99.000', '0', '', '99,5', 'abc', '-1'].map(bacaHarga), ['99000', '99000', '0', '', null, null, null]);
  const csv = barisCsv([L(P(99000, '2026-12-20'))]);
  assert.equal(csv[0].length, csv[1].length);
  for (const k of Object.keys(PESAN)) assert.ok(new URL(tautanWa(L(), 'https://contoh.id/', k)).searchParams.get('text').includes('Bu Rina'), k);
  assert.equal(new URL(tautanWa(L(), '', 'kode', 'Halo & #1')).searchParams.get('text'), 'Halo & #1');
});
