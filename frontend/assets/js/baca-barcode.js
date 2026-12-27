// Pembaca barcode Code 128 dari gambar kamera — tanpa pustaka luar. Pasangan dari barcode.js.
import { POLA } from './barcode.js';

const POLA_ANGKA = POLA.map((p) => [...p].map(Number));
const STOP = 106;

/** Selisih rata-rata lebar garis terhadap pola (0 = persis); Infinity bila ada garis yang terlalu melenceng. */
function selisih(lebar, i, pola) {
  let total = 0, modul = 0;
  for (let k = 0; k < pola.length; k++) { total += lebar[i + k]; modul += pola[k]; }
  const satuan = total / modul;
  if (!(satuan >= 0.8)) return Infinity;
  let beda = 0;
  for (let k = 0; k < pola.length; k++) {
    const d = Math.abs(lebar[i + k] - pola[k] * satuan);
    if (d > satuan * 0.8) return Infinity;
    beda += d;
  }
  return beda / total;
}

function cocok(lebar, i, dari, sampai) {
  let kode = -1, terbaik = 0.25;
  for (let c = dari; c <= sampai; c++) {
    const s = selisih(lebar, i, POLA_ANGKA[c]);
    if (s < terbaik) { terbaik = s; kode = c; }
  }
  return kode;
}

/** Ubah satu garis kecerahan (0–255) menjadi lebar garis selang-seling, diawali putih. Batas dihitung sub-piksel. */
function lebarGaris(garis) {
  const n = garis.length;
  const blok = Math.max(8, Math.round(n / 40));
  const jumlah = Math.ceil(n / blok);
  const lo = new Float32Array(jumlah).fill(255), hi = new Float32Array(jumlah);
  for (let i = 0; i < n; i++) {
    const b = (i / blok) | 0;
    if (garis[i] < lo[b]) lo[b] = garis[i];
    if (garis[i] > hi[b]) hi[b] = garis[i];
  }
  // Ambang mengikuti terang-gelap di sekitarnya, agar bayangan di satu sisi tidak merusak bacaan.
  const ambang = new Float32Array(jumlah);
  for (let b = 0; b < jumlah; b++) {
    let l = 255, h = 0;
    for (let k = Math.max(0, b - 1); k <= Math.min(jumlah - 1, b + 1); k++) { l = Math.min(l, lo[k]); h = Math.max(h, hi[k]); }
    ambang[b] = h - l < 24 ? -1 : (l + h) / 2;
  }
  const lebar = [];
  let hitam = false, mulai = 0;
  for (let i = 0; i < n; i++) {
    const t = ambang[(i / blok) | 0];
    const h = garis[i] < t;
    if (h === hitam) continue;
    let batas = i;
    if (i > 0 && garis[i - 1] !== garis[i]) batas = i - 1 + Math.min(1, Math.max(0, (garis[i - 1] - t) / (garis[i - 1] - garis[i])));
    lebar.push(Math.max(0, batas - mulai));
    mulai = batas; hitam = h;
  }
  lebar.push(n - mulai);
  return lebar;
}

function teksDari(kode) {
  let set = { 103: 'A', 104: 'B', 105: 'C' }[kode[0]];
  let geser = '', hasil = '';
  for (const c of kode.slice(1)) {
    const s = geser || set;
    geser = '';
    if (s === 'C') {
      if (c < 100) hasil += String(c).padStart(2, '0');
      else if (c === 100) set = 'B';
      else if (c === 101) set = 'A';
    } else if (c < 96) hasil += String.fromCharCode(s === 'A' && c >= 64 ? c - 64 : c + 32);
    else if (c === 98) geser = s === 'A' ? 'B' : 'A';
    else if (c === 99) set = 'C';
    else if (c === 100 && s === 'A') set = 'B';
    else if (c === 101 && s === 'B') set = 'A';
  }
  return hasil;
}

function bacaLebar(lebar) {
  for (let i = 1; i + 19 < lebar.length + 1; i += 2) { // indeks ganjil = garis hitam
    const awal = cocok(lebar, i, 103, 105);
    if (awal < 0) continue;
    const enam = lebar[i] + lebar[i + 1] + lebar[i + 2] + lebar[i + 3] + lebar[i + 4] + lebar[i + 5];
    if (lebar[i - 1] < enam * 0.35) continue; // zona sunyi di depan
    const kode = [awal];
    for (let j = i + 6; j + 6 < lebar.length; j += 6) {
      if (selisih(lebar, j, POLA_ANGKA[STOP]) < 0.25) {
        const cek = kode.pop();
        let sum = kode[0];
        for (let k = 1; k < kode.length; k++) sum += kode[k] * k;
        if (kode.length > 1 && cek === sum % 103) { const t = teksDari(kode); if (t) return t; }
        break;
      }
      const c = cocok(lebar, j, 0, 102);
      if (c < 0) break;
      kode.push(c);
    }
  }
  return '';
}

/** Baca satu garis kecerahan, dari dua arah. Mengembalikan teks atau ''. */
export function bacaGaris(garis) {
  const l = lebarGaris(garis);
  const teks = bacaLebar(l);
  if (teks) return teks;
  // Terbalik: deret tetap harus diawali dan diakhiri putih.
  if (l.length % 2 === 0) l.push(0);
  return bacaLebar(l.reverse());
}

/**
 * Cari barcode pada gambar RGBA. Beberapa garis mendatar dan tegak diperiksa;
 * hasil baru dipercaya bila dua garis membaca teks yang sama.
 */
export function bacaGambar({ data, width, height }) {
  const lihat = new Map();
  const garisDi = (pos, tegak) => {
    const n = tegak ? height : width;
    const g = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let d = -1; d <= 1; d++) {
        const p = 4 * (tegak ? i * width + pos + d : (pos + d) * width + i);
        s += data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114;
      }
      g[i] = s / 3;
    }
    return g;
  };
  for (const tegak of [false, true]) {
    const lintang = tegak ? width : height;
    if (lintang < 8) continue;
    const jumlah = 24;
    for (let k = 0; k < jumlah; k++) {
      // Mulai dari tengah, lalu melebar ke dua sisi.
      const geser = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
      const pos = Math.min(lintang - 2, Math.max(1, Math.round(lintang * (0.5 + geser / (jumlah + 2)))));
      const t = bacaGaris(garisDi(pos, tegak));
      if (!t) continue;
      const kali = (lihat.get(t) || 0) + 1;
      if (kali >= 2) return t;
      lihat.set(t, kali);
    }
  }
  return '';
}
