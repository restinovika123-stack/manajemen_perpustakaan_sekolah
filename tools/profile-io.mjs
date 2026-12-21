// Alat ukur (bukan tes): jumlah panggilan ke Sheets per aksi umum.
// Jalankan: node tools/profile-io.mjs
import { seeded } from '../tests/helpers.mjs';
import { IO } from '../tests/gas-mock.mjs';

const s = seeded();
for (let i = 0; i < 40; i++) {
  s.ok('books.create', { judul: 'Buku ' + i, pengarang: 'P', penerbit: 'Q', tahunTerbit: 2020, nomorKlasifikasi: '800', kategoriId: s.kat.kategoriId, jenisKoleksiId: s.jenis.value, eksemplar: { jumlah: 3, tanggalPerolehan: '2026-01-12' } });
  s.ok('members.create', { nomorInduk: 'N' + i, nama: 'Siswa ' + i, jenisAnggota: 'siswa', kelasId: s.kelas.kelasId });
}
const free = s.ok('copies.list', { filters: { status: 'tersedia' } }).items.map((e) => e.nomorInduk);
const members = s.ok('members.list').items;
for (let i = 0; i < 10; i++) s.ok('loans.create', { anggotaId: members[i + 2].anggotaId, eksemplar: [free[i]] });

let k = 14;
const cases = [
  ['dashboard.summary', {}],
  ['books.list', {}],
  ['members.list', {}],
  ['loans.list', {}],
  ['loans.checkMember', () => ({ anggotaId: s.siswa.anggotaId })],
  ['copies.lookup', () => ({ code: free[k] })],
  ['loans.create', () => ({ anggotaId: members[++k].anggotaId, eksemplar: [free[k]] })],
  ['returns.lookup', () => ({ code: free[k] })],
  ['returns.process', () => ({ eksemplar: [free[k]] })],
  ['books.create', () => ({ judul: 'X' + k, pengarang: 'P', penerbit: 'Q', tahunTerbit: 2020, nomorKlasifikasi: '800', kategoriId: s.kat.kategoriId, jenisKoleksiId: s.jenis.value, eksemplar: { jumlah: 2, tanggalPerolehan: '2026-01-12' } })],
  ['members.update', () => ({ anggotaId: members[5].anggotaId, nama: 'Ubah ' + k })],
  ['visits.create', () => ({ anggotaId: members[3].anggotaId })],
];
const rows = [];
for (const [a, p] of cases) {
  IO.reset();
  const payload = typeof p === 'function' ? p() : p;
  const r = s.b.call(a, payload, s.token, 'prof-' + a + '-' + k);
  rows.push({ aksi: a, ok: r.ok ? 'ok' : r.error.message.slice(0, 40), baca: IO.read, tulis: IO.write, meta: IO.meta, prop: IO.prop, total: IO.read + IO.write + IO.meta + IO.prop });
}
console.table(rows);
