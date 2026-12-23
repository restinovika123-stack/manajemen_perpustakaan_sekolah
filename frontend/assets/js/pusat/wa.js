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

/** Tautan wa.me siap klik, atau '' bila kontak tidak memuat nomor WA. */
export function tautanWa(l, base) {
  const n = nomorWa(l.kontak);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(pesanLisensi(l, base))}` : '';
}
