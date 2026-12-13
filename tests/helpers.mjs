// Helper tes bersama: sekolah tiruan yang sudah di-setup dan login sebagai admin.
import assert from 'node:assert/strict';
import { createBackend } from './gas-mock.mjs';

export const NEW_PW = 'Perpus2026baru';

export function school() {
  const b = createBackend();
  const { admin } = b.context.setupDatabase_();
  const login = b.call('auth.login', { username: 'admin', password: admin.tempPassword });
  b.call('auth.changePassword', { oldPassword: admin.tempPassword, newPassword: NEW_PW }, login.data.token);
  const token = login.data.token;
  let n = 0;
  /** Panggil aksi; gagal tes bila tidak ok (kecuali expectError). */
  const ok = (action, payload = {}) => {
    const r = b.call(action, payload, token, `req-${Date.now()}-${++n}`);
    assert.equal(r.ok, true, `${action}: ${JSON.stringify(r.error)}`);
    return r.data;
  };
  const err = (action, payload = {}) => {
    const r = b.call(action, payload, token, `req-${Date.now()}-${++n}`);
    assert.equal(r.ok, false, `${action} seharusnya gagal`);
    return r.error;
  };
  return { b, token, ok, err };
}

/** Data dasar: TP aktif, kelas 8A, kategori, buku dengan 3 eksemplar, anggota siswa & guru. */
export function seeded() {
  const s = school();
  const tp = s.ok('tahun.create', { nama: '2026/2027', tanggalMulai: '2026-07-13', tanggalSelesai: '2027-06-30' }).item;
  const kelas = s.ok('kelas.create', { tahunId: tp.tahunId, tingkat: '8', namaRombel: '8A', waliKelas: 'Dewi' }).item;
  const kat = s.ok('kategori.create', { kode: '800', nama: 'Fiksi' }).item;
  const jenis = s.ok('master.options').jenisKoleksi.find((j) => j.label === 'Fiksi');
  const buku = s.ok('books.create', {
    judul: 'Laskar Pelangi', pengarang: 'Andrea Hirata', penerbit: 'Bentang', tahunTerbit: 2005,
    nomorKlasifikasi: '899.221', kategoriId: kat.kategoriId, jenisKoleksiId: jenis.value,
    eksemplar: { jumlah: 3, tanggalPerolehan: '2026-01-12', sumberPerolehan: 'BOSP', hargaPerolehan: 89000, lokasiRak: 'A-03' },
  });
  const siswa = s.ok('members.create', { nomorInduk: '2231', nama: 'Andi Pratama', jenisAnggota: 'siswa', kelasId: kelas.kelasId }).item;
  const guru = s.ok('members.create', { nomorInduk: '1980', nama: 'Dewi Lestari', jenisAnggota: 'guru' }).item;
  return { ...s, tp, kelas, kat, jenis, buku: buku.buku, eks: buku.eksemplar, siswa, guru };
}
