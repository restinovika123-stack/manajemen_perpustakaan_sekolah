// Perhitungan panel super admin (tanpa DOM, agar mudah dites).
import { nomorWa } from './wa.js';

export const HARGA_BAKU = 99000;
const HARI = 86400000;
export const LAMA_TIDAK_AKTIF = 30; // hari

/** Kondisi satu lisensi: aktif (terpasang) | belum (belum dipasang) | nonaktif | kedaluwarsa. */
export const kondisi = (l) => (l.statusEfektif !== 'aktif' ? l.statusEfektif : l.terikat ? 'aktif' : 'belum');
export const KONDISI = {
  aktif: { label: 'Terpasang', pill: 'pill-ok' },
  belum: { label: 'Belum dipasang', pill: 'pill-info' },
  nonaktif: { label: 'Nonaktif', pill: 'pill-muted' },
  kedaluwarsa: { label: 'Kedaluwarsa', pill: 'pill-warn' },
};

export const namaSekolah = (l) => l.namaSekolahTerlapor || l.namaSekolah || '';
export const rupiah = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');
export const hariSejak = (iso, now = Date.now()) => Math.floor((now - new Date(iso).getTime()) / HARI);
export const tanggal = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');

/** true bila versi a lebih lama daripada b (0.3.9 < 0.4.1). */
export function versiLama(a, b) {
  const x = String(a || '').split('.').map(Number);
  const y = String(b || '').split('.').map(Number);
  if (!a || x.some(Number.isNaN)) return false;
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
}

export function saring(items, { status = '', q = '' } = {}) {
  const cari = q.trim().toLowerCase();
  return items.filter((l) => (!status || kondisi(l) === status)
    && (!cari || [l.kodeLisensi, l.namaPemegang, l.kontak, l.namaSekolah, l.namaSekolahTerlapor, l.npsnTerlapor, l.catatan, l.penjualan?.nomorPesanan].join(' ').toLowerCase().includes(cari)));
}

/** Lisensi aktif yang perlu dihubungi. jenis = pesan WhatsApp yang disarankan; '' = perlu dibuka dulu (nomor kosong atau sudah refund). */
export function perluTindak(items, versi, now = Date.now()) {
  const out = [];
  for (const l of items) {
    if (l.statusEfektif !== 'aktif') continue;
    const umur = hariSejak(l.createdAt, now);
    const diam = l.lastCheckAt ? hariSejak(l.lastCheckAt, now) : 0;
    if (l.penjualan?.statusBayar === 'refund') out.push({ l, jenis: '', urut: 0, alasan: 'Uang sudah dikembalikan, lisensi masih aktif' });
    else if (!nomorWa(l.kontak)) out.push({ l, jenis: '', urut: 0, alasan: 'Nomor WhatsApp belum dicatat' });
    else if (!l.terikat && umur >= 1) out.push({ l, jenis: 'kendala', urut: 1, alasan: `Belum dipasang, ${umur} hari sejak lisensi dibuat` });
    else if (l.terikat && diam >= LAMA_TIDAK_AKTIF) out.push({ l, jenis: 'sapa', urut: 2, alasan: `Tidak aktif selama ${diam} hari` });
    else if (l.terikat && versiLama(l.lastVersion, versi)) out.push({ l, jenis: 'pembaruan', urut: 3, alasan: `Masih memakai versi ${l.lastVersion}` });
  }
  return out.sort((a, b) => a.urut - b.urut);
}

/** Omzet = pembayaran lunas; uang yang dikembalikan tidak dihitung. hariIni = YYYY-MM-DD. */
export function ringkasPenjualan(items, hariIni, bulan = 6) {
  const lunas = items.map((l) => l.penjualan).filter((p) => p && p.statusBayar === 'lunas');
  const [y, m] = hariIni.split('-').map(Number);
  const seri = [];
  for (let i = bulan - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const kunci = d.toISOString().slice(0, 7);
    const isi = lunas.filter((p) => p.tanggalBayar.slice(0, 7) === kunci);
    seri.push({ kunci, label: d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' }), omzet: isi.reduce((a, p) => a + p.harga, 0), jumlah: isi.length });
  }
  return {
    seri, total: lunas.reduce((a, p) => a + p.harga, 0), jumlah: lunas.length,
    refund: items.filter((l) => l.penjualan?.statusBayar === 'refund').length,
    tanpaCatatan: items.filter((l) => !l.penjualan).length,
  };
}

/** "Rp 99.000" → "99000"; null bila bukan angka bulat. */
export function bacaHarga(teks) {
  const t = String(teks ?? '').replace(/rp/i, '').replace(/[.\s]/g, '');
  return /^\d{0,10}$/.test(t) ? t : null;
}

export const barisCsv = (items) => [
  ['Kode lisensi', 'Pembeli', 'WhatsApp', 'Sekolah', 'NPSN', 'Kondisi', 'Dibuat', 'Berlaku sampai', 'Dipasang', 'Terakhir aktif', 'Versi', 'Jumlah akun', 'Harga', 'Tanggal bayar', 'Nomor pesanan', 'Pembayaran', 'Catatan'],
  ...items.map((l) => [l.kodeLisensi, l.namaPemegang, l.kontak, namaSekolah(l), l.npsnTerlapor, KONDISI[kondisi(l)].label, tanggal(l.createdAt),
    tanggal(l.berlakuSampai) || 'Tanpa batas', tanggal(l.terikatAt), tanggal(l.lastCheckAt), l.lastVersion, l.jumlahAkun,
    l.penjualan?.harga, tanggal(l.penjualan?.tanggalBayar), l.penjualan?.nomorPesanan, l.penjualan ? (l.penjualan.statusBayar === 'refund' ? 'Uang dikembalikan' : 'Lunas') : '', l.catatan]),
];
