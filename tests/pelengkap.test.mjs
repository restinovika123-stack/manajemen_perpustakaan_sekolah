// Tahap 1D: buku paket per kelas, pinjam ke kelas, bebas pustaka, import anggota, data label.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.mjs';

function withTextbook(s, jumlah = 3) {
  const paket = s.ok('books.create', {
    judul: 'Matematika Kelas VIII', pengarang: 'Kemendikbudristek', penerbit: 'Pusbuk', tahunTerbit: 2023,
    nomorKlasifikasi: '510', kategoriId: s.kat.kategoriId, jenisKoleksiId: s.jenis.value,
    eksemplar: { jumlah, tanggalPerolehan: '2026-01-12', sumberPerolehan: 'BOSP', hargaPerolehan: 0, lokasiRak: 'P-01' },
  });
  return paket;
}

test('buku paket: dibagikan per kelas tanpa memakai kuota, kurang stok dilaporkan, ditarik lewat pindai', () => {
  const s = seeded();
  s.ok('settings.update', { values: { maksPinjamPerAnggota: '1' } });
  s.ok('members.create', { nomorInduk: '2240', nama: 'Bunga Citra', jenisAnggota: 'siswa', kelasId: s.kelas.kelasId });
  s.ok('members.create', { nomorInduk: '2241', nama: 'Cahya Dewi', jenisAnggota: 'siswa', kelasId: s.kelas.kelasId });
  const paket = withTextbook(s, 2);
  // Andi sudah meminjam 1 buku reguler (kuota penuh) — paket tetap boleh.
  s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk] });

  const prep = s.ok('textbooks.prepare', { kelasId: s.kelas.kelasId, bukuIds: [paket.buku.bukuId] });
  assert.equal(prep.siswa.length, 3);
  assert.equal(prep.buku[0].tersedia, 2);

  const r = s.ok('textbooks.distribute', { kelasId: s.kelas.kelasId, bukuIds: [paket.buku.bukuId], jatuhTempo: '2027-06-21' });
  assert.equal(r.jumlahEksemplar, 2);
  assert.equal(r.kekurangan.length, 1);
  assert.match(r.distribusi.nomor, /^DP-\d\d-0001$/);

  const g = s.ok('textbooks.get', { distribusiId: r.distribusi.distribusiId });
  assert.equal(g.ringkasan.dipinjam, 2);
  const andi = g.siswa.find((x) => x.nama === 'Andi Pratama');
  assert.ok(andi.buku[paket.buku.bukuId]);

  // Distribusi ulang tidak membagikan judul yang sudah dipegang.
  const again = s.ok('textbooks.prepare', { kelasId: s.kelas.kelasId, bukuIds: [paket.buku.bukuId] });
  assert.equal(Object.keys(again.siswa.find((x) => x.nama === 'Andi Pratama').sudahPegang).length, 1);

  // Tarik kembali
  const c = s.ok('textbooks.collect', { distribusiId: r.distribusi.distribusiId, code: andi.buku[paket.buku.bukuId].nomorInduk });
  assert.equal(c.nama, 'Andi Pratama');
  assert.equal(s.err('textbooks.collect', { distribusiId: r.distribusi.distribusiId, code: andi.buku[paket.buku.bukuId].nomorInduk }).code, 'CONFLICT');
  const list = s.ok('textbooks.list');
  assert.equal(list.items[0].dipinjam, 1);
  assert.equal(list.items[0].kembali, 1);
});

test('pinjam ke kelas: status di_kelas, kembali sebagian, selesai saat semua kembali', () => {
  const s = seeded();
  assert.equal(s.err('classLoans.create', { kelasId: s.kelas.kelasId, eksemplar: [s.eks[0].nomorInduk] }).details.field, 'penanggungJawab');
  const r = s.ok('classLoans.create', { kelasId: s.kelas.kelasId, penanggungJawab: 'Bu Dewi', eksemplar: [s.eks[0].nomorInduk, s.eks[1].nomorInduk], jatuhTempo: '2027-01-30' });
  assert.match(r.item.nomor, /^PK-\d\d-0001$/);
  assert.equal(s.ok('copies.lookup', { code: s.eks[0].nomorInduk }).eksemplar.status, 'di_kelas');
  // eksemplar di kelas tidak bisa dipinjam pribadi
  assert.equal(s.err('loans.create', { anggotaId: s.guru.anggotaId, eksemplar: [s.eks[0].nomorInduk] }).code, 'CONFLICT');
  const d = s.ok('classLoans.get', { pinjamKelasId: r.item.pinjamKelasId }).detail;
  assert.equal(s.ok('classLoans.return', { pinjamKelasId: r.item.pinjamKelasId, items: [{ detailId: d[0].detailId }] }).sisa, 1);
  s.ok('classLoans.return', { pinjamKelasId: r.item.pinjamKelasId, items: [{ detailId: d[1].detailId, kondisiKembali: 'rusak_berat' }] });
  assert.equal(s.ok('classLoans.get', { pinjamKelasId: r.item.pinjamKelasId }).item.status, 'selesai');
  assert.equal(s.ok('copies.lookup', { code: s.eks[1].nomorInduk }).eksemplar.status, 'rusak');
  assert.equal(s.ok('copies.lookup', { code: s.eks[0].nomorInduk }).eksemplar.status, 'tersedia');
});

test('bebas pustaka: ditolak bila masih pinjam (termasuk paket), terbit bernomor, massal per tingkat', () => {
  const s = seeded();
  const paket = withTextbook(s, 1);
  s.ok('textbooks.distribute', { kelasId: s.kelas.kelasId, bukuIds: [paket.buku.bukuId], jatuhTempo: '2027-06-21' });
  const cek = s.ok('clearance.check', { code: '2231' });
  assert.equal(cek.bebas, false);
  assert.equal(cek.pinjaman[0].paket, true);
  assert.equal(s.err('clearance.issue', { anggotaId: s.siswa.anggotaId }).code, 'CONFLICT');

  const bulk = s.ok('clearance.checkBulk', { tingkat: '8' });
  assert.equal(bulk.belum, 1);

  const dist = s.ok('textbooks.list').items[0];
  s.ok('textbooks.collect', { distribusiId: dist.distribusiId, code: paket.eksemplar[0].nomorInduk });
  const ok = s.ok('clearance.issue', { anggotaIds: [s.siswa.anggotaId, s.guru.anggotaId], keperluan: 'Kelulusan' });
  assert.equal(ok.items.length, 2);
  assert.match(ok.items[0].nomorSurat, /^001\/PUS\/BP\/\d{4}$/);
  assert.match(ok.items[1].nomorSurat, /^002\//);
  // Terbit lagi tanpa terbitUlang → surat yang sama
  assert.equal(s.ok('clearance.issue', { anggotaId: s.siswa.anggotaId }).items[0].nomorSurat, ok.items[0].nomorSurat);
  assert.equal(s.ok('clearance.checkBulk', { kelasId: s.kelas.kelasId }).items[0].nomorSurat, ok.items[0].nomorSurat);
  assert.equal(s.ok('clearance.list').total, 2);
});

test('bebas pustaka: denda belum lunas menahan surat', () => {
  const s = seeded();
  s.ok('settings.update', { values: { dendaAktif: 'true', dendaPerHari: '500' } });
  const C = s.b.context;
  const pinjam = C.addDays_(C.todayLocal_(), -20);
  const r = s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk], tanggalPinjam: pinjam, jatuhTempo: C.addDays_(pinjam, 5) });
  s.ok('returns.process', { pinjamId: r.pinjaman.pinjamId, items: [{ detailId: r.detail[0].detailId, kondisiKembali: 'baik' }] });
  const cek = s.ok('clearance.check', { anggotaId: s.siswa.anggotaId });
  assert.equal(cek.bebas, false);
  assert.ok(cek.denda > 0);
  assert.match(cek.masalah[0], /denda/);
});

test('import anggota: pratinjau, normalisasi rombel Dapodik, perbarui yang ada, tolak baris salah', () => {
  const s = seeded();
  const rows = [
    { nisn: '0081234567', nomorInduk: '2231', nama: 'Andi Pratama Putra', kelas: 'VIII A' }, // cocok via NIS → diperbarui
    { nisn: '0081234568', nomorInduk: '2250', nama: 'Eka Saputri', kelas: 'Kelas 8-A' },     // baru
    { nisn: '123', nomorInduk: '2251', nama: 'NISN Salah', kelas: '8A' },                   // galat
    { nisn: '0081234569', nomorInduk: '2252', nama: 'Fajar', kelas: '9B' },                 // rombel tak dikenal
    { nisn: '0081234568', nomorInduk: '2253', nama: 'Dobel', kelas: '8A' },                 // duplikat baris
  ];
  const pre = s.ok('members.import', { rows, mode: 'preview', sumber: 'dapodik' });
  assert.equal(pre.baru, 1);
  assert.equal(pre.diperbarui, 1);
  assert.equal(pre.galat.length, 2);
  assert.deepEqual(pre.rombelTakDikenal, [{ rombel: '9B', jumlah: 1 }]);
  assert.equal(s.ok('members.list', { q: 'Eka' }).total, 0); // pratinjau tidak menulis
  assert.equal(s.err('members.import', { rows, mode: 'commit' }).code, 'VALIDATION');
  const done = s.ok('members.import', { rows, mode: 'commit', sumber: 'dapodik', kelasMap: { '9B': s.kelas.kelasId } });
  assert.equal(done.baru, 2);
  const eka = s.ok('members.list', { q: 'Eka' }).items[0];
  assert.equal(eka.kelasSnapshot, '8A');
  assert.equal(eka.sumberData, 'dapodik');
  const andi = s.ok('members.list', { q: '2231' }).items[0];
  assert.equal(andi.nama, 'Andi Pratama Putra');
  assert.equal(andi.nisn, '0081234567');
  // impor ulang → tidak ada perubahan
  const again = s.ok('members.import', { rows: rows.slice(0, 2), mode: 'preview' });
  assert.equal(again.sama, 2);
});

test('data label & kartu', () => {
  const s = seeded();
  const l = s.ok('labels.data', { bukuId: s.buku.bukuId });
  assert.equal(l.items.length, 3);
  assert.equal(l.items[0].klasifikasi, '899.221');
  assert.equal(l.items[0].pengarang3, 'HIR');
  const k = s.ok('labels.data', { jenis: 'kartu', kelasId: s.kelas.kelasId });
  assert.deepEqual(k.items.map((x) => x.nama), ['Andi Pratama']);
});
