// Backend demo: menjalankan kode backend sekolah yang asli (gas-bundle.js) di browser,
// dengan data dummy yang tersimpan di localStorage perangkat ini saja.
// Dipakai hanya bila aplikasi dibuka lewat /demo (lihat api.js).
import { createGasEnv } from './gas-env.js';
import { loadGas } from './gas-bundle.js';

export const DEMO_USERNAME = 'admin';
export const DEMO_PASSWORD = 'demo1234';
const STORE_KEY = 'psdemo.db';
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
  const want = gas.APP.VERSION + '/' + gas.APP.SCHEMA_VERSION;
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
    state.version = gas.APP.VERSION + '/' + gas.APP.SCHEMA_VERSION;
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
    kepalaSekolah: 'Drs. Ahmad Fauzi', namaPerpustakaan: 'Perpustakaan Cahaya Ilmu', kepalaPerpustakaan: 'Sri Wahyuni, S.Pd.',
  }, 'demo');

  const today = g.todayLocal_();
  const tp = g.tahunCreate_({ nama: '2026/2027', tanggalMulai: '2026-07-13', tanggalSelesai: '2027-06-30' }, ctx).item;
  const kelas = ['4A', '4B', '5A', '6A'].map((n) => g.kelasCreate_({ tahunId: tp.tahunId, tingkat: n[0], namaRombel: n, waliKelas: 'Wali ' + n }, ctx).item);

  const opts = g.masterOptions_();
  const jenisBy = (label) => (opts.jenisKoleksi.find((j) => j.label === label) || opts.jenisKoleksi[0]).value;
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
  ];
  const copies = [];
  const bukuIds = [];
  buku.forEach(([judul, pengarang, penerbit, tahun, klas, k, jenis, n]) => {
    const r = safe(() => g.booksCreate_({
      judul, pengarang, penerbit, tahunTerbit: tahun, nomorKlasifikasi: klas, kategoriId: kat[k], jenisKoleksiId: jenisBy(jenis), bahasa: 'Indonesia',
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

  // Peminjaman: 30 hari terakhir. Yang lama dikembalikan; sebagian dibiarkan terlambat.
  const next = copies.map(() => 0);
  const take = (b) => (next[b] < copies[b].length ? copies[b][next[b]++].nomorInduk : null);
  const plan = [
    [28, [1, 4], true], [25, [0], true], [22, [2, 6], true], [20, [3], false], [18, [5, 7], true], [16, [0, 8], true],
    [14, [1], false], [12, [9, 6], true], [10, [2], true], [9, [0, 11], true], [8, [5], true], [6, [1, 3], true],
    [5, [6, 7], true], [4, [0], true], [3, [2, 5], false], [2, [1, 11], false], [1, [6], false], [0, [0, 3], false],
  ];
  let mi = 0;
  plan.forEach(([ago, books, kembali]) => {
    const tgl = g.addDays_(today, -ago);
    const codes = books.map(take).filter(Boolean);
    if (!codes.length) return;
    const anggota = members[mi++ % members.length];
    const r = safe(() => g.loansCreate_({ anggotaId: anggota.anggotaId, eksemplar: codes, tanggalPinjam: tgl }, ctx));
    if (r && kembali) {
      safe(() => g.returnsProcess_({ pinjamId: r.pinjaman.pinjamId, tanggalKembali: g.addDays_(tgl, Math.min(ago, 5)), items: r.detail.map((d) => ({ detailId: d.detailId })) }, ctx));
    }
  });

  // Kunjungan hari ini & buku tamu.
  const tujuan = g.TUJUAN_KUNJUNGAN;
  members.slice(0, 9).forEach((m, i) => safe(() => g.visitsCreate_({ anggotaId: m.anggotaId, tujuan: tujuan[i % tujuan.length], paksa: true }, ctx)));
  safe(() => g.guestsCreate_({ nama: 'Pengawas Sekolah', instansi: 'Dinas Pendidikan', keperluan: 'Supervisi perpustakaan' }, ctx));
  safe(() => g.holidaysImportFixed_({ tahun: Number(today.slice(0, 4)) }, ctx));
}
