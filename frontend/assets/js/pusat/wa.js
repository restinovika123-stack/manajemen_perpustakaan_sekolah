// Nomor WhatsApp pembeli dan pesan pengiriman kode lisensi (panel super admin).
import { CONFIG } from '../config.js';

/** Ambil nomor WA dari teks kontak → format internasional tanpa "+" (mis. 6281234567890), atau '' bila bukan nomor. */
export function nomorWa(kontak) {
  const m = String(kontak || '').match(/\+?\d[\d\s().-]{7,}\d/);
  if (!m) return '';
  const plus = m[0].startsWith('+');
  let d = m[0].replace(/\D/g, '');
  if (!plus) {
    if (d.startsWith('0')) d = '62' + d.slice(1);
    else if (d.startsWith('8')) d = '62' + d;
  }
  if (d.startsWith('620')) d = '62' + d.slice(3); // +62 0812… → 62812…
  if (d.startsWith('62')) return /^628\d{7,11}$/.test(d) ? d : ''; // nomor seluler Indonesia
  return plus && d.length >= 9 && d.length <= 15 ? d : '';
}

/** Bentuk yang disimpan: 0812… untuk Indonesia, +… untuk negara lain. */
export const rapikanNomor = (kontak) => {
  const n = nomorWa(kontak);
  return !n ? '' : n.startsWith('62') ? '0' + n.slice(2) : '+' + n;
};

/** Pesan berisi kode lisensi, tautan pemasangan, dan panduan. base = alamat aplikasi (berakhiran /). */
export function pesanLisensi(l, base) {
  const sekolah = l.namaSekolah || l.namaSekolahTerlapor;
  return [
    `Halo ${l.namaPemegang},`,
    '',
    'Terima kasih telah membeli aplikasi Pustaka Sekolah. Berikut data lisensi Anda:',
    '',
    `Kode lisensi: *${l.kodeLisensi}*`,
    ...(sekolah ? [`Sekolah: ${sekolah}`] : []),
    `Berlaku sampai: ${l.berlakuSampai ? l.berlakuSampai.split('-').reverse().join('/') : 'tanpa batas waktu'}`,
    '',
    'Mulai pasang di sini:',
    `${base}pasang/`,
    '',
    'Panduan instalasi dengan video:',
    `${base}panduan-instalasi/`,
    '',
    'Satu kode hanya untuk satu sekolah, mohon tidak dibagikan ke pihak lain. Simpan pesan ini sebagai bukti lisensi.',
    '',
    `Bila ada kendala, hubungi Admin Pustaka Sekolah di WhatsApp 0${CONFIG.SUPPORT_WA.slice(2)}.`,
    `Syarat penggunaan: ${base}info/syarat.html`,
    `Kebijakan privasi: ${base}info/privasi.html`,
  ].join('\n');
}

const sekolahDari = (l) => l.namaSekolahTerlapor || l.namaSekolah;

/** Menanyakan kendala kepada pembeli yang belum memasang. */
export function pesanKendala(l, base) {
  const sekolah = sekolahDari(l);
  return [
    `Halo ${l.namaPemegang},`,
    '',
    `Saya Admin Pustaka Sekolah. Aplikasi${sekolah ? ` untuk ${sekolah}` : ' Anda'} belum terpasang. Apakah ada kendala saat memasangnya?`,
    '',
    'Panduan instalasi dengan video:',
    `${base}panduan-instalasi/`,
    '',
    'Bila ada langkah yang membingungkan, balas pesan ini dan kirim tangkapan layarnya. Saya bantu sampai terpasang.',
  ].join('\n');
}

/** Mengabarkan pembaruan aplikasi kepada sekolah yang sudah memasang. */
export function pesanPembaruan(l, base) {
  return [
    `Halo ${l.namaPemegang},`,
    '',
    'Ada pembaruan aplikasi Pustaka Sekolah. Pembaruan ini gratis dan data sekolah tetap aman.',
    '',
    'Caranya: login sebagai admin sekolah, buka menu *Pembaruan Aplikasi*, lalu ikuti langkahnya.',
    base,
    '',
    'Bila ada kendala, balas pesan ini.',
  ].join('\n');
}

/** Menyapa sekolah yang lama tidak membuka aplikasi. */
export function pesanSapa(l) {
  const sekolah = sekolahDari(l);
  return [
    `Halo ${l.namaPemegang},`,
    '',
    `Saya Admin Pustaka Sekolah. Bagaimana pemakaian aplikasinya${sekolah ? ` di ${sekolah}` : ''}? Bila ada kendala atau fitur yang membingungkan, balas pesan ini. Saya siap membantu.`,
  ].join('\n');
}

export const PESAN = {
  kode: { label: 'Kirim kode lisensi', teks: pesanLisensi },
  kendala: { label: 'Tanya kendala pemasangan', teks: pesanKendala },
  pembaruan: { label: 'Info pembaruan aplikasi', teks: pesanPembaruan },
  sapa: { label: 'Sapa pengguna lama tidak aktif', teks: pesanSapa },
};

/** Tautan wa.me siap klik, atau '' bila kontak tidak memuat nomor WA. */
export function tautanWa(l, base, jenis = 'kode', teks = null) {
  const n = nomorWa(l.kontak);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(teks ?? PESAN[jenis].teks(l, base))}` : '';
}
