// Alat rekam layar aplikasi demo (Edge headless lewat CDP). Butuh server lokal: npm-free `node tools/dev-server.mjs`.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
export const BASE = 'http://localhost:8787/demo/';
export const KERJA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'kerja');
fs.mkdirSync(KERJA, { recursive: true });
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function browser(dsf = 1) {
  const prof = fs.mkdtempSync(path.join(KERJA, 'edge-'));
  const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--lang=id', '--accept-lang=id-ID,id', '--hide-scrollbars',
    '--force-color-profile=srgb', `--force-device-scale-factor=${dsf}`, '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });
  let port; for (let i = 0; i < 80 && !port; i++) { await wait(150); try { port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* belum siap */ } }
  let t; for (let i = 0; i < 40 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); } catch { /* */ } if (!t) await wait(150); }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let n = 0; const p = {}, dengar = {}, errs = [];
  const cmd = (method, params = {}) => new Promise((r) => { p[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { p[m.id]?.(m); delete p[m.id]; } else dengar[m.method]?.(m.params); };
  dengar['Runtime.exceptionThrown'] = (x) => errs.push(x.exceptionDetails.exception?.description || x.exceptionDetails.text);
  const ev = async (x) => { const r = await cmd('Runtime.evaluate', { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw Error(r.result.exceptionDetails.exception?.description + '\n' + x.slice(0, 300)); return r.result?.result.value; };
  await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Emulation.setFocusEmulationEnabled', { enabled: true });
  return { cmd, ev, errs, dengar, foto: async (f) => fs.writeFileSync(f, Buffer.from((await cmd('Page.captureScreenshot')).result.data, 'base64')),
    tutup: async () => { cmd('Browser.close'); await wait(900); edge.kill(); await wait(300); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); } catch { /* */ } } };
}
export async function tunggu(b, x, ms = 30000) { const t = Date.now(); while (Date.now() - t < ms) { if (await b.ev(`return !!(${x})`).catch(() => false)) return; await wait(80); } throw Error('tidak muncul: ' + x); }

/** Siapkan data demo sekali, lalu pakai ulang untuk setiap rekaman. */
export async function siapkan(b) {
  const f = path.join(KERJA, 'data-demo.json');
  if (fs.existsSync(f)) {
    await b.cmd('Page.navigate', { url: 'http://localhost:8787/info/syarat.html' }); await wait(500);
    const r = await fetch('http://localhost:8787/info/syarat.html'); await r.text();
    await b.ev(`const d=${fs.readFileSync(f, 'utf8')};for(const k in d.l)localStorage.setItem(k,d.l[k]);for(const k in d.s)sessionStorage.setItem(k,d.s[k])`);
    return;
  }
  await b.cmd('Page.navigate', { url: BASE + '#/dashboard' });
  await tunggu(b, `document.querySelector('.sidebar')||document.querySelector('[name=password]')?.value`, 90000);
  if (!await b.ev(`return !!document.querySelector('.sidebar')`)) { await wait(800); await b.ev(`document.querySelector('form [type=submit]').click()`); await tunggu(b, `document.querySelector('.sidebar')`, 90000); }
  await wait(1500);
  fs.writeFileSync(f, await b.ev(`const o=s=>Object.fromEntries(Object.keys(s).map(k=>[k,s.getItem(k)]));return JSON.stringify({l:o(localStorage),s:o(sessionStorage)})`));
}
