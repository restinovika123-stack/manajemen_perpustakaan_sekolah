// Tahap 3–4: administrasi, berkas Drive, peringkat, standar, akreditasi, laporan periodik, arsip, backup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from './helpers.mjs';

const b64 = (s) => Buffer.from(s).toString('base64');
const pdf = (name = 'sertifikat.pdf') => ({ namaFile: name, mimeType: 'application/pdf', data: b64('%PDF-1.4 contoh') });

test('modul administrasi: CRUD, lampiran berkas privat, hapus', () => {
  const s = seeded();
  // program + kegiatan + dokumentasi
  const p = s.ok('programs.create', { nama: 'Gerakan Literasi Sekolah', periodeMulai: '2026-07-01', periodeSelesai: '2027-06-30', penanggungJawab: 'Bu Sari' }).item;
  assert.equal(p.status, 'rencana');
  assert.equal(s.err('programs.create', { nama: 'X', periodeMulai: '2026-07-01', periodeSelesai: '2026-01-01' }).details.field, 'periodeSelesai');
  const k = s.ok('activities.create', { programId: p.programId, nama: 'Membaca 15 menit', jenis: 'Membaca bersama', tanggal: '2026-08-04', jumlahPeserta: 120, status: 'terlaksana' }).item;
  const foto = { namaFile: 'foto.jpg', mimeType: 'image/jpeg', data: b64('JPEGDATA') };
  const d = s.ok('docs.upload', { refId: k.kegiatanId, berkas: foto, keterangan: 'Suasana kelas 8A' }).item;
  assert.equal(s.ok('docs.file', { dokumentasiId: d.dokumentasiId }).data, b64('JPEGDATA'));
  assert.equal(s.ok('activities.list', {}).items[0].jumlahDokumentasi, 1);
  assert.equal(s.ok('programs.list', {}).items[0].kegiatanTerlaksana, 1);
  // jenis berkas berbahaya ditolak
  assert.equal(s.err('docs.upload', { refId: k.kegiatanId, berkas: { namaFile: 'x.exe', mimeType: 'application/x-msdownload', data: b64('MZ') } }).details.field, 'berkas');
  // petugas + pelatihan dengan sertifikat
  const t = s.ok('staff.create', { nama: 'Sari Wulandari', jabatan: 'Kepala perpustakaan' }).item;
  const pl = s.ok('trainings.create', { tenagaId: t.tenagaId, namaPelatihan: 'Diklat Kepala Perpustakaan', tanggal: '2026-03-02', berkas: pdf() }).item;
  assert.ok(pl.sertifikatFileId);
  assert.equal(s.ok('trainings.file', { pelatihanId: pl.pelatihanId }).namaFile, 'sertifikat.pdf');
  assert.equal(s.ok('staff.list', {}).items[0].jumlahPelatihan, 1);
  assert.equal(s.err('staff.delete', { tenagaId: t.tenagaId }).code, 'CONFLICT');
  // ganti berkas → berkas lama dibuang ke sampah
  const upd = s.ok('trainings.update', { pelatihanId: pl.pelatihanId, berkas: pdf('baru.pdf') }).item;
  assert.notEqual(upd.sertifikatFileId, pl.sertifikatFileId);
  assert.equal(s.b.drive.files.get(pl.sertifikatFileId).trashed, true);
  // berkas Drive di luar folder aplikasi tidak bisa dibaca lewat API
  s.b.drive.files.set('LUAR', { id: 'LUAR', name: 'rahasia', mime: 'application/pdf', bytes: Buffer.from('x'), parents: new Set(['ROOT']) });
  s.ok('institutionDocs.create', { jenis: 'Lainnya', judul: 'Uji' });
  assert.equal(s.b.context.filesDownload_ ? (() => { try { s.b.context.ownFile_('LUAR'); return 'lolos'; } catch (e) { return e.code; } })() : '', 'FORBIDDEN');
  // dokumen kelembagaan: masa berlaku
  const C = s.b.context;
  s.ok('institutionDocs.create', { jenis: 'SK kepala/tenaga perpustakaan', judul: 'SK Kepala Perpustakaan', tanggal: '2025-07-01', berlakuSampai: C.addDays_(C.todayLocal_(), 20) });
  const dk = s.ok('institutionDocs.list', { q: 'SK Kepala' }).items[0];
  assert.equal(dk.masaBerlaku, 'segera_habis');
  // hapus kegiatan → dokumentasinya ikut terhapus
  s.ok('activities.delete', { kegiatanId: k.kegiatanId });
  assert.equal(s.ok('docs.list', {}).total, 0);
  assert.equal(s.ok('activities.list', {}).total, 0);
});

test('jurnal harian: usulan otomatis dari aktivitas, rekap bulanan', () => {
  const s = seeded();
  const C = s.b.context;
  const today = C.todayLocal_();
  s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk, s.eks[1].nomorInduk] });
  s.ok('visits.create', { code: '2231', tujuan: 'membaca' });
  const sug = s.ok('journal.suggest', { tanggal: today });
  const layanan = sug.items.find((x) => x.uraian === 'Melayani peminjaman buku');
  assert.equal(layanan.volume, 2);
  assert.ok(sug.items.find((x) => x.satuan === 'judul')); // buku dikatalogkan hari ini oleh admin
  s.ok('journal.create', { tanggal: today, kategori: 'layanan', uraian: layanan.uraian, volume: 2, satuan: 'buku', otomatis: true });
  assert.equal(s.ok('journal.suggest', { tanggal: today }).items.find((x) => x.uraian === layanan.uraian).sudahDicatat, true);
  s.ok('journal.create', { tanggal: today, kategori: 'administrasi', uraian: 'Menyusun laporan bulanan' });
  const rek = s.ok('journal.recap', { bulan: today.slice(0, 7) });
  assert.equal(rek.petugas[0].entri, 2);
  assert.equal(rek.petugas[0].hariTercatat, 1);
  assert.equal(rek.petugas[0].perKategori.find((k) => k.kategori === 'layanan').volume.buku, 2);
});

test('peringkat pembaca: per anggota, per kelas, inisial', () => {
  const s = seeded();
  const m2 = s.ok('members.create', { nomorInduk: '2232', nama: 'Bunga Citra Lestari', jenisAnggota: 'siswa', kelasId: s.kelas.kelasId }).item;
  s.ok('loans.create', { anggotaId: m2.anggotaId, eksemplar: [s.eks[0].nomorInduk, s.eks[1].nomorInduk] });
  s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[2].nomorInduk] });
  const today = s.b.context.todayLocal_();
  const r = s.ok('rankings.get', { dari: today.slice(0, 4) + '-01-01', sampai: today, tampil: 'inisial' });
  assert.deepEqual(r.items.map((x) => [x.peringkat, x.nama, x.jumlah]), [[1, 'B. C. L.', 2], [2, 'A. P.', 1]]);
  const kls = s.ok('rankings.get', { dari: today.slice(0, 4) + '-01-01', sampai: today, kelompok: 'kelas' });
  assert.equal(kls.items[0].nama, '8A');
  assert.equal(kls.items[0].jumlah, 3);
  assert.equal(kls.items[0].rataPerSiswa, 1.5);
});

test('cek standar & akreditasi: template, ambang, status, bukti', () => {
  const s = seeded();
  assert.equal(s.ok('standards.seed').ditambahkan, 10);
  assert.equal(s.ok('standards.seed').ditambahkan, 0); // tidak dobel
  let c = s.ok('standards.check');
  assert.equal(c.ringkasan.memenuhi, 0); // ambang belum diatur → tidak pernah diklaim memenuhi
  const kol1 = c.items.find((i) => i.kode === 'KOL-1');
  assert.equal(kol1.nilai, 1); // 1 judul / 1 siswa
  assert.equal(kol1.hasil, 'ambang_belum_diatur');
  s.ok('standards.update', { standarId: kol1.standarId, ambang: 3 });
  const luas = c.items.find((i) => i.kode === 'SAR-1');
  assert.equal(luas.hasil, 'data_belum_lengkap');
  s.ok('standards.update', { standarId: luas.standarId, nilaiManual: '84', ambang: 56 });
  c = s.ok('standards.check');
  assert.equal(c.items.find((i) => i.kode === 'KOL-1').hasil, 'belum_memenuhi');
  assert.equal(c.items.find((i) => i.kode === 'SAR-1').hasil, 'memenuhi');

  assert.ok(s.ok('accreditation.seed').ditambahkan > 20);
  let a = s.ok('accreditation.summary');
  assert.equal(a.lengkap, 0);
  const ind = a.komponen[0].indikator[0];
  s.ok('accEvidence.create', { indikatorId: ind.indikatorId, jenisBukti: 'laporan', referensi: 'Laporan Inventaris 2026' });
  s.ok('accEvidence.create', { indikatorId: ind.indikatorId, jenisBukti: 'file', berkas: pdf('daftar-buku.pdf') });
  a = s.ok('accreditation.summary');
  assert.equal(a.lengkap, 1);
  assert.equal(a.komponen[0].indikator[0].bukti.length, 2);
  assert.equal(s.err('accIndicators.delete', { indikatorId: ind.indikatorId }).code, 'CONFLICT');
});

test('laporan kegiatan, pengelolaan, periodik, IPLM, dan arsip snapshot', () => {
  const s = seeded();
  const C = s.b.context;
  const today = C.todayLocal_();
  s.ok('activities.create', { nama: 'Lomba resensi', jenis: 'Lomba literasi', tanggal: today, jumlahPeserta: 40, status: 'terlaksana' });
  s.ok('activities.create', { nama: 'Bedah buku', jenis: 'Bedah buku', tanggal: today, status: 'rencana' });
  s.ok('loans.create', { anggotaId: s.siswa.anggotaId, eksemplar: [s.eks[0].nomorInduk] });
  const act = s.ok('reports.activities', { dari: today.slice(0, 8) + '01', sampai: today });
  assert.equal(act.ringkasan.terlaksana, 1);
  assert.equal(act.ringkasan.peserta, 40);
  assert.equal(act.pemanfaatan.at(-1).peminjaman, 1);

  s.ok('staff.create', { nama: 'Sari', jabatan: 'Kepala perpustakaan' });
  s.ok('facilities.create', { nama: 'Rak buku besi', kategori: 'Perabot', jumlah: 12 });
  const man = s.ok('reports.management', { dari: today.slice(0, 4) + '-01-01', sampai: today });
  assert.equal(man.petugas.length, 1);
  assert.equal(man.sarpras[0].jumlah, 12);

  const per = s.ok('reports.periodic', { jenis: 'bulanan', bulan: today.slice(0, 7) });
  assert.equal(per.koleksi.eksemplarAkhir, 3);
  assert.equal(per.sirkulasi.eksemplarDipinjam, 1);
  assert.equal(per.kegiatan.daftar.length, 1);
  const thn = s.ok('reports.periodic', { jenis: 'tahunan', tahun: '2026' });
  assert.equal(thn.koleksi.eksemplarAwal, 0);
  assert.equal(thn.koleksi.masuk, 3);
  assert.equal(s.ok('reports.periodic', { jenis: 'semester', tahun: '2026', semester: '2' }).dari, '2027-01-01');

  const iplm = s.ok('reports.iplm', { dari: today.slice(0, 4) + '-01-01', sampai: today });
  assert.equal(iplm.fields.find((f) => f.key === 'eksemplar').nilai, 3);
  assert.equal(iplm.fields.find((f) => f.key === 'tenagaTotal').nilai, 1);

  // arsip: nomor dokumen otomatis, isi tidak berubah walau data berubah
  s.ok('settings.update', { values: { cetakNomorDokumen: 'true', cetakFormatNomor: '{no}/PERPUS/{tahun}' } });
  assert.equal(s.ok('archive.next').nomor, `001/PERPUS/${today.slice(0, 4)}`);
  const ar = s.ok('archive.create', { jenisLaporan: 'bulanan', judul: 'Laporan Bulanan', periodeMulai: per.dari, periodeSelesai: per.sampai, html: '<div>Nomor {{NOMOR_DOKUMEN}} · 3 eksemplar</div>' });
  assert.equal(ar.nomor, `001/PERPUS/${today.slice(0, 4)}`);
  s.ok('books.create', { judul: 'Bumi', pengarang: 'Tere Liye', penerbit: 'GPU', tahunTerbit: 2014, kategoriId: s.kat.kategoriId, jenisKoleksiId: s.jenis.value, eksemplar: { jumlah: 2, tanggalPerolehan: today } });
  const got = s.ok('archive.get', { arsipId: ar.item.arsipId }).item;
  assert.equal(got.html, `<div>Nomor 001/PERPUS/${today.slice(0, 4)} · 3 eksemplar</div>`);
  assert.equal(s.ok('archive.list', {}).items[0].nomorDokumen, ar.nomor);
  assert.equal(s.err('settings.update', { values: { cetakFormatNomor: 'PERPUS' } }).details.field, 'cetakFormatNomor');
});

test('backup: buat + uji, pemulihan dengan backup pengaman, jadwal mingguan', () => {
  const s = seeded();
  const bk = s.ok('backup.create').item;
  assert.equal(bk.status, 'berhasil');
  assert.match(bk.keterangan, /terverifikasi/);
  // data berubah setelah backup
  s.ok('members.create', { nomorInduk: '9999', nama: 'Anggota Baru', jenisAnggota: 'guru' });
  assert.equal(s.ok('members.list', { pageSize: 100 }).total, 3);
  assert.equal(s.err('backup.restore', { backupId: bk.backupId, konfirmasi: 'ya' }).details.field, 'konfirmasi');
  const r = s.ok('backup.restore', { backupId: bk.backupId, konfirmasi: 'PULIHKAN' });
  assert.equal(r.pengaman.status, 'berhasil');
  assert.equal(s.ok('members.list', { pageSize: 100 }).total, 2); // kembali ke kondisi backup
  // akun & sesi tidak ikut dipulihkan: admin tetap login
  assert.ok(s.ok('backup.list', {}).total >= 2);
  assert.equal(s.ok('backup.verify', { backupId: bk.backupId }).ok, true);
  assert.equal(s.ok('backup.schedule', { aktif: true }).terjadwal, true);
  assert.equal(s.b.triggers.filter((t) => t.getHandlerFunction() === 'backupTerjadwal').length, 1);
  s.ok('backup.schedule', { aktif: true });
  assert.equal(s.b.triggers.filter((t) => t.getHandlerFunction() === 'backupTerjadwal').length, 1); // tidak dobel
  assert.equal(s.ok('backup.list', {}).terjadwal, true);
  s.b.context.backupTerjadwal();
  assert.match(s.ok('backup.list', {}).items[0].keterangan, /^otomatis/);
});
