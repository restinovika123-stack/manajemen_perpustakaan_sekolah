// Build file Apps Script satu-file:
//   dist/Code.gs  — untuk template spreadsheet sekolah (apps-script/*.gs)
//   dist/Pusat.gs — untuk spreadsheet Pusat Lisensi milik penyedia
//                   (modul bersama dari apps-script/ + central-script/*.gs)
//
// URL Pusat Lisensi dibaca dari build.config.json ("licenseServerUrl") dan
// disisipkan ke APP.LICENSE_SERVER_URL pada dist/Code.gs.
//
//   node tools/build-gs.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const SCHOOL = path.join(root, 'apps-script');
const CENTRAL = path.join(root, 'central-script');
const OUT = path.join(root, 'dist');

// Modul sekolah yang juga dipakai Pusat.
export const SHARED = ['SchemaCommon.gs', 'Util.gs', 'Db.gs', 'Log.gs', 'Auth.gs', 'Users.gs', 'Http.gs'];

const configFile = path.join(root, 'build.config.json');
const buildConfig = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
const licenseUrl = String(buildConfig.licenseServerUrl || '');
if (licenseUrl && !/^https:\/\/script\.google\.com\/(macros|a\/macros\/[A-Za-z0-9.-]+)\/s\/[A-Za-z0-9_-]+\/exec$/.test(licenseUrl)) {
  console.error('build.config.json: licenseServerUrl harus URL Web App Apps Script berakhiran /exec');
  process.exit(1);
}

function versionOf(configSource) {
  return (configSource.match(/VERSION:\s*'([^']+)'/) || [])[1] || '?';
}

function bundle(title, sources, howTo) {
  const config = sources.find((s) => s.name === 'Config.gs');
  let code = `/**
 * ${title} v${versionOf(config.text)}
 * File gabungan hasil build (tools/build-gs.mjs). Jangan diedit langsung;
 * ubah sumbernya di repositori lalu build ulang.
 *
 * ${howTo}
 */
`;
  for (const s of sources) {
    code += `\n// ============================================================\n// ${s.label}\n// ============================================================\n\n`;
    code += s.text.trimEnd() + '\n';
  }
  return code;
}

const read = (dir, name) => ({ name, label: `${path.basename(dir)}/${name}`, text: fs.readFileSync(path.join(dir, name), 'utf8') });
const configFirst = (a, b) => (a.name === 'Config.gs' ? -1 : b.name === 'Config.gs' ? 1 : a.name.localeCompare(b.name));

// ---- Code.gs (sekolah) ----
const schoolSources = fs.readdirSync(SCHOOL).filter((f) => f.endsWith('.gs')).map((f) => read(SCHOOL, f)).sort(configFirst);
const cfg = schoolSources.find((s) => s.name === 'Config.gs');
if (!/LICENSE_SERVER_URL: ''/.test(cfg.text)) {
  console.error("apps-script/Config.gs harus berisi LICENSE_SERVER_URL: '' (diisi saat build).");
  process.exit(1);
}
cfg.text = cfg.text.replace("LICENSE_SERVER_URL: ''", `LICENSE_SERVER_URL: '${licenseUrl}'`);
const frontendUrl = String(buildConfig.frontendUrl || '').replace(/\/+$/, '');
if (frontendUrl && !/^https:\/\/[A-Za-z0-9.-]+(\/[A-Za-z0-9._~\/-]*)?$/.test(frontendUrl)) {
  console.error('build.config.json: frontendUrl harus alamat https aplikasi, mis. https://pustaka-sekolah.pages.dev');
  process.exit(1);
}
if (!/APP_URL: ''/.test(cfg.text)) {
  console.error("apps-script/Config.gs harus berisi APP_URL: '' (diisi saat build).");
  process.exit(1);
}
cfg.text = cfg.text.replace("APP_URL: ''", `APP_URL: '${frontendUrl}'`);
const code = bundle('Pustaka Sekolah — backend sekolah', schoolSources,
  'Cara pasang: buat salinan template dari penyedia aplikasi (kode ini sudah terpasang),\n * lalu menu "Pustaka Sekolah" → "1. Siapkan Database".');

// ---- Pusat.gs ----
const centralSources = [
  ...fs.readdirSync(CENTRAL).filter((f) => f.endsWith('.gs')).map((f) => read(CENTRAL, f)),
  ...SHARED.map((f) => read(SCHOOL, f)),
].sort(configFirst);
const pusat = bundle('Pustaka Sekolah — Pusat Lisensi (khusus penyedia aplikasi)', centralSources,
  'Cara pasang: spreadsheet baru milik penyedia → Ekstensi → Apps Script → tempel file ini →\n * Simpan → muat ulang → menu "Pusat Lisensi" → "1. Siapkan Pusat" → Deploy Web App.');

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'Code.gs'), code);
fs.writeFileSync(path.join(OUT, 'Pusat.gs'), pusat);
fs.copyFileSync(path.join(SCHOOL, 'appsscript.json'), path.join(OUT, 'appsscript.json'));
console.log(`dist/Code.gs  (${schoolSources.length} modul, ${(code.length / 1024).toFixed(1)} KB) — lisensi: ${licenseUrl ? 'aktif' : 'TIDAK DIPERIKSA (licenseServerUrl kosong)'} · tombol "Buka aplikasi": ${frontendUrl || 'NONAKTIF (frontendUrl kosong)'}`);
console.log(`dist/Pusat.gs (${centralSources.length} modul, ${(pusat.length / 1024).toFixed(1)} KB)`);

// ---- Berkas pembaruan untuk sekolah (disajikan frontend: /pembaruan/Code.gs) ----
// Halaman "Pembaruan Aplikasi" membandingkan versi server sekolah dengan RILIS.version
// dan menyalin Code.gs terbaru ke clipboard petugas.
const pembaruanDir = path.join(root, 'frontend', 'pembaruan');
fs.mkdirSync(pembaruanDir, { recursive: true });
fs.writeFileSync(path.join(pembaruanDir, 'Code.gs'), code);
const rilisVersion = versionOf(cfg.text);
fs.writeFileSync(path.join(root, 'frontend', 'assets', 'js', 'rilis.js'),
  `// File hasil build (tools/build-gs.mjs) — JANGAN diedit.\nexport const RILIS = { version: '${rilisVersion}', ukuranKB: ${Math.round(code.length / 1024)} };\n`);
console.log(`frontend/pembaruan/Code.gs + assets/js/rilis.js (versi ${rilisVersion})`);

// ---- Modul browser untuk halaman demo (frontend/assets/js/demo/gas-bundle.js) ----
// Kode backend sekolah yang sama dibungkus sebagai fungsi ES module; layanan Google
// (SpreadsheetApp, dst.) diberikan oleh demo/gas-env.js. Tanpa eval, aman untuk CSP.
const GAS_GLOBALS = ['SpreadsheetApp', 'Utilities', 'CacheService', 'LockService', 'PropertiesService', 'ContentService',
  'UrlFetchApp', 'DriveApp', 'ScriptApp', 'HtmlService', 'Session', 'console'];
const topNames = [...new Set([...code.matchAll(/^(?:function\s+([A-Za-z_$][\w$]*)|var\s+([A-Za-z_$][\w$]*))/gm)].map((m) => m[1] || m[2]))];
const demoBundle = `// File hasil build (tools/build-gs.mjs) — JANGAN diedit. Sumber: apps-script/*.gs
// Backend sekolah untuk halaman /demo, dijalankan di browser di atas gas-env.js.
/* eslint-disable */
export function loadGas(G) {
  const { ${GAS_GLOBALS.join(', ')} } = G;
${code}
  return { ${topNames.join(', ')} };
}
`;
const demoDir = path.join(root, 'frontend', 'assets', 'js', 'demo');
fs.mkdirSync(demoDir, { recursive: true });
fs.writeFileSync(path.join(demoDir, 'gas-bundle.js'), demoBundle);
console.log(`frontend/assets/js/demo/gas-bundle.js (${topNames.length} nama, ${(demoBundle.length / 1024).toFixed(1)} KB)`);
