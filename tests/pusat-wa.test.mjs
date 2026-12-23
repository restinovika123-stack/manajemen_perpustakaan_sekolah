// Nomor WA pembeli & pesan kode lisensi (frontend/assets/js/pusat/wa.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { nomorWa, rapikanNomor, pesanLisensi, tautanWa } from '../frontend/assets/js/pusat/wa.js';

test('nomor WA dinormalkan dari berbagai cara penulisan', () => {
  for (const k of ['081234567890', '0812-3456-7890', '+62 812 3456 7890', '6281234567890', '81234567890', '+62 0812 3456 7890', 'WA: 0812 3456 7890 / a@b.id']) {
    assert.equal(nomorWa(k), '6281234567890', k);
    assert.equal(rapikanNomor(k), '081234567890', k);
  }
  assert.equal(rapikanNomor('+60 12-345 6789'), '+60123456789');
  for (const k of ['', null, 'bu.rina@sekolah.id', '0812', '08xx', '0215551234', '12345678901']) assert.equal(nomorWa(k), '', String(k));
});

test('pesan memuat kode, masa berlaku, dan tautan; tautan aman untuk karakter khusus', () => {
  const l = { namaPemegang: 'Rina & Co #1', kontak: '081234567890', kodeLisensi: 'PSTK-AB12-CD34-EF56-GH78', namaSekolah: 'SMPN 2', berlakuSampai: '2027-12-31' };
  const u = new URL(tautanWa(l, 'https://contoh.id/'));
  assert.equal(u.origin + u.pathname, 'https://wa.me/6281234567890');
  assert.equal(u.searchParams.get('text'), pesanLisensi(l, 'https://contoh.id/'));
  for (const x of ['Rina & Co #1', l.kodeLisensi, 'SMPN 2', '31/12/2027', 'https://contoh.id/pasang/', 'https://contoh.id/panduan-instalasi/', '085788408882', 'https://contoh.id/info/syarat.html', 'https://contoh.id/info/privasi.html']) assert.ok(u.searchParams.get('text').includes(x), x);
  assert.match(pesanLisensi({ ...l, berlakuSampai: '', namaSekolah: '' }, ''), /tanpa batas waktu/);
  assert.equal(tautanWa({ ...l, kontak: 'a@b.id' }, ''), '');
});
