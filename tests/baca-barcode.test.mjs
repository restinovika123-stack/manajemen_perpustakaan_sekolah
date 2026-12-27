// Pembaca barcode kamera: barcode yang dicetak aplikasi harus terbaca kembali, juga saat buram, miring, atau berbayang.
import test from 'node:test';
import assert from 'node:assert/strict';
import { barcodeSvg } from '../frontend/assets/js/barcode.js';
import { bacaGambar } from '../frontend/assets/js/baca-barcode.js';

/** Gambar label seperti hasil kamera. modul = lebar garis tersempit dalam piksel; miring dalam derajat. */
function foto(teks, { modul = 3, miring = 0, buram = 0, derau = 0, bayang = 0, W = 1100, H = 400, putar = false } = {}) {
  const svg = barcodeSvg(teks, { module: 1, height: 40 });
  const total = +/viewBox="0 0 ([\d.]+)/.exec(svg)[1];
  const garis = [...svg.matchAll(/<rect x="([\d.]+)" y="0" width="([\d.]+)"/g)].map((m) => [+m[1], +m[1] + +m[2]]);
  // Peta modul → hitam, agar tidak mencari di semua garis untuk setiap piksel.
  const hitam = new Uint8Array(Math.ceil(total) + 1);
  for (const [p, q] of garis) hitam.fill(1, Math.round(p), Math.round(q));
  const a = (miring * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  let acak = 7; const rnd = () => ((acak = (acak * 16807) % 2147483647) / 2147483647) - 0.5;
  const abu = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0;
    for (let k = 0; k < 4; k++) {
      const dx = x + (k + 0.5) / 4 - W / 2, dy = y - H / 2;
      const u = (dx * cos + dy * sin) / modul + total / 2, v = (-dx * sin + dy * cos);
      s += Math.abs(v) < 90 && hitam[Math.floor(u)] ? 40 : 215;
    }
    abu[y * W + x] = s / 4;
  }
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let d = -buram; d <= buram; d++) if (x + d >= 0 && x + d < W) { s += abu[y * W + x + d]; n++; }
    const g = (s / n) * (1 - (bayang * x) / W) + rnd() * derau;
    const p = 4 * (y * W + x); data[p] = data[p + 1] = data[p + 2] = g; data[p + 3] = 255;
  }
  if (!putar) return { data, width: W, height: H };
  const r = new Uint8ClampedArray(data.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) r[4 * (x * H + (H - 1 - y)) + k] = data[4 * (y * W + x) + k];
  return { data: r, width: H, height: W };
}

const KODE = ['0001/PUS/2026', '10234', '0051234567', 'PJ-2026-0001'];

test('kartu dan label buku terbaca kembali', () => { for (const k of KODE) assert.equal(bacaGambar(foto(k)), k); });
test('terbaca pada resolusi rendah, terbalik, dan tegak', () => {
  for (const k of KODE) {
    assert.equal(bacaGambar(foto(k, { modul: 2.1 })), k, `kecil ${k}`);
    assert.equal(bacaGambar(foto(k, { miring: 180 })), k, `terbalik ${k}`);
    assert.equal(bacaGambar(foto(k, { putar: true })), k, `tegak ${k}`);
  }
});
test('terbaca saat miring, buram, berbintik, dan berbayang', () => {
  for (const k of KODE) {
    assert.equal(bacaGambar(foto(k, { miring: 8, derau: 25 })), k, `miring ${k}`);
    assert.equal(bacaGambar(foto(k, { modul: 3.3, buram: 1, derau: 15 })), k, `buram ${k}`);
    assert.equal(bacaGambar(foto(k, { bayang: 0.6 })), k, `bayang ${k}`);
  }
});
test('tidak mengarang kode dari gambar acak atau barcode terpotong', () => {
  let a = 3; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 15; n++) {
    const data = new Uint8ClampedArray(700 * 200 * 4), kol = Array.from({ length: 700 }, () => 0);
    let g = 0; for (let x = 0; x < 700;) { const w = 2 + ((rnd() * 9) | 0); for (let i = 0; i < w && x < 700; i++) kol[x++] = g ? 220 : 30; g = !g; }
    for (let i = 0; i < 700 * 200; i++) data[4 * i] = data[4 * i + 1] = data[4 * i + 2] = kol[i % 700];
    assert.equal(bacaGambar({ data, width: 700, height: 200 }), '');
  }
  assert.equal(bacaGambar(foto('0001/PUS/2026', { modul: 6, W: 700 })), '');
});
