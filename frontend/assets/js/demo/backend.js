// Backend demo: menjalankan kode backend sekolah yang asli (gas-bundle.js) di browser,
// dengan data dummy yang tersimpan di localStorage perangkat ini saja.
// Dipakai hanya bila aplikasi dibuka lewat /demo (lihat api.js).
import { createGasEnv } from './gas-env.js';
import { loadGas } from './gas-bundle.js';

export const DEMO_USERNAME = 'admin';
export const DEMO_PASSWORD = 'demo1234';
const STORE_KEY = 'psdemo.db';
const SEED_VERSION = 'seed-4'; // naikkan bila data contoh berubah: data demo lama di browser dibuat ulang
const LATENCY_MS = 350; // meniru waktu respons server agar indikator "Menyimpan…" terasa nyata

let env = null;
let gas = null;

function boot() {
  if (gas) return;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch { saved = null; }
  env = createGasEnv(saved && saved.ss ? saved : null);
  gas = loadGas(env.globals);
  gas.APP.LICENSE_SERVER_URL = ''; // demo tidak memeriksa lisensi
  const want = gas.APP.VERSION + '/' + gas.APP.SCHEMA_VERSION + '/' + SEED_VERSION;
  if (!saved || saved.version !== want) {
    env = createGasEnv(null);
    gas = loadGas(env.globals);
    gas.APP.LICENSE_SERVER_URL = '';
    seed(gas);
  }
  persist(true);
}

function persist(force) {
  if (!force && !env.isDirty()) return;
  try {
    const state = env.exportState();
    state.version = gas.APP.VERSION + '/' + gas.APP.SCHEMA_VERSION + '/' + SEED_VERSION;
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch { /* penyimpanan penuh/diblokir: demo tetap jalan selama tab terbuka */ }
}

function post(body) {
  return JSON.parse(gas.doPost({ postData: { contents: body, type: 'text/plain' } }).getContent());
}

/** Kirim permintaan seperti ke Web App; mengembalikan objek JSON respons. */
export async function demoCall(bodyString) {
  boot();
  await new Promise((r) => setTimeout(r, LATENCY_MS));
  const res = post(bodyString);
  persist(false);
  return res;
}

/** Hapus semua data demo; data contoh dibuat ulang pada permintaan berikutnya. */
export function resetDemo() {
  try { localStorage.removeItem(STORE_KEY); } catch { /* abaikan */ }
  env = null;
  gas = null;
}

// ---------------------------------------------------------------------------
// Data contoh
// ---------------------------------------------------------------------------
function seed(g) {
  const setup = g.setupDatabase_();
  // Password admin demo tetap (tanpa wajib ganti password).
  const login = JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ action: 'auth.login', payload: { username: DEMO_USERNAME, password: setup.admin.tempPassword } }) } }).getContent());
  const token = login.data.token;
  g.doPost({ postData: { contents: JSON.stringify({ action: 'auth.changePassword', token, payload: { oldPassword: setup.admin.tempPassword, newPassword: DEMO_PASSWORD } }) } });
  g.doPost({ postData: { contents: JSON.stringify({ action: 'auth.logout', token }) } });

  const ctx = { user: g.Table_('USERS').all()[0], requestId: '' };
  const safe = (fn) => { try { return fn(); } catch (e) { console.warn('[demo] data contoh dilewati:', e.message); return null; } };

  g.writeSettings_({
    namaSekolah: 'SD Negeri 1 Harapan Bangsa (Demo)', npsn: '20100001', jenjang: 'SD',
    alamat: 'Jl. Pendidikan No. 1', kabupatenKota: 'Kota Contoh', provinsi: 'Jawa Tengah',
    kepalaSekolah: 'Drs. Ahmad Fauzi', nipKepalaSekolah: '197003121995121001', namaPerpustakaan: 'Perpustakaan Cahaya Ilmu', kepalaPerpustakaan: 'Sri Wahyuni, S.Pd.', nipKepalaPerpustakaan: '198505172010012014', dendaAktif: 'true', dendaPerHari: '500', cetakNomorDokumen: 'true',
  }, 'demo');

  const today = g.todayLocal_();
  const tp = g.tahunCreate_({ nama: '2026/2027', tanggalMulai: '2026-07-13', tanggalSelesai: '2027-06-30' }, ctx).item;
  const kelas = ['4A', '4B', '5A', '6A'].map((n) => g.kelasCreate_({ tahunId: tp.tahunId, tingkat: n[0], namaRombel: n, waliKelas: 'Wali ' + n }, ctx).item);

  const opts = g.masterOptions_();
  const JENIS = { Fiksi: 'Fiksi', Referensi: 'Referensi', Nonfiksi: 'Buku pengayaan / nonteks', Teks: 'Buku teks pelajaran', Mulok: 'Muatan lokal' };
  const jenisBy = (label) => (opts.jenisKoleksi.find((j) => j.label === (JENIS[label] || label)) || opts.jenisKoleksi[0]).value;
  const kat = {
    fiksi: g.kategoriCreate_({ kode: '800', nama: 'Kesusastraan' }, ctx).item.kategoriId,
    ipa: g.kategoriCreate_({ kode: '500', nama: 'Ilmu Murni (IPA & Matematika)' }, ctx).item.kategoriId,
    sosial: g.kategoriCreate_({ kode: '300', nama: 'Ilmu Sosial' }, ctx).item.kategoriId,
    bahasa: g.kategoriCreate_({ kode: '400', nama: 'Bahasa' }, ctx).item.kategoriId,
    umum: g.kategoriCreate_({ kode: '000', nama: 'Karya Umum' }, ctx).item.kategoriId,
  };
  const buku = [
    ['Petualangan Si Kancil', 'Tim Cerita Rakyat', 'Pustaka Anak', 2021, '899.221', 'fiksi', 'Fiksi', 5],
    ['Laskar Pelangi', 'Andrea Hirata', 'Bentang Pustaka', 2005, '899.221', 'fiksi', 'Fiksi', 4],
    ['Cerita Rakyat Nusantara', 'Ani Lestari', 'Gramedia', 2019, '398.2', 'fiksi', 'Fiksi', 4],
    ['Si Juki: Petualangan Sekolah', 'Faza Meonk', 'Bukune', 2020, '741.5', 'fiksi', 'Fiksi', 3],
    ['Ensiklopedia Hewan Indonesia', 'Budi Santoso', 'Erlangga', 2018, '590.3', 'ipa', 'Referensi', 2],
    ['IPA Asyik untuk SD', 'Rina Kusuma', 'Yudhistira', 2022, '500', 'ipa', 'Nonfiksi', 5],
    ['Matematika Itu Mudah', 'Dedi Kurniawan', 'Erlangga', 2021, '510', 'ipa', 'Nonfiksi', 5],
    ['Tata Surya Kita', 'Lina Marlina', 'Tiga Serangkai', 2020, '523.2', 'ipa', 'Nonfiksi', 3],
    ['Mengenal Pahlawan Nasional', 'Hendra Gunawan', 'Balai Pustaka', 2017, '920.0598', 'sosial', 'Nonfiksi', 3],
    ['Peta dan Budaya Indonesia', 'Siti Rahma', 'Intan Pariwara', 2019, '915.98', 'sosial', 'Nonfiksi', 3],
    ['Kamus Bergambar Bahasa Inggris', 'Tim Kamus', 'Gramedia', 2020, '423', 'bahasa', 'Referensi', 2],
    ['Pintar Membaca dan Menulis', 'Yuni Astuti', 'Erlangga', 2022, '372.4', 'bahasa', 'Nonfiksi', 4],
    ['Kamus Besar Bahasa Indonesia Saku', 'Tim Penyusun', 'Balai Pustaka', 2021, '499.221 3', 'bahasa', 'Referensi', 2],
    ['Atlas Indonesia dan Dunia', 'Tim Kartografi', 'Intan Pariwara', 2023, '912', 'sosial', 'Referensi', 2],
    ['Dongeng Pengantar Tidur', 'Nia Kurnia', 'Pustaka Anak', 2022, '899.221 3', 'fiksi', 'Fiksi', 3],
    ['Kebun Sayur di Sekolahku', 'Ratna Sari', 'Bhuana Ilmu', 2023, '635', 'ipa', 'Nonfiksi', 3],
    ['Permainan Tradisional Jawa Tengah', 'Guru SDN 1 Harapan Bangsa', 'Terbitan Sekolah', 2025, '796.1', 'sosial', 'Mulok', 2],
    ['Bahasa Indonesia: Lihat Sekitar (Buku Siswa Kelas IV)', 'Kemendikbudristek', 'Pusat Perbukuan', 2022, '499.221', 'bahasa', 'Teks', 8],
    ['Matematika untuk SD Kelas IV (Buku Siswa)', 'Kemendikbudristek', 'Pusat Perbukuan', 2022, '510', 'ipa', 'Teks', 8],
  ];
  const copies = [];
  const bukuIds = [];
  buku.forEach(([judul, pengarang, penerbit, tahun, klas, k, jenis, n]) => {
    const r = safe(() => g.booksCreate_({
      judul, pengarang, penerbit, tahunTerbit: tahun, nomorKlasifikasi: klas, kategoriId: kat[k], jenisKoleksiId: jenisBy(jenis), bahasa: judul.indexOf('Bahasa Inggris') >= 0 ? 'Indonesia–Inggris' : 'Indonesia',
      jenjangPembaca: jenis === 'Teks' ? 'Kelas IV' : jenis === 'Referensi' ? 'Semua jenjang' : tahun % 2 ? 'Kelas rendah (1–3)' : 'Kelas tinggi (4–6)',
      eksemplar: { jumlah: n, tanggalPerolehan: '2026-01-12', sumberPerolehan: 'BOSP', hargaPerolehan: 45000 + n * 5000, lokasiRak: 'Rak ' + k.toUpperCase() },
    }, ctx));
    if (r) { copies.push(r.eksemplar.slice()); bukuIds.push(r.buku.bukuId); }
  });

  const nama = ['Andi Pratama', 'Siti Aminah', 'Budi Hartono', 'Citra Dewi', 'Dimas Saputra', 'Eka Putri', 'Fajar Nugroho', 'Gita Ayu',
    'Hana Salsabila', 'Irfan Maulana', 'Joko Susilo', 'Kirana Larasati', 'Lutfi Hakim', 'Maya Sari', 'Nanda Prasetyo', 'Olivia Putri'];
  const members = nama.map((n, i) => safe(() => g.membersCreate_({
    nomorInduk: String(2401 + i), nama: n, jenisAnggota: 'siswa', kelasId: kelas[i % kelas.length].kelasId, jenisKelamin: i % 2 ? 'P' : 'L',
  }, ctx).item)).filter(Boolean);
  ['Ibu Sari Wulandari', 'Bapak Rudi Hermawan'].forEach((n, i) => {
    const m = safe(() => g.membersCreate_({ nomorInduk: '19800' + (i + 1), nama: n, jenisAnggota: 'guru' }, ctx).item);
    if (m) members.push(m);
  });

  const admin = ctx.user;
  const day = (n) => g.addDays_(today, -n);
  const wd = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay();
  // Hari layanan: Senin–Jumat, di luar libur kenaikan kelas (20 Juni – 12 Juli).
  const schoolDay = (iso) => wd(iso) !== 0 && wd(iso) !== 6 && !(iso.slice(5) >= '06-20' && iso.slice(5) <= '07-12');
  const HIST = 330; // riwayat ±11 bulan agar laporan semester punya pembanding periode sebelumnya
  const tpLalu = safe(() => g.tahunCreate_({ nama: '2025/2026', tanggalMulai: '2025-07-14', tanggalSelesai: '2026-06-30' }, ctx).item);
  let seedN = 7;
  const rnd = () => { seedN = (seedN * 1103515245 + 12345) % 2147483648; return seedN / 2147483648; };
  const pickOne = (arr) => arr[Math.floor(rnd() * arr.length)];
  const iso = (tgl, jam) => new Date(`${tgl}T${jam}:00+07:00`).toISOString();
  const audit = (tgl) => ({ createdAt: iso(tgl, '07:30'), createdBy: admin.userId, updatedAt: iso(tgl, '07:30'), updatedBy: admin.userId });
  const A = (name, payload) => safe(() => g.adminCreate_(name, payload, ctx).item);
  const TEKS = [17, 18];

  // ------------------------------------------------------------ Peminjaman ±5 bulan
  // Setiap eksemplar dicatat kapan bebas lagi, agar tidak ada eksemplar yang dipinjam dua kali bersamaan.
  const pool = [];
  copies.forEach((list, b) => { if (TEKS.indexOf(b) < 0) list.forEach((e, k) => { if (!(b === 6 && k === 0)) pool.push({ b, e, freeAt: Infinity }); }); });
  const siswa = members.filter((m) => m.jenisAnggota === 'siswa');
  const forced = { 21: 'overdue', 17: 'overdue', 13: 'overdue', 26: 'rusak_berat', 40: 'rusak_ringan', 55: 'late' };
  const openLoans = [];
  for (let ago = HIST; ago >= 0; ago--) {
    const tgl = day(ago);
    if (!schoolDay(tgl)) continue;
    const n = forced[ago] ? 1 : rnd() < 0.62 ? 1 : 0;
    for (let x = 0; x < n + (rnd() < 0.2 ? 1 : 0); x++) {
      const free = pool.filter((c) => c.freeAt > ago);
      if (!free.length) break;
      const want = rnd() < 0.3 ? 2 : 1;
      const chosen = [];
      for (let w = 0; w < want && free.length; w++) chosen.push(free.splice(Math.floor(rnd() * free.length), 1)[0]);
      const anggota = rnd() < 0.12 ? members[members.length - 1 - Math.floor(rnd() * 2)] : pickOne(siswa);
      const r = safe(() => g.loansCreate_({ anggotaId: anggota.anggotaId, eksemplar: chosen.map((c) => c.e.nomorInduk), tanggalPinjam: tgl }, ctx));
      if (!r) continue;
      const mode = x === 0 ? forced[ago] : undefined;
      let delay = mode === 'late' ? 12 : rnd() < 0.15 ? 9 + Math.floor(rnd() * 5) : 2 + Math.floor(rnd() * 5);
      if (mode === 'overdue' || ago - delay < 0 || (ago <= 6 && rnd() < 0.6)) { openLoans.push(r); chosen.forEach((c) => { c.freeAt = -1; }); continue; }
      const back = day(ago - delay);
      const kondisi = mode === 'rusak_berat' || mode === 'rusak_ringan' ? mode : 'baik';
      safe(() => g.returnsProcess_({ pinjamId: r.pinjaman.pinjamId, tanggalKembali: back, items: r.detail.map((d) => ({ detailId: d.detailId, kondisiKembali: kondisi })) }, ctx));
      chosen.forEach((c) => { c.freeAt = kondisi === 'rusak_berat' ? -1 : ago - delay; });
    }
  }
  // Sebagian denda sudah dibayar, sisanya masih tertunggak.
  const fines = (safe(() => g.finesList_({}).items) || []);
  if (fines.length > 1) safe(() => g.finesSettle_({ detailIds: fines.slice(0, Math.max(0, fines.length - 4)).map((f) => f.detailId), cara: 'lunas' }, ctx));
  // Satu buku dilaporkan hilang oleh peminjam.
  const lostLoan = openLoans.find((r) => r.pinjaman.tanggalPinjam <= day(14));
  if (lostLoan) safe(() => g.lossesCreate_({ detailId: lostLoan.detail[0].detailId, jenis: 'hilang', catatan: 'Buku tertinggal di angkutan umum' }, ctx));

  // ------------------------------------------------------------ Kunjungan, buku tamu, baca di tempat (riwayat)
  const tujuan = g.TUJUAN_KUNJUNGAN;
  const visitRows = [];
  const bacaRows = [];
  const allCopies = [].concat(...copies);
  for (let ago = HIST; ago >= 1; ago--) {
    const tgl = day(ago);
    if (!schoolDay(tgl)) continue;
    const n = 2 + Math.floor(rnd() * 5) + (ago < 150 ? 2 : 0);
    for (let k = 0; k < n; k++) {
      const m = pickOne(members);
      visitRows.push(Object.assign({ kunjunganId: g.newId_('KJ'), anggotaId: m.anggotaId, namaSnapshot: m.nama, kelasSnapshot: m.kelasSnapshot || '', jenisAnggotaSnapshot: m.jenisAnggota,
        tahunId: tgl < tp.tanggalMulai && tpLalu ? tpLalu.tahunId : tp.tahunId, tanggal: tgl, waktuKunjungan: iso(tgl, `${String(7 + Math.floor(rnd() * 6)).padStart(2, '0')}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}`), tujuan: pickOne(tujuan), catatan: '' }, audit(tgl)));
    }
    if (rnd() < 0.5) {
      const e = pickOne(allCopies);
      bacaRows.push({ bacaId: g.newId_('BC'), tanggal: tgl, waktu: iso(tgl, '09:15'), eksemplarId: e.eksemplarId, bukuId: e.bukuId, judulSnapshot: (buku[bukuIds.indexOf(e.bukuId)] || [''])[0], anggotaId: '', createdAt: iso(tgl, '09:15'), createdBy: admin.userId });
    }
  }
  safe(() => g.Table_('KUNJUNGAN').insertMany(visitRows));
  safe(() => g.Table_('BACA_DI_TEMPAT').insertMany(bacaRows));
  const tamu = [[95, 'Drs. Suparno', 'Dinas Pendidikan Kota Contoh', 'Monitoring perpustakaan sekolah'], [70, 'Ibu Marni', 'Orang tua siswa', 'Mengembalikan buku milik anak'],
    [52, 'Tim Pustakawan Kota', 'Perpustakaan Daerah Kota Contoh', 'Koordinasi layanan perpustakaan keliling'], [33, 'Bapak Hendro', 'Komite Sekolah', 'Menyerahkan hibah buku cerita'],
    [18, 'Rombongan SD Negeri 3 Contoh', 'SD Negeri 3 Contoh', 'Studi banding pojok baca'], [6, 'Ibu Laras', 'Penerbit Pustaka Anak', 'Penawaran katalog buku pengayaan']];
  safe(() => g.Table_('BUKU_TAMU').insertMany(tamu.map(([ago, nama, instansi, keperluan]) => Object.assign({ tamuId: g.newId_('TM'), tanggal: day(ago), waktu: iso(day(ago), '10:00'), nama, instansi, keperluan, catatan: '' }, audit(day(ago))))));
  // Hari ini.
  members.slice(0, 9).forEach((m, i) => safe(() => g.visitsCreate_({ anggotaId: m.anggotaId, tujuan: tujuan[i % tujuan.length], paksa: true }, ctx)));
  safe(() => g.guestsCreate_({ nama: 'Pengawas Sekolah', instansi: 'Dinas Pendidikan', keperluan: 'Supervisi perpustakaan' }, ctx));
  [copies[4][0], copies[11][0]].forEach((e) => e && safe(() => g.inLibraryUseCreate_({ code: e.nomorInduk }, ctx)));

  // ------------------------------------------------------------ Buku paket, pinjam ke kelas, bebas pustaka
  safe(() => g.textbooksDistribute_({ kelasId: kelas[0].kelasId, bukuIds: [bukuIds[17], bukuIds[18]], penanggungJawab: 'Wali 4A' }, ctx));
  const kelasCopies = pool.filter((c) => c.freeAt === Infinity && (c.b === 6 || c.b === 15)).slice(0, 2).map((c) => c.e.nomorInduk);
  if (copies[6][0]) kelasCopies.unshift(copies[6][0].nomorInduk);
  safe(() => g.classLoansCreate_({ kelasId: kelas[2].kelasId, penanggungJawab: 'Wali 5A', tujuan: 'Pojok baca kelas', eksemplar: kelasCopies, jatuhTempo: g.addDays_(today, 14) }, ctx));
  let issued = 0;
  members.slice().reverse().forEach((m) => {
    if (issued >= 2 || m.jenisAnggota !== 'siswa') return;
    const ok = safe(() => g.clearanceCheck_({ anggotaId: m.anggotaId }));
    if (ok && ok.bebas && safe(() => g.clearanceIssue_({ anggotaId: m.anggotaId, keperluan: 'Pindah sekolah' }, ctx))) issued++;
  });

  // ------------------------------------------------------------ Usulan, pengadaan, penerimaan
  const usulan = [
    ['Ensiklopedia Sains untuk Anak', 'Tim Redaksi', 'Ibu Sari Wulandari', 'guru', 'IPAS', 'tinggi', 'Mendukung pembelajaran IPAS kelas 5–6'],
    ['Seri Cerita Rakyat Jawa Tengah', 'Ani Lestari', 'Kirana Larasati', 'siswa', '', 'sedang', 'Banyak siswa meminta cerita daerah'],
    ['Panduan Guru Matematika Kelas IV', 'Kemendikbudristek', 'Bapak Rudi Hermawan', 'guru', 'Matematika', 'tinggi', 'Buku panduan guru belum tersedia'],
    ['Komik Sains: Rahasia Tubuh Manusia', 'Studio Komik Edu', 'Andi Pratama', 'siswa', '', 'rendah', 'Bacaan ringan bertema sains'],
    ['Kumpulan Puisi Anak Nusantara', 'Tim Penyusun', 'Sri Wahyuni, S.Pd.', 'petugas', 'Bahasa Indonesia', 'sedang', 'Menambah koleksi sastra anak'],
  ].map(([judul, pengarang, pengusul, jenisPengusul, mataPelajaran, prioritas, alasan], i) => safe(() => g.proposalsCreate_({ tanggal: day(80 - i * 9), judul, pengarang, pengusul, jenisPengusul, mataPelajaran, prioritas, alasan }, ctx).item));
  const U = usulan.filter(Boolean);
  if (U[0]) safe(() => g.proposalsSetStatus_({ usulanId: U[0].usulanId, status: 'disetujui' }, ctx));
  if (U[2]) safe(() => g.proposalsSetStatus_({ usulanId: U[2].usulanId, status: 'disetujui' }, ctx));
  if (U[3]) safe(() => g.proposalsSetStatus_({ usulanId: U[3].usulanId, status: 'ditolak', alasanTolak: 'Prioritas anggaran tahun ini untuk buku nonfiksi dan referensi' }, ctx));
  const p1 = U[0] && safe(() => g.procurementsCreate_({ tanggal: day(40), sumberDana: 'BOSP', penyedia: 'CV Sumber Ilmu', referensiDokumen: 'SPK 07/PERPUS/X/2026',
    items: [{ bukuId: bukuIds[1], jumlahDipesan: 3, hargaSatuan: 79000 }, { usulanId: U[0].usulanId, jumlahDipesan: 2, hargaSatuan: 125000 }] }, ctx).item);
  if (p1) {
    const det = safe(() => g.procurementsGet_({ pengadaanId: p1.pengadaanId }).detail) || [];
    const baru = safe(() => g.booksCreate_({ judul: 'Ensiklopedia Sains untuk Anak', pengarang: 'Tim Redaksi', penerbit: 'Erlangga', tahunTerbit: 2025, nomorKlasifikasi: '503', kategoriId: kat.ipa, jenisKoleksiId: jenisBy('Referensi'), bahasa: 'Indonesia', jenjangPembaca: 'Kelas tinggi (4–6)' }, ctx).buku);
    if (det.length === 2 && baru) safe(() => g.receiptsCreate_({ pengadaanId: p1.pengadaanId, tanggalTerima: day(33), nomorReferensi: 'BAST-11/2026', items: [{ detailId: det[0].detailId, jumlahDiterima: 3 }, { detailId: det[1].detailId, jumlahDiterima: 2, bukuId: baru.bukuId }] }, ctx));
  }
  if (U[2]) safe(() => g.procurementsCreate_({ tanggal: day(5), sumberDana: 'BOSP', penyedia: 'Toko Buku Cerdas', referensiDokumen: 'SPK 09/PERPUS/XII/2026', items: [{ usulanId: U[2].usulanId, jumlahDipesan: 4, hargaSatuan: 95000 }] }, ctx));

  // ------------------------------------------------------------ Kondisi, perawatan, penghapusan
  const rr = g.Table_('EKSEMPLAR').all().find((e) => e.kondisi === 'rusak_ringan');
  safe(() => g.maintenanceCreate_({ jenisTindakan: 'penjilidan_ulang', code: (rr || copies[0][1]).nomorInduk, uraian: 'Jilid lepas di bagian tengah', tanggal: day(8) }, ctx));
  safe(() => g.maintenanceCreate_({ jenisTindakan: 'penyampulan', code: copies[2][0].nomorInduk, uraian: 'Sampul plastik baru', tanggal: day(20), selesai: true }, ctx));
  safe(() => g.maintenanceCreate_({ jenisTindakan: 'fumigasi', lokasi: 'Ruang koleksi', uraian: 'Pengendalian rayap dan ngengat', tanggal: day(60), jadwalBerikut: g.addDays_(today, 120), biaya: 350000, selesai: true }, ctx));
  const cand = safe(() => g.deletionsCandidates_().items) || [];
  if (cand.length) safe(() => g.deletionsPropose_({ eksemplarIds: cand.map((c) => c.eksemplarId), alasan: 'Rusak berat/hilang, tidak layak dilayankan' }, ctx));

  // ------------------------------------------------------------ Terbitan berseri
  const majalah = safe(() => g.serialsCreate_({ judul: 'Majalah Kancil Pintar', penerbit: 'Penerbit Kancil', frekuensi: 'mingguan', issn: '2301-5679', sumber: 'Langganan BOSP', bolehDipinjam: true }, ctx).item);
  if (majalah) {
    [5, 4, 3, 2, 1].forEach((w) => {
      if (w === 3) safe(() => g.serialsMissing_({ berseriId: majalah.berseriId, volume: '14', nomor: String(50 - w), catatan: 'Diklaim ke agen' }, ctx));
      else safe(() => g.serialsReceive_({ berseriId: majalah.berseriId, volume: '14', nomor: String(50 - w), tanggalTerbit: day(w * 7), tanggalTerima: day(w * 7 - 2) }, ctx));
    });
  }
  const tabloid = safe(() => g.serialsCreate_({ judul: 'Tabloid Sains Cilik', penerbit: 'Yayasan Sains Anak', frekuensi: 'bulanan', sumber: 'Hibah komite', bolehDipinjam: false }, ctx).item);
  if (tabloid) [3, 2, 1].forEach((mo) => safe(() => g.serialsReceive_({ berseriId: tabloid.berseriId, volume: '6', nomor: String(13 - mo), tanggalTerbit: day(mo * 30), tanggalTerima: day(mo * 30 - 3) }, ctx)));

  // ------------------------------------------------------------ Stock opname (selesai) + satu sesi berjalan tidak dibuat
  const op = safe(() => g.opnameCreate_({ nama: 'Stock Opname Semester Ganjil 2026/2027', pemeriksa: 'Sri Wahyuni, S.Pd.' }, ctx).item);
  if (op) {
    const det = safe(() => g.opnameGet_({ opnameId: op.opnameId }).items) || [];
    det.forEach((d, i) => { if (i % 17 !== 5) safe(() => g.opnameScan_({ opnameId: op.opnameId, code: d.nomorIndukSnapshot }, ctx)); });
    safe(() => g.opnameFinish_({ opnameId: op.opnameId }, ctx));
  }

  // ------------------------------------------------------------ Program, kegiatan, dokumentasi, evaluasi
  const tpMulai = tp.tanggalMulai;
  const prog = [
    ['Gerakan Literasi Sekolah (GLS)', 'Menumbuhkan kebiasaan membaca 15 menit sebelum pelajaran', 'Seluruh siswa', 'jangka_panjang', 'Sri Wahyuni, S.Pd.', 'Rata-rata kunjungan naik 10% per semester', 'Kunjungan ≥ 8 per hari', 2500000, 'berjalan'],
    ['Wajib Kunjung Perpustakaan', 'Setiap kelas berkunjung terjadwal 1 jam pelajaran per minggu', 'Kelas 4–6', 'jangka_pendek', 'Wali kelas', 'Semua rombel terjadwal', '4 rombel/minggu', 0, 'berjalan'],
    ['Promosi Perpustakaan', 'Memperkenalkan layanan dan koleksi baru melalui media sekolah', 'Warga sekolah', 'jangka_pendek', 'Sri Wahyuni, S.Pd.', 'Promosi minimal 4 kali per tahun', '4 kali/tahun', 500000, 'berjalan'],
    ['Pengembangan Koleksi Muatan Lokal', 'Menghimpun karya tulis warga sekolah dan koleksi daerah', 'Guru & siswa', 'jangka_panjang', 'Tim literasi', 'Terkumpul 20 karya', '20 karya', 750000, 'rencana'],
  ].map(([nama, tujuan, sasaran, jenisPeriode, penanggungJawab, indikator, target, anggaran, status]) => A('programs', { nama, tujuan, sasaran, jenisPeriode, periodeMulai: tpMulai, periodeSelesai: tp.tanggalSelesai, penanggungJawab, indikator, target, anggaran, status, rencanaWaktu: 'Juli 2026 – Juni 2027' }));
  const P = (i) => (prog[i] ? prog[i].programId : '');
  const keg = [
    [0, 'Membaca 15 menit sebelum pelajaran', 'Membaca bersama', 150, 'Halaman sekolah', 96, 'Siswa antusias, buku bacaan bergilir antarkelas', 'Jumlah buku cerita masih kurang', 'Mengusulkan tambahan buku fiksi'],
    [2, 'Pameran buku baru dan pojok promosi', 'Promosi perpustakaan', 128, 'Ruang perpustakaan', 64, 'Koleksi baru dikenalkan ke seluruh kelas', '', 'Pameran diulang tiap semester'],
    [1, 'Kunjungan kelas terjadwal 4A–6A', 'Wajib kunjung', 110, 'Ruang perpustakaan', 72, 'Semua rombel berkunjung sesuai jadwal', 'Jadwal bentrok dengan ujian', 'Jadwal disesuaikan kalender akademik'],
    [0, 'Lomba bercerita (storytelling) tingkat sekolah', 'Lomba literasi', 85, 'Aula sekolah', 24, 'Terpilih 3 juara untuk lomba tingkat kota', '', 'Pembinaan juara untuk lomba tingkat kota'],
    [0, 'Bimbingan pemustaka: cara mencari buku di OPAC', 'Literasi informasi', 60, 'Ruang perpustakaan', 30, 'Siswa kelas 5 mampu mencari buku lewat katalog', 'Komputer hanya satu unit', 'Mengusulkan tambahan komputer katalog'],
    [2, 'Promosi layanan lewat buletin dan grup orang tua', 'Promosi perpustakaan', 40, 'Daring', 120, 'Informasi layanan tersebar ke orang tua', '', ''],
    [0, 'Membaca nyaring (read aloud) kelas rendah', 'Membaca bersama', 20, 'Ruang perpustakaan', 28, 'Siswa kelas 1–2 mengikuti dengan baik', '', ''],
    [3, 'Pengumpulan karya tulis siswa', 'Karya tulis', -10, 'Perpustakaan', 0, '', '', ''],
  ].map(([pi, nama, jenis, ago, lokasi, jumlahPeserta, hasil, kendala, tindakLanjut]) => A('activities', { programId: P(pi), nama, jenis, tanggal: g.addDays_(today, -ago), lokasi, sasaran: 'Siswa', jumlahPeserta, deskripsi: nama, hasil, kendala, tindakLanjut, status: ago < 0 ? 'rencana' : 'terlaksana' }));
  const foto = (judul, warna) => {
    try {
      const c = document.createElement('canvas');
      c.width = 640; c.height = 400;
      const x = c.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 640, 400); gr.addColorStop(0, warna); gr.addColorStop(1, '#13234a');
      x.fillStyle = gr; x.fillRect(0, 0, 640, 400);
      x.fillStyle = 'rgba(255,255,255,.18)';
      for (let i = 0; i < 7; i++) x.fillRect(60 + i * 75, 210 - (i % 3) * 30, 52, 140 + (i % 3) * 30);
      x.fillStyle = '#fff'; x.font = 'bold 30px sans-serif'; x.fillText('Dokumentasi Kegiatan', 40, 70);
      x.font = '22px sans-serif'; x.fillText(judul.slice(0, 44), 40, 110);
      return { namaFile: 'dokumentasi.png', mimeType: 'image/png', data: c.toDataURL('image/png').split(',')[1] };
    } catch { return null; }
  };
  [[0, '#2f6fde', 'Siswa membaca bersama di halaman'], [1, '#16a34a', 'Pameran buku baru'], [3, '#d97706', 'Peserta lomba bercerita'], [4, '#7c3aed', 'Bimbingan mencari buku di OPAC']].forEach(([i, warna, ket]) => {
    const k = keg[i]; const f = foto(k ? k.nama : '', warna);
    if (k && f) safe(() => g.docsUpload_({ refId: k.kegiatanId, berkas: f, keterangan: ket }, ctx));
  });
  [['Semester ganjil 2026/2027', 0, 'Rata-rata kunjungan harian', '8 kunjungan/hari', '7 kunjungan/hari', '88%', 'Koleksi fiksi terbatas', 'Tambah buku fiksi melalui pengadaan BOSP', 'Sri Wahyuni, S.Pd.', 'proses'],
    ['Semester ganjil 2026/2027', 2, 'Frekuensi promosi perpustakaan', '2 kali/semester', '2 kali', '100%', '', 'Pertahankan jadwal promosi', 'Sri Wahyuni, S.Pd.', 'selesai'],
    ['Semester ganjil 2026/2027', 1, 'Ketepatan pengembalian buku', '90% tepat waktu', '84% tepat waktu', '93%', 'Siswa lupa membawa buku', 'Pengingat lewat wali kelas setiap Jumat', 'Wali kelas', 'belum'],
  ].forEach(([periode, pi, indikator, target, realisasi, capaian, kendala, rekomendasi, penanggungJawab, status]) => A('evaluations', { periode, programId: P(pi), indikator, target, realisasi, capaian, kendala, rekomendasi, tindakLanjut: rekomendasi, penanggungJawab, tenggat: g.addDays_(today, 30), status }));

  // ------------------------------------------------------------ Sarana, tenaga, pelatihan, kerja sama, dokumen
  [['Rak buku besi 5 susun', 'Perabot', 8, 'baik', 'Ruang koleksi', 2022], ['Meja baca', 'Perabot', 6, 'baik', 'Area baca', 2021], ['Kursi baca', 'Perabot', 24, 'baik', 'Area baca', 2021],
    ['Rak majalah', 'Perabot', 1, 'rusak_ringan', 'Area baca', 2019], ['Meja sirkulasi', 'Perabot', 1, 'baik', 'Meja layanan', 2022], ['Lemari katalog/arsip', 'Perabot', 1, 'baik', 'Area kerja', 2020],
    ['Komputer layanan & OPAC', 'Peralatan TIK', 1, 'baik', 'Meja layanan', 2024], ['Printer', 'Peralatan TIK', 1, 'baik', 'Area kerja', 2024], ['Pemindai barcode', 'Peralatan TIK', 1, 'baik', 'Meja layanan', 2025],
    ['Karpet area baca lesehan', 'Perabot', 2, 'baik', 'Area kreativitas', 2025], ['Alat peraga & permainan edukatif', 'Peralatan', 5, 'baik', 'Area kreativitas', 2024], ['APAR (alat pemadam api)', 'Alat pengamanan', 2, 'baik', 'Pintu masuk', 2023],
    ['Papan rambu & petunjuk rak', 'Rambu-rambu', 4, 'baik', 'Ruang koleksi', 2025], ['Kipas angin dinding', 'Peralatan', 2, 'rusak_berat', 'Area baca', 2018],
  ].forEach(([nama, kategori, jumlah, kondisi, lokasi, tahunPerolehan]) => A('facilities', { nama, kategori, jumlah, kondisi, lokasi, tahunPerolehan, status: 'aktif' }));
  const staff = [['Sri Wahyuni, S.Pd.', 'Kepala perpustakaan', 'Guru dengan tugas tambahan', 'S1 Pendidikan Bahasa Indonesia + Diklat Kepala Perpustakaan'],
    ['Dewi Anggraini, A.Md.', 'Tenaga perpustakaan (layanan teknis & pemustaka)', 'Tenaga kependidikan', 'D3 Perpustakaan'],
    ['Rizky Ramadhan', 'Petugas layanan sirkulasi', 'Tenaga honorer', 'SMA + Bimtek pengelolaan perpustakaan'],
  ].map(([nama, jabatan, statusPenugasan, kualifikasi]) => A('staff', { nama, jabatan, statusPenugasan, kualifikasi, status: 'aktif' }));
  [[0, 'Diklat Kepala Perpustakaan Sekolah', 120, 'Perpustakaan Nasional RI', '100 JP, tingkat nasional'], [1, 'Bimtek Pengolahan Bahan Pustaka (DDC & katalogisasi)', 45, 'Dinas Perpustakaan Provinsi', '32 JP'],
    [2, 'Pelatihan Layanan Prima Perpustakaan', 25, 'Forum Pustakawan Sekolah Kota Contoh', '16 JP'], [0, 'Seminar Literasi Informasi di Sekolah', 9, 'Ikatan Pustakawan Indonesia Daerah', '8 JP']]
    .forEach(([ti, namaPelatihan, ago, penyelenggara, catatan]) => staff[ti] && A('trainings', { tenagaId: staff[ti].tenagaId, namaPelatihan, tanggal: day(ago), penyelenggara, catatan }));
  [['Perpustakaan Daerah Kota Contoh', 'Layanan perpustakaan keliling', 'Menambah variasi bacaan siswa setiap bulan', 'aktif', 'Kunjungan mobil perpustakaan 1 kali/bulan'],
    ['Komite Sekolah', 'Hibah buku dan sarana', 'Dukungan pengembangan koleksi', 'aktif', 'Hibah 40 buku cerita'],
    ['Forum Perpustakaan Sekolah Kota Contoh', 'Jaringan perpustakaan (silang layan)', 'Berbagi koleksi dan pelatihan petugas', 'rencana', '']]
    .forEach(([mitra, bentuk, tujuan2, status, hasil]) => A('partnerships', { mitra, bentuk, tujuan: tujuan2, periodeMulai: tpMulai, periodeSelesai: g.addDays_(tpMulai, 730), hasil, status }));
  [['SK pendirian perpustakaan', 'SK Kepala Sekolah tentang Pendirian Perpustakaan Cahaya Ilmu', '421.2/012/2015', '2015-07-20', ''],
    ['SK kepala/tenaga perpustakaan', 'SK Penugasan Kepala dan Tenaga Perpustakaan TP 2026/2027', '421.2/045/2026', tpMulai, tp.tanggalSelesai],
    ['Lainnya', 'Sertifikat Nomor Pokok Perpustakaan (NPP)', 'NPP 3374xxx1D0000001', '2019-03-11', ''],
    ['Visi dan misi', 'Visi, Misi, dan Tugas Pokok Perpustakaan', '-', '2024-07-15', ''],
    ['Kebijakan pengembangan koleksi', 'Kebijakan Pengembangan Koleksi 2024–2028', '421.2/030/2024', '2024-07-15', '2028-07-14'],
    ['Tata tertib', 'Tata Tertib dan Prosedur Layanan Perpustakaan', '421.2/031/2024', '2024-07-15', ''],
    ['Struktur organisasi', 'Struktur Organisasi Perpustakaan TP 2026/2027', '421.2/046/2026', tpMulai, ''],
    ['Rencana anggaran perpustakaan', 'Rencana Anggaran Perpustakaan (bagian RKAS) 2026/2027', '-', tpMulai, tp.tanggalSelesai],
  ].forEach(([jenis, judul, nomor, tanggal2, berlakuSampai]) => A('institutionDocs', { jenis, judul, nomor, tanggal: tanggal2, berlakuSampai, status: 'aktif' }));

  // ------------------------------------------------------------ Jurnal harian
  [[1, 'layanan', 'Melayani peminjaman dan pengembalian buku', 14, 'transaksi'], [1, 'pengolahan', 'Memberi label punggung dan barcode buku baru', 5, 'buku'],
    [2, 'pembinaan', 'Mendampingi kunjungan kelas 5A', 1, 'kelas'], [3, 'administrasi', 'Merekap kunjungan mingguan', 1, 'rekap'], [6, 'pengolahan', 'Katalogisasi buku hasil pengadaan', 5, 'judul'],
    [7, 'layanan', 'Bimbingan mencari buku di katalog', 12, 'siswa'], [8, 'administrasi', 'Menyusun laporan bulanan', 1, 'laporan'], [9, 'lainnya', 'Penataan ulang rak fiksi', 2, 'rak']]
    .forEach(([ago, kategori, uraian, volume, satuan]) => A('journal', { tanggal: day(ago), kategori, uraian, volume, satuan }));

  // ------------------------------------------------------------ Standar & akreditasi
  safe(() => g.standardsSeed_({}, ctx));
  const amb = { 'KOL-1': [2, 'Perpusnas 4/2024 Lamp. I butir 3.3 (ambang contoh sekolah)'], 'KOL-3': [10, 'Perpusnas 4/2024 Lamp. I butir 3.5: 10% bila 1.000–1.500 judul'],
    'SAR-1': [56, 'Perpusnas 4/2024 Lamp. I butir 4.2: minimal seluas 1 ruang kelas'], 'TEN-1': [1, 'Perpusnas 4/2024 Lamp. I butir 6.1: ≤6 rombel minimal 1 tenaga'],
    'TEN-2': [1, 'Perpusnas 4/2024 Lamp. I butir 6.2–6.3: PKB minimal 1 kali/tahun'], 'LAY-1': [8, 'Target program kerja perpustakaan'], 'PRG-1': [4, 'Perpusnas 4/2024 Lamp. I butir 5.8: promosi minimal 4 kali/tahun'] };
  g.Table_('STANDAR').all().forEach((r) => {
    const a = amb[r.kode];
    if (a) safe(() => g.adminUpdate_('standards', { standarId: r.standarId, ambang: a[0], sumberAturan: a[1], nilaiManual: r.kode === 'SAR-1' ? '64' : r.nilaiManual }, ctx));
  });
  safe(() => g.accreditationSeed_({}, ctx));
  g.Table_('INDIKATOR_AKREDITASI').all().slice(0, 6).forEach((ind, i) => A('accEvidence', { indikatorId: ind.indikatorId, jenisBukti: i % 2 ? 'catatan' : 'laporan',
    referensi: i % 2 ? 'Dokumen tersedia di map arsip perpustakaan' : 'Arsip Laporan: Laporan Bulanan & Semester', keterangan: 'Data contoh demo', status: i < 4 ? 'siap' : 'draf' }));

  // ------------------------------------------------------------ Tahun pelajaran lalu, libur sekolah, pengguna
  safe(() => g.holidaysImportFixed_({ tahun: Number(today.slice(0, 4)) }, ctx));
  safe(() => g.holidaysImportFixed_({ tahun: Number(today.slice(0, 4)) + 1 }, ctx));
  [['libur semester ganjil', 'semester', 2], ['Hari Ulang Tahun Sekolah', 'sekolah', -40]].forEach(([ket, jenis, plus]) => safe(() => g.holidaysCreate_({ tanggal: g.addDays_(today, 7 + plus), keterangan: ket.charAt(0).toUpperCase() + ket.slice(1), jenis }, ctx)));
  safe(() => g.usersCreate_({ username: 'petugas', nama: 'Dewi Anggraini, A.Md.', role: 'petugas' }, ctx));
  safe(() => g.usersCreate_({ username: 'layanan', nama: 'Rizky Ramadhan', role: 'petugas' }, ctx));

  // ------------------------------------------------------------ Arsip laporan contoh (dokumen resmi siap cetak)
  seedArchive(g, ctx, safe, today);
  safe(() => g.backupCreate_({ catatan: 'Backup contoh' }, ctx));
}

// Dokumen arsip contoh dibuat dengan struktur yang sama seperti doc.js (kop, judul, nomor, isi, tanda tangan).
function seedArchive(g, ctx, safe, today) {
  const s = g.readSettings_();
  const esc = (v) => String(v === null || v === undefined ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n) => Number(n || 0).toLocaleString('id-ID');
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const tgl = (d) => { if (!d) return '-'; const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${+dd} ${BULAN[+m - 1]} ${y}`; };
  const rp = (n) => `Rp ${num(n)}`;
  const pct = (v) => (v === null || v === undefined ? '-' : `${v > 0 ? '+' : ''}${String(v).replace('.', ',')}%`);
  const tbl = (head, rows, foot) => `<table class="doc-table"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${head.length}">Tidak ada data.</td></tr>`}</tbody>${foot ? `<tfoot><tr>${foot.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></tfoot>` : ''}</table>`;
  const lbl = (v) => { const t = String(v || '-').replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
  const cnt = (o) => (Array.isArray(o) ? o.map((x) => [lbl(x.label || x.key), x.jumlah ?? x.count ?? x.value]) : Object.keys(o || {}).map((k) => [k || '(kosong)', o[k]]));
  const sig = (top, jab, nama, nip) => `<div>${top}<br>${jab}<br><br><br><br><b class="u">${esc(nama || '................................')}</b>${nip ? `<br>NIP ${esc(nip)}` : ''}</div>`;
  const page = (title, periode, body, sumber, tanggalTtd) => `<div class="doc letter paper-a4">
    <div class="kop"><b>${esc((s.namaSekolah || '').toUpperCase())}</b><br><b>${esc(s.namaPerpustakaan || 'PERPUSTAKAAN')}</b><br><span class="kop-sub">${esc([s.alamat, s.kabupatenKota].filter(Boolean).join(', '))}${s.npsn ? ` · NPSN ${esc(s.npsn)}` : ''}</span></div>
    <h2 class="center">${esc(title)}</h2><p class="center">Nomor: {{NOMOR_DOKUMEN}}</p><p class="center">${esc(periode)}</p>${body}
    <div class="signs">${sig('Mengetahui,', 'Kepala Sekolah,', s.kepalaSekolah, s.nipKepalaSekolah)}${sig(`${esc(s.kabupatenKota || '')}, ${tgl(tanggalTtd)}`, 'Kepala Perpustakaan,', s.kepalaPerpustakaan, s.nipKepalaPerpustakaan)}</div>
    <p class="doc-note">Sumber data: ${esc(sumber)}. Data contoh aplikasi demo.</p></div>`;
  const pendahuluan = '<h3>Pendahuluan</h3><p>Laporan ini disusun secara tertulis sebagai bentuk pertanggungjawaban penyelenggaraan dan pengelolaan perpustakaan kepada Kepala Sekolah, memuat pemantauan dan evaluasi pelayanan berdasarkan data penyelenggaraan perpustakaan, dengan mengacu pada Peraturan Perpustakaan Nasional RI Nomor 4 Tahun 2024 tentang Standar Nasional Perpustakaan Sekolah/Madrasah.</p>';
  const KS = { baik: 'Baik', rusak_ringan: 'Rusak ringan', rusak_berat: 'Rusak berat' };
  const periodic = (d, title, narasi) => {
    const k = d.koleksi;
    return pendahuluan + `<p>${esc(narasi.ringkasan)}</p>`
      + '<h3>A. Koleksi perpustakaan</h3>' + tbl(['Uraian', 'Awal periode', 'Akhir periode'], [['Judul', num(k.judulAwal), num(k.judulAkhir)], ['Eksemplar', num(k.eksemplarAwal), num(k.eksemplarAkhir)]])
      + tbl(['Mutasi koleksi', 'Jumlah'], [['Eksemplar masuk', num(k.masuk)], ['Pesanan pengadaan', `${d.pengadaan.pesanan} (${num(d.pengadaan.eksemplarDipesan)} eks)`], ['Penerimaan buku', `${d.pengadaan.penerimaan} (${num(d.pengadaan.eksemplarDiterima)} eks)`], ['Menjadi rusak', d.kondisi.rusak], ['Menjadi hilang', d.kondisi.hilang], ['Diusulkan dihapus (penyiangan)', d.kondisi.diusulkanDihapus], ['Dihapus', d.kondisi.dihapus]])
      + '<h3>B. Sarana dan prasarana</h3>' + tbl(['No', 'Sarana/prasarana', 'Kategori', 'Jumlah', 'Kondisi'], d.sarpras.daftar.map((x, i) => [i + 1, x.nama, x.kategori, num(x.jumlah), KS[x.kondisi] || x.kondisi]), ['', 'Jumlah', '', num(d.sarpras.unit), `Baik ${num(d.sarpras.baik)} · RR ${num(d.sarpras.rusakRingan)} · RB ${num(d.sarpras.rusakBerat)}`])
      + '<h3>C. Pelayanan perpustakaan</h3>' + tbl(['Uraian', 'Jumlah'], [['Anggota aktif', num(d.anggota.aktif)], ['Anggota baru', num(d.anggota.baru)], ['Transaksi peminjaman (sirkulasi)', num(d.sirkulasi.transaksi)], ['Eksemplar dipinjam', num(d.sirkulasi.eksemplarDipinjam)], ['Pengembalian', num(d.sirkulasi.dikembalikan)], ['Ketepatan waktu pengembalian', `${d.sirkulasi.persenTepatWaktu}%`], ['Kunjungan anggota (onsite)', num(d.kunjungan.total)], ['Tamu', num(d.kunjungan.tamu)], ['Rata-rata kunjungan per hari layanan', d.kunjungan.rataPerHari], ['Denda diterima', rp(d.denda.lunas)]])
      + (d.bukuTerpopuler.length ? `<p>Buku paling banyak dipinjam: ${esc(d.bukuTerpopuler.map((b) => `${b.label} (${b.jumlah})`).join('; '))}.</p>` : '')
      + '<h3>D. Tenaga perpustakaan</h3>' + tbl(['No', 'Nama', 'Jabatan/tugas', 'Status', 'Kualifikasi'], d.tenaga.daftar.map((t, i) => [i + 1, t.nama, t.jabatan, t.statusPenugasan || '-', t.kualifikasi || '-']))
      + '<p>Pengembangan keprofesian berkelanjutan (diklat, bimtek, seminar) pada periode ini:</p>' + tbl(['No', 'Tanggal', 'Nama', 'Kegiatan', 'Penyelenggara'], d.tenaga.pelatihan.map((x, i) => [i + 1, tgl(x.tanggal), x.nama, x.pelatihan, x.penyelenggara || '-']))
      + '<h3>E. Program, kegiatan, dan kerja sama</h3>' + tbl(['No', 'Tanggal', 'Kegiatan', 'Jenis', 'Peserta'], d.kegiatan.daftar.map((x, i) => [i + 1, tgl(x.tanggal), x.nama, x.jenis, x.jumlahPeserta]))
      + (d.kerjaSama.length ? `<p>Kerja sama yang berjalan: ${esc(d.kerjaSama.map((x) => `${x.mitra} (${x.bentuk})`).join('; '))}.</p>` : '')
      + '<h3>F. Tingkat kegemaran membaca</h3>' + tbl(['Indikator', 'Periode ini', 'Periode sebelumnya', 'Perubahan'], [['Jumlah kunjungan', num(d.kegemaranMembaca.kunjungan), num(d.kegemaranMembaca.kunjunganSebelumnya), pct(d.kegemaranMembaca.persenKunjungan)], ['Koleksi yang dipinjam (eksemplar)', num(d.kegemaranMembaca.dipinjam), num(d.kegemaranMembaca.dipinjamSebelumnya), pct(d.kegemaranMembaca.persenDipinjam)]])
      + `<h3>G. Kendala</h3><p>${esc(narasi.kendala)}</p>`
      + '<h3>H. Evaluasi dan tindak lanjut</h3>' + (d.evaluasi.length ? tbl(['Indikator', 'Capaian', 'Kendala', 'Tindak lanjut'], d.evaluasi.map((e) => [e.indikator, e.capaian, e.kendala, e.tindakLanjut])) : '') + `<p>${esc(narasi.evaluasi)}</p>`
      + `<h3>I. Rencana periode berikutnya</h3><p>${esc(narasi.rencana)}</p><h3>Penutup</h3><p>Demikian laporan ini disampaikan. Atas perhatian dan dukungan Bapak/Ibu Kepala Sekolah, kami ucapkan terima kasih.</p>`;
  };
  const NARASI = { ringkasan: 'Secara umum layanan perpustakaan berjalan lancar. Kunjungan dan peminjaman meningkat seiring program wajib kunjung dan membaca 15 menit.',
    kendala: 'Koleksi fiksi dan buku panduan guru masih terbatas; komputer katalog hanya satu unit sehingga antrean pada jam istirahat.',
    evaluasi: 'Pengingat pengembalian lewat wali kelas akan dijalankan rutin untuk menaikkan ketepatan waktu pengembalian.',
    rencana: 'Menyelesaikan pengadaan buku panduan guru, mengadakan pameran buku semester berikutnya, dan mengusulkan tambahan satu unit komputer katalog.' };
  const arsip = (jenis, judul, dari, sampai, html) => safe(() => g.archiveCreate_({ jenisLaporan: jenis, judul, periodeMulai: dari, periodeSelesai: sampai, parameter: { contoh: true }, html }, ctx));

  const y = +today.slice(0, 4); const m = +today.slice(5, 7);
  const ym = (back) => { const d = new Date(Date.UTC(y, m - 1 - back, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
  [2, 1].forEach((back) => {
    const d = safe(() => g.reportsPeriodic_({ jenis: 'bulanan', bulan: ym(back) }));
    if (d) arsip('bulanan', `Laporan bulanan perpustakaan — ${d.label}`, d.dari, d.sampai, page('LAPORAN BULANAN PERPUSTAKAAN', `${d.label} (${tgl(d.dari)} – ${tgl(d.sampai)})`, periodic(d, 'bulanan', NARASI), 'data transaksi aplikasi; narasi diisi petugas', g.addDays_(d.sampai, 2) > today ? today : g.addDays_(d.sampai, 2)));
  });
  const tpStart = m < 7 ? y - 1 : y;
  const sem = safe(() => g.reportsPeriodic_({ jenis: 'semester', tahun: String(tpStart), semester: m < 7 ? '2' : '1' }));
  if (sem) arsip('semester', `Laporan semester perpustakaan — ${sem.label}`, sem.dari, sem.sampai, page('LAPORAN SEMESTER PERPUSTAKAAN', `${sem.label} (${tgl(sem.dari)} – ${tgl(sem.sampai)})`, periodic(sem, 'semester', NARASI), 'data transaksi aplikasi; narasi diisi petugas', today));

  const inv = safe(() => g.reportsInventory_({}));
  if (inv) {
    const r = inv.ringkasan;
    const body = '<h3>A. Ringkasan koleksi</h3>' + tbl(['Uraian', 'Jumlah'], [['Judul aktif', num(r.judul)], ['Eksemplar aktif', num(r.eksemplar)], ['Eksemplar tersedia di rak', num(r.tersedia)], ['Nilai perolehan', rp(r.nilaiPerolehan)]])
      + '<h3>B. Komposisi jenis koleksi</h3>' + tbl(['Jenis koleksi', 'Judul', 'Eksemplar'], (inv.komposisi || []).map((x) => [x.nama || x.label, num(x.judul), num(x.eksemplar)]))
      + '<h3>C. Koleksi per kategori (DDC)</h3>' + tbl(['Kategori', 'Eksemplar'], cnt(inv.perKategori))
      + '<h3>D. Status dan kondisi eksemplar</h3>' + tbl(['Status', 'Eksemplar'], cnt(inv.perStatus)) + tbl(['Kondisi', 'Eksemplar'], cnt(inv.perKondisi))
      + '<h3>E. Stock opname</h3>' + tbl(['Nama', 'Tanggal', 'Diperiksa', 'Sesuai', 'Selisih'], (inv.opname || []).map((o) => [o.nama, tgl(o.tanggal), num(o.total), num(o.sesuai), num(o.selisih)]));
    arsip('inventaris', `Laporan inventaris koleksi — per ${tgl(today)}`, inv.dari || '', inv.sampai || today, page('LAPORAN INVENTARIS KOLEKSI PERPUSTAKAAN', `Keadaan per ${tgl(today)}`, body, 'data buku dan eksemplar aplikasi', today));
  }
  const svc = safe(() => g.reportsService_({ dari: `${ym(1)}-01`, sampai: g.addDays_(`${ym(0)}-01`, -1) }));
  if (svc) {
    const body = '<h3>A. Sirkulasi</h3>' + tbl(['Uraian', 'Jumlah'], [['Transaksi peminjaman', num(svc.sirkulasi.transaksi)], ['Eksemplar dipinjam', num(svc.sirkulasi.eksemplarDipinjam)], ['Peminjam berbeda', num(svc.sirkulasi.peminjamBerbeda)], ['Dikembalikan', num(svc.sirkulasi.dikembalikan)], ['Terlambat', num(svc.sirkulasi.terlambat)], ['Ketepatan waktu', `${svc.sirkulasi.persenTepatWaktu}%`], ['Masih dipinjam', num(svc.sirkulasi.masihDipinjam)]])
      + '<h3>B. Kunjungan</h3>' + tbl(['Uraian', 'Jumlah'], [['Kunjungan anggota', num(svc.kunjungan.total)], ['Pengunjung berbeda', num(svc.kunjungan.pengunjungUnik)], ['Tamu', num(svc.kunjungan.tamu)], ['Baca di tempat', num(svc.kunjungan.bacaDiTempat)], ['Hari layanan', num(svc.kunjungan.hariLayanan)], ['Rata-rata per hari', svc.kunjungan.rataPerHari]])
      + tbl(['Tujuan kunjungan', 'Jumlah'], cnt(svc.kunjungan.perTujuan))
      + '<h3>C. Denda</h3>' + tbl(['Uraian', 'Nominal'], [['Total denda', rp(svc.denda.total)], ['Sudah dibayar', rp(svc.denda.lunas)], ['Dibebaskan', rp(svc.denda.dibebaskan)], ['Belum dibayar', rp(svc.denda.belum)]])
      + '<h3>D. Buku paling banyak dipinjam</h3>' + tbl(['No', 'Judul', 'Dipinjam'], (svc.bukuTerpopuler || []).slice(0, 10).map((b, i) => [i + 1, b.label, num(b.jumlah)]));
    arsip('pelayanan', `Laporan pelayanan — ${tgl(svc.dari)} s.d. ${tgl(svc.sampai)}`, svc.dari, svc.sampai, page('LAPORAN PELAYANAN PERPUSTAKAAN', `Periode ${tgl(svc.dari)} s.d. ${tgl(svc.sampai)}`, body, 'data sirkulasi dan kunjungan aplikasi', today));
  }
  const act = sem && safe(() => g.reportsActivities_({ dari: sem.dari, sampai: sem.sampai }));
  if (act) {
    const body = '<h3>A. Ringkasan</h3>' + tbl(['Uraian', 'Jumlah'], [['Kegiatan direncanakan', act.ringkasan.direncanakan], ['Terlaksana', act.ringkasan.terlaksana], ['Batal', act.ringkasan.batal], ['Total peserta', num(act.ringkasan.peserta)], ['Dokumentasi', act.ringkasan.dokumentasi]])
      + '<h3>B. Daftar kegiatan</h3>' + tbl(['No', 'Tanggal', 'Kegiatan', 'Jenis', 'Program', 'Peserta', 'Status'], act.kegiatan.map((k, i) => [i + 1, tgl(k.tanggal), k.nama, k.jenis, k.programNama || '-', num(k.jumlahPeserta), k.status]));
    arsip('kegiatan', `Laporan kegiatan literasi — ${sem.label}`, sem.dari, sem.sampai, page('LAPORAN KEGIATAN PERPUSTAKAAN', `${sem.label} (${tgl(sem.dari)} – ${tgl(sem.sampai)})`, body, 'data kegiatan dan dokumentasi aplikasi', today));
  }
}
