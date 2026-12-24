// node rekam.mjs <nama-skenario>   → video/keluaran/<nama>.mp4
import { browser, siapkan, tunggu, wait, BASE, KERJA } from './lib.mjs';
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawnSync, execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const DIR = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(DIR, '..', 'keluaran'); fs.mkdirSync(OUT, { recursive: true });
const { SKENARIO } = await import('./skenario.mjs');
const nama = process.argv[2], sk = SKENARIO[nama]; if (!sk) { console.log(Object.keys(SKENARIO)); process.exit(1); }
const SUARA = 'id-ID-GadisNeural', SR = 48000;
const ff = (a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { maxBuffer: 1 << 30 }); if (r.status) throw Error(String(r.stderr)); return r.stdout; };
const pecah = (t) => t.split(/(?<=[.?!])\s+/).filter(Boolean);
const ucap = {}; // kalimat → PCM
fs.mkdirSync(KERJA + '/suara', { recursive: true });
async function siapSuara(kal) {
  const f = `${KERJA}/suara/${crypto.createHash('md5').update(SUARA + kal).digest('hex')}.mp3`;
  // Ejaan bantu agar istilah dibaca benar.
  const baca = kal.replace(/Rp(\d+)\.(\d+)/g, '$1 ribu $2 rupiah').replace(/\bDDC\b/g, 'D D C').replace(/\bNIS\b/g, 'N I S').replace(/\bNIP\b/g, 'N I P').replace(/\bNPSN\b/g, 'N P S N').replace(/\bIPLM\b/g, 'I P L M').replace(/\bMoU\b/g, 'M O U').replace(/\bSK\b/g, 'S K').replace(/\bCtrl\b/g, 'kontrol').replace(/ → /g, ', ');
  for (let i = 0; i < 4 && !(fs.existsSync(f) && fs.statSync(f).size > 1500); i++) await new Promise((r) => execFile('python', ['-m', 'edge_tts', '--voice', SUARA, '--rate=-3%', '--text', baca, '--write-media', f], () => r()));
  if (!fs.existsSync(f)) throw Error('suara gagal: ' + kal);
  const b = ff(['-i', f, '-ar', SR, '-ac', 1, '-f', 's16le', '-']); let p = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  let a = 0, z = p.length; while (a < z && Math.abs(p[a]) < 250) a++; while (z > a && Math.abs(p[z - 1]) < 250) z--; ucap[kal] = p.slice(Math.max(0, a - 1500), Math.min(p.length, z + 2500));
}
// Lintasan kering: kumpulkan semua kalimat lebih dulu.
if (sk.suara && !process.env.CEPAT) { const s = new Set(); const kering = new Proxy({}, { get: (_, k) => k === 'then' ? undefined : k === 'kata' ? async (t) => pecah(t).forEach((x) => s.add(x)) : k === 'data' ? async () => ({ items: [] }) : async () => undefined }); await sk.jalan(kering);
  const A = [...s]; let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < A.length) await siapSuara(A[i++]); })); }

const CEPAT = !!process.env.CEPAT; const HP = !!sk.hp, L = HP ? [405, 720, 1080 / 405] : sk.suara ? [1280, 640, 1.5] : [1280, 720, 1.5];
const tidur = CEPAT ? (ms) => wait(Math.min(ms, 60)) : wait; const b = await browser(L[2]); await siapkan(b);
await b.cmd('Emulation.setDeviceMetricsOverride', { width: L[0], height: L[1], deviceScaleFactor: 0, mobile: HP });
await b.cmd('Page.setBypassCSP', { enabled: true }); await b.cmd('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(DIR + '/halaman.js', 'utf8') });
const F = `${KERJA}/f-${nama}-${Date.now()}`; fs.mkdirSync(F); const frames = []; const tulis = [];
b.dengar['Page.screencastFrame'] = (p) => { b.cmd('Page.screencastFrameAck', { sessionId: p.sessionId }); const f = `${F}/${frames.length}.jpg`; frames.push([p.metadata.timestamp, f]); tulis.push(fs.promises.writeFile(f, Buffer.from(p.data, 'base64'))); };
const kata = [], bab = []; let habis = 0; 
// Waktu video: bagian "lambat" (gulir) dijalankan 3x lebih pelan lalu dipadatkan, agar bingkainya rapat.
const lambat = []; const LAMBAT = 3; const peta = (w) => { let t = w; for (const [a, z] of lambat) if (w > a) t -= (Math.min(w, z ?? w) - a) * (1 - 1 / LAMBAT); return t; };
const kini = () => peta(Date.now() / 1000); const pelan = async (x) => { const l = [Date.now() / 1000]; lambat.push(l); try { return await b.ev(x); } finally { l[1] = Date.now() / 1000; } };
const gerak = [], klikan = [], sembunyi = []; let kur = [L[0] * .55, L[1] * .6]; const catatKlik = () => klikan.push([kini(), ...kur]);
const J = JSON.stringify;
const r = {
  hp: HP, wait: tidur,
  /** Panggil backend demo langsung, untuk mencari nomor buku yang cocok. */
  data: (x, p) => b.ev(`const {api}=await import('/demo/assets/js/api.js');return await api(${J(x)},${J(p || {})})`),
  /** Narasi: menunggu narasi sebelumnya selesai, lalu berjalan bersama aksi berikutnya. */
  async kata(t) { if (!sk.suara || CEPAT) return; await r.selesai(); for (const k of pecah(t)) { const m = Math.max(kini(), habis); const d = ucap[k].length / SR; kata.push({ m, d, k }); habis = m + d + .3; } },
  async selesai() { const s = (habis - kini()) * 1000; if (s > 0) await tidur(s); },
  bab(j) { bab.push([kini(), j]); },
  async muat() { let h, s = 0; for (let i = 0; i < 100 && s < 3; i++) { await tidur(90); const x = await b.ev(`const m=document.querySelector('#main')||document.body;return m.innerHTML.length+'|'+/Memuat|Memeriksa status|Menyimpan…|Memproses…/.test(m.textContent)`).catch(() => ''); s = x === h && x.endsWith('false') ? s + 1 : 0; h = x; } },
  async sampai(s, blok) { const y = await b.ev(`return __perlu(${J(s)},${J(blok || '')})`); if (y != null) await pelan(`await __anim(__w,${y},${CEPAT ? 20 : HP ? 550 : 480})`); },
  async tunjuk(s, dx) { await tunggu(b, `window.__cari(${J(s)})`, 12000).catch(async (e) => { await b.foto(`${KERJA}/gagal-${nama}.png`); throw e; }); await r.sampai(s); const p = await b.ev(`return __ke(${J(s)},${dx ?? 'undefined'})`);
    const d = Math.hypot(p.x - kur[0], p.y - kur[1]), ms = d < 4 ? 0 : Math.min(850, 280 + d * .7); gerak.push([kini(), ms / 1000, ...kur, p.x, p.y]); kur = [p.x, p.y]; await tidur(ms); await b.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); return p; },
  async klik(s, dx) { const p = await r.tunjuk(s, dx); await tunggu(b, `(()=>{const e=__cari(${J(s)}),h=document.elementFromPoint(${p.x},${p.y});return e&&h&&(e.contains(h)||h.contains(e))})()`, 8000).catch(() => console.log(nama, 'tertutup:', s)); await tidur(160); catatKlik(); for (const type of ['mousePressed', 'mouseReleased']) { await b.cmd('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); await tidur(50); } await tidur(280); await r.muat(); },
  async ketik(s, t, enter) { const p = await r.tunjuk(s, .3); catatKlik(); for (const type of ['mousePressed', 'mouseReleased']) await b.cmd('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); await b.ev(`const e=__cari(${J(s)});e.focus();e.select?.()`); await tidur(120);
    for (const c of t) { await b.cmd('Input.insertText', { text: c }); await tidur(t.length > 40 ? 24 : 46); } if (enter) { await tidur(450); await r.enter(); } },
  async enter() { for (const type of ['rawKeyDown', 'char', 'keyUp']) await b.cmd('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'char' ? '\r' : undefined }); await tidur(300); await r.muat(); },
  async pilih(s, v) { await r.tunjuk(s, .7); catatKlik(); await tidur(260); await b.ev(`__isi(${J(s)},${J(v)})`); await tidur(350); await r.muat(); },
  async lihat(s, blok) { await tunggu(b, `window.__cari(${J(s)})`, 12000); await r.sampai(s, blok || 'start'); },
  async gulir(dy, ms = 700) { await pelan(`const w=document.scrollingElement;await __anim(w,w.scrollTop+${dy},${CEPAT ? 30 : ms})`); },
  async jatuh(ms, sampai) { await pelan(`const w=document.scrollingElement;await __anim(w,${sampai || 1e9},${CEPAT ? 60 : ms})`); },
  async atas() { await pelan(`await __anim(document.scrollingElement,0,500)`); },
  async menu(grup, item, judul) { if (HP) await r.atas(); r.bab(judul || item || grup); if (HP) { await r.klik('#menuToggle'); await tidur(350); }
    if (item) { const buka = await b.ev(`return __cari(${J('.nav-group summary|' + grup)}).parentElement.open`); if (!buka) { await r.klik('.nav-group summary|' + grup); await tidur(250); } const kunci = await b.ev(`const g=__cari(${J('.nav-group summary|' + grup)}).closest('li');const a=[...g.querySelectorAll('.nav-link')].find(x=>x.textContent.trim()===${J(item)});if(!a)throw Error('menu? '+${J(item)});a.dataset.rk='1';return 1`); void kunci; await r.klik('.nav-link[data-rk="1"]'); }
    else await r.klik('.nav > li > a.nav-top|' + grup); await r.muat(); await b.ev(`scrollTo(0,0)`); },
  async cetak(s, ms = 3500) { await r.klik(s); const sb = [kini(), 1e12]; sembunyi.push(sb); await tunggu(b, `document.querySelector('#rkGelap')`, 15000); await tidur(ms * .45); await pelan(`return await __geserKertas(${CEPAT ? 20 : 1500})`); await tidur(ms * .4); await r.selesai(); await b.ev(`await __tutupKertas()`); sb[1] = kini(); await tidur(250); },
  async kartu(o) { if (o) sembunyi.push([kini(), 1e12]); await b.ev(`await __kartu(${J(o || null)})`); if (!o) sembunyi.at(-1)[1] = kini(); },
  ev: (x) => b.ev(x), async tutupDialog() { await r.klik('dialog[open] button|Batal'); },
  /** Isi formulir dialog: [nama, nilai] diketik; [nama, nilai, 1] dipilih/diisi langsung. */
  async isi(daftar) { for (const [n, v, p] of daftar) await r[p ? 'pilih' : 'ketik'](`dialog[open] [name="${n}"]`, v); },
  async simpan() { await r.klik('dialog[open] [type=submit]'); await tidur(700); const m = await b.ev(`const a=[...document.querySelectorAll('dialog[open] .form-alert')].pop();return a&&!a.hidden?a.textContent:''`); if (m) throw Error('formulir ditolak: ' + m); },
  foto: (n) => b.foto(`${KERJA}/${n}.png`),
};
await b.cmd('Page.navigate', { url: 'about:blank' }); await wait(200); if (sk.mulai) await b.cmd('Page.addScriptToEvaluateOnNewDocument', { source: `for(const S of [localStorage,sessionStorage])for(const k of Object.keys(S))if(/sess/i.test(k))S.removeItem(k)` }); await b.cmd('Page.navigate', { url: BASE + (sk.mulai || '#/dashboard') }); await tunggu(b, sk.mulai ? `document.querySelector('form')` : `document.querySelector('.sidebar')`, 60000); await wait(1200); await r.muat();
if (sk.awal) await sk.awal(r);
const mulai = Date.now();
if (!CEPAT) await b.cmd('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: 1920, maxHeight: 1920, everyNthFrame: 1 }); await wait(300);
let gagal; try { await sk.jalan(r); await r.selesai(); await wait(sk.suara ? 900 : 1500); } catch (e) { gagal = e; await b.foto(`${KERJA}/gagal-${nama}.png`); console.log(nama, 'GAGAL', e.message); }
const akhir = kini(); await b.cmd('Page.stopScreencast'); await wait(200); await Promise.all(tulis); await b.tutup();
console.log(nama, 'rekam', ((Date.now() - mulai) / 1000).toFixed(0) + 's', 'frame', frames.length, 'galat halaman', b.errs.slice(0, 3)); if (gagal) process.exit(1); if (CEPAT) process.exit(0);

// ---- Rakit
const acak = frames.filter((f, i) => i && f[0] < frames[i - 1][0]).length; frames.sort((x, y) => x[0] - y[0]); // bingkai kadang datang tidak berurutan
for (const f of frames) f[0] = peta(f[0]);
const t0 = frames[0][0], D = akhir - t0; const jam = (s) => { s = Math.max(0, s); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
fs.writeFileSync(`${F}/daftar.txt`, 'ffconcat version 1.0\n' + frames.map(([t, f], i) => `file '${path.basename(f)}'\nduration ${Math.max(.001, (frames[i + 1]?.[0] ?? akhir) - t).toFixed(4)}`).join('\n') + `\nfile '${path.basename(frames.at(-1)[1])}'\n`);
const Z = L[2], hal = [1920, 1080], P = HP ? [1080, 1920] : hal, A = [];
const baris = (l, a, z, g, t) => A.push(`Dialogue: ${l},${jam(a)},${jam(z)},${g},,0,0,0,,${t}`), n1 = (x) => (x * Z).toFixed(1);
{ // kursor (laptop: panah, HP: titik sentuh)
  const bentuk = HP ? '{\\an5\\bord3\\3c&HFFFFFF&\\1c&H4A2514&\\1a&H70&\\p1}m 0 32 b 0 14 14 0 32 0 b 50 0 64 14 64 32 b 64 50 50 64 32 64 b 14 64 0 50 0 32' : '{\\an7\\bord2.4\\3c&HFFFFFF&\\1c&H111111&\\shad2\\4a&H90&\\p1}m 0 0 l 0 35 l 8.5 27.5 l 14 41 l 20.5 38 l 14.8 25 l 26 25';
  let p = [L[0] * .55, L[1] * .6], t = 0; const diam = (a, z) => { for (const [x, y] of sembunyi) { const s0 = x - t0, s1 = y - t0; if (a < s1 && z > s0) { if (a < s0) diam(a, s0); if (z > s1) diam(s1, z); return; } } if (z > a + .005) baris(5, a, z, 'Kur', `{\\pos(${n1(p[0])},${n1(p[1])})}${bentuk}`); };
  const e = (q) => q < .5 ? 2 * q * q : 1 - 2 * (1 - q) ** 2;
  for (const [m, d, x1, y1, x2, y2] of gerak) { const a = m - t0; if (!d) continue; diam(t, a); const N = Math.max(4, Math.round(d * 30)); for (let i = 0; i < N; i++) { const q = e((i + 1) / N); p = [x1 + (x2 - x1) * q, y1 + (y2 - y1) * q]; diam(a + d * i / N, a + d * (i + 1) / N); } p = [x2, y2]; t = a + d; }
  diam(t, D); for (const [m, x, y] of klikan) baris(4, m - t0, m - t0 + .5, 'Kur', `{\\an5\\pos(${n1(x)},${n1(y)})\\fscx30\\fscy30\\1a&H40&\\bord3\\1c&H00B7F5&\\3c&H00B7F5&\\t(0,480,\\fscx${HP ? 170 : 120}\\fscy${HP ? 170 : 120}\\1a&HFF&\\3a&HFF&)\\p1}m 0 32 b 0 14 14 0 32 0 b 50 0 64 14 64 32 b 64 50 50 64 32 64 b 14 64 0 50 0 32`);
}
const masuk = ['-f', 'concat', '-safe', '0', '-i', `${F}/daftar.txt`];
if (sk.suara) {
  const pcm = new Int16Array(Math.ceil(D * SR)); for (const x of kata) { const o = Math.max(0, Math.round((x.m - t0) * SR)); pcm.set(ucap[x.k].subarray(0, Math.max(0, pcm.length - o)), o); }
  fs.writeFileSync(`${F}/suara.pcm`, Buffer.from(pcm.buffer)); masuk.push('-f', 's16le', '-ar', SR, '-ac', 1, '-i', `${F}/suara.pcm`);
  const bungkus = (s) => { if (s.length <= 88) return s; const p = s.lastIndexOf(' ', Math.ceil(s.length / 2) + 6); return s.slice(0, p) + '\\N' + s.slice(p + 1); };
  bab.forEach(([t, j], i) => baris(2, t - t0, (bab[i + 1]?.[0] ?? akhir) - t0, 'Bab', `{\\pos(34,968)}${j}`));
  kata.forEach((x, i) => { const s = bungkus(x.k); baris(2, x.m - t0, Math.min(x.m - t0 + x.d + .28, (kata[i + 1]?.m ?? 1e9) - t0), 'Teks', `{\\pos(960,1030)${s.includes('\\N') ? '\\fs32' : ''}}${s}`); });
} else masuk.push('-f', 'lavfi', '-i', `anullsrc=r=${SR}:cl=stereo`);
const gaya = 'Segoe UI,'; fs.writeFileSync(`${F}/teks.ass`, `[Script Info]\nPlayResX: ${P[0]}\nPlayResY: ${P[1]}\nWrapStyle: 2\nYCbCr Matrix: TV.709\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Alignment, MarginL, MarginR, MarginV, BorderStyle, Outline, Shadow\nStyle: Teks,${gaya}37,&H00FFFFFF,&H00000000,&H00000000,0,5,0,0,0,1,0,0\nStyle: Bab,${gaya}24,&H0042C5F5,&H00000000,&H00000000,1,7,0,0,0,1,0,0\nStyle: Kur,${gaya}20,&H00FFFFFF,&H00000000,&H00000000,0,7,0,0,0,1,0,0\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` + A.join('\n'));
const vf = `fps=30,scale=${P[0]}:-2:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709${sk.suara ? ',pad=1920:1080:0:0:color=0x14254a' : ''},ass='${`${F}/teks.ass`.replace(/\\/g, '/').replace(':', '\\:')}'`;
const out = `${OUT}/${nama}.mp4`;
ff([...masuk, '-map', '0:v', '-map', '1:a', '-t', D.toFixed(3), '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', sk.suara ? 25 : 19, '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-g', 150, '-c:a', 'aac', '-b:a', sk.suara ? '80k' : '64k', '-movflags', '+faststart', out]);
fs.writeFileSync(`${OUT}/${nama}.json`, JSON.stringify({ detik: +D.toFixed(1), bab: bab.map(([t, j]) => [Math.max(0, Math.floor(t - t0)), j]), kalimat: kata.map((x) => [+(x.m - t0).toFixed(1), x.k]) }, null, 1));
fs.rmSync(F, { recursive: true, force: true });
const jml = frames.reduce((n, [t], i) => n + Math.max(.001, (frames[i + 1]?.[0] ?? akhir) - t), 0); console.log(nama, 'bingkai tak urut', acak, 'jumlah durasi', jml.toFixed(2), 'seharusnya', D.toFixed(2));
console.log(nama, 'jadi', D.toFixed(0) + 's', (fs.statSync(out).size / 1e6).toFixed(1) + 'MB', 'fps rata', (frames.length / D).toFixed(1)); process.exit(0);
