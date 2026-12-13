// Tahap 1A: data master, buku & eksemplar, anggota, ringkasan dashboard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { school, seeded } from './helpers.mjs';

test('kategori: kode unik, update, daftar dengan jumlah judul', () => {
  const s = school();
  const k = s.ok('kategori.create', { kode: '500', nama: 'Sains' }).item;
  assert.equal(s.err('kategori.create', { kode: '500', nama: 'Lain' }).code, 'CONFLICT');
  assert.equal(s.err('kategori.create', { nama: 'Tanpa kode' }).details.field, 'kode');
  s.ok('kategori.update', { kategoriId: k.kategoriId, nama: 'Ilmu Pengetahuan Alam' });
  const list = s.ok('kategori.list');
  assert.equal(list.total, 1);
  assert.equal(list.items[0].nama, 'Ilmu Pengetahuan Alam');
  assert.equal(list.items[0].jumlahJudul, 0);
});

test('tahun pelajaran: format, TP pertama otomatis aktif, ganti TP aktif', () => {
  const s = school();
  assert.equal(s.err('tahun.create', { nama: '2026-2027' }).code, 'VALIDATION');
  assert.equal(s.err('tahun.create', { nama: '2026/2028' }).code, 'VALIDATION');
  const a = s.ok('tahun.create', { nama: '2026/2027' }).item;
  const b = s.ok('tahun.create', { nama: '2027/2028' }).item;
  assert.equal(a.isAktif, true);
  assert.equal(b.isAktif, false);
  assert.equal(s.ok('settings.get').settings.tahunPelajaranAktif, a.tahunId);
  s.ok('tahun.setActive', { tahunId: b.tahunId });
  const list = s.ok('tahun.list').items;
  assert.deepEqual(list.filter((t) => t.isAktif).map((t) => t.nama), ['2027/2028']);
  assert.equal(s.ok('master.options').tahunAktif, b.tahunId);
});

test('kelas: unik per tahun pelajaran, default daftar = TP aktif', () => {
  const s = school();
  const a = s.ok('tahun.create', { nama: '2026/2027' }).item;
  const b = s.ok('tahun.create', { nama: '2027/2028' }).item;
  s.ok('kelas.create', { tahunId: a.tahunId, tingkat: '7', namaRombel: '7A' });
  assert.equal(s.err('kelas.create', { tahunId: a.tahunId, tingkat: '7', namaRombel: '7a' }).code, 'CONFLICT');
  s.ok('kelas.create', { tahunId: b.tahunId, tingkat: '7', namaRombel: '7A' });
  assert.equal(s.ok('kelas.list').total, 1, 'hanya TP aktif');
  assert.equal(s.ok('kelas.list', { filters: { tahunId: b.tahunId } }).total, 1);
});

test('buku: validasi, nomor panggil otomatis, eksemplar awal bernomor induk berurutan', () => {
  const s = seeded();
  assert.equal(s.buku.nomorPanggil, '899.221 HIR l');
  assert.deepEqual(s.eks.map((e) => e.nomorInduk), ['0001/PUS/2026', '0002/PUS/2026', '0003/PUS/2026']);
  assert.ok(s.eks.every((e) => e.status === 'tersedia' && e.kondisi === 'baik' && e.hargaPerolehan === 89000));
  const more = s.ok('copies.create', { bukuId: s.buku.bukuId, jumlah: 2, tanggalPerolehan: '2027-02-01' }).items;
  assert.deepEqual(more.map((e) => e.nomorInduk), ['0004/PUS/2027', '0005/PUS/2027']);
  const e = s.err('books.create', { judul: 'X', pengarang: 'Y', penerbit: 'Z', tahunTerbit: 1500, kategoriId: s.kat.kategoriId, jenisKoleksiId: s.jenis.value });
  assert.equal(e.details.field, 'tahunTerbit');
  assert.equal(s.err('books.create', { judul: 'X', pengarang: 'Y', penerbit: 'Z', tahunTerbit: 2020, kategoriId: 'KAT-tidakada', jenisKoleksiId: s.jenis.value }).code, 'NOT_FOUND');
});

test('buku: deteksi duplikat (judul+pengarang / ISBN) dapat dikonfirmasi', () => {
  const s = seeded();
  const base = { judul: 'laskar  pelangi', pengarang: 'Andrea Hirata', penerbit: 'Bentang', tahunTerbit: 2008, kategoriId: s.kat.kategoriId, jenisKoleksiId: s.jenis.value };
  const dup = s.err('books.create', base);
  assert.equal(dup.code, 'CONFLICT');
  assert.equal(dup.details.duplicates[0].bukuId, s.buku.bukuId);
  const ok = s.ok('books.create', { ...base, edisi: 'Cet. 25', confirmDuplicate: true });
  assert.ok(ok.buku.bukuId);
});

test('daftar buku menghitung eksemplar dari status; arsip ditolak bila ada yang dipinjam', () => {
  const s = seeded();
  s.ok('copies.update', { eksemplarId: s.eks[2].eksemplarId, status: 'rusak', kondisi: 'rusak_berat', alasan: 'Basah' });
  const item = s.ok('books.list', { q: 'laskar' }).items[0];
  assert.equal(item.eksTotal, 3);
  assert.equal(item.eksTersedia, 2);
  assert.equal(item.kategoriNama, 'Fiksi');
  // simulasikan dipinjam
  const t = s.b.context.Table_('EKSEMPLAR');
  const row = t.findOne('eksemplarId', s.eks[0].eksemplarId);
  t.update(row._row, { status: 'dipinjam' });
  assert.equal(s.err('books.setStatus', { bukuId: s.buku.bukuId, status: 'arsip' }).code, 'CONFLICT');
  t.update(row._row, { status: 'tersedia' });
  s.ok('books.setStatus', { bukuId: s.buku.bukuId, status: 'arsip' });
  assert.equal(s.ok('books.list').total, 0);
  assert.equal(s.ok('books.list', { filters: { status: 'semua' } }).total, 1);
});

test('eksemplar: perubahan kondisi wajib beralasan dan tercatat di riwayat; status dipinjam tidak bisa diubah manual', () => {
  const s = seeded();
  const id = s.eks[1].eksemplarId;
  assert.equal(s.err('copies.update', { eksemplarId: id, kondisi: 'rusak_ringan' }).details.field, 'alasan');
  assert.equal(s.err('copies.update', { eksemplarId: id, status: 'dipinjam', alasan: 'x' }).code, 'VALIDATION');
  s.ok('copies.update', { eksemplarId: id, kondisi: 'rusak_ringan', alasan: 'Sampul sobek', lokasiRak: 'A-04' });
  const detail = s.ok('books.get', { bukuId: s.buku.bukuId });
  assert.equal(detail.riwayat.length, 1);
  assert.equal(detail.riwayat[0].kondisiBaru, 'rusak_ringan');
  assert.equal(detail.riwayat[0].nomorInduk, '0002/PUS/2026');
  assert.equal(s.ok('copies.list', { q: 'A-04' }).total, 1);
  // pindai dengan barcode
  const code = s.eks[0].kodeBarcode;
  assert.equal(s.b.context.findCopyByCode_(code).eksemplarId, s.eks[0].eksemplarId);
  assert.equal(s.b.context.findCopyByCode_('0001/PUS/2026').eksemplarId, s.eks[0].eksemplarId);
});

test('anggota: nomor induk unik, siswa wajib kelas, snapshot kelas, status keluar', () => {
  const s = seeded();
  assert.equal(s.siswa.kelasSnapshot, '8A');
  assert.equal(s.guru.kelasSnapshot, 'Guru');
  assert.equal(s.err('members.create', { nomorInduk: '2231', nama: 'Lain', jenisAnggota: 'guru' }).code, 'CONFLICT');
  assert.equal(s.err('members.create', { nomorInduk: '3000', nama: 'Tanpa kelas', jenisAnggota: 'siswa' }).details.field, 'kelasId');
  const upd = s.ok('members.update', { anggotaId: s.siswa.anggotaId, status: 'lulus' }).item;
  assert.ok(upd.tanggalKeluar);
  assert.equal(s.ok('members.list').total, 1, 'default hanya aktif');
  assert.equal(s.ok('members.list', { filters: { status: 'semua' } }).total, 2);
  assert.equal(s.ok('members.list', { q: 'dewi' }).items[0].pinjamanAktif, 0);
});

test('dashboard.summary menghitung koleksi dan anggota', () => {
  const s = seeded();
  const d = s.ok('dashboard.summary');
  assert.equal(d.judul, 1);
  assert.equal(d.eksemplar, 3);
  assert.equal(d.tersedia, 3);
  assert.equal(d.anggotaAktif, 2);
  assert.equal(d.kondisi.baik, 3);
});

test('paginasi daftar', () => {
  const s = seeded();
  s.ok('copies.create', { bukuId: s.buku.bukuId, jumlah: 30, tanggalPerolehan: '2026-03-01' });
  const p2 = s.ok('copies.list', { page: 2, pageSize: 20 });
  assert.equal(p2.total, 33);
  assert.equal(p2.items.length, 13);
  assert.equal(p2.items[0].nomorInduk, '0021/PUS/2026');
});
