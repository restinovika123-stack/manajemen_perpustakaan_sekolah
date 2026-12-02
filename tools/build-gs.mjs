// Gabungkan apps-script/*.gs menjadi satu file dist/Code.gs untuk dibagikan ke sekolah.
// Sekolah cukup menempel satu file ini di Apps Script spreadsheet mereka.
//   node tools/build-gs.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const src = path.join(root, 'apps-script');
const out = path.join(root, 'dist');

// Config pertama (berisi @OnlyCurrentDoc dan konstanta), sisanya alfabetis.
const files = fs.readdirSync(src).filter((f) => f.endsWith('.gs')).sort((a, b) =>
  a === 'Config.gs' ? -1 : b === 'Config.gs' ? 1 : a.localeCompare(b));

const config = fs.readFileSync(path.join(src, 'Config.gs'), 'utf8');
const version = (config.match(/VERSION:\s*'([^']+)'/) || [])[1] || '?';

let code = `/**
 * Pustaka Sekolah — backend Apps Script v${version}
 * File gabungan hasil build (tools/build-gs.mjs). Jangan diedit langsung;
 * ubah file di folder apps-script/ lalu build ulang.
 *
 * Cara pasang: Spreadsheet → Ekstensi → Apps Script → hapus isi Code.gs →
 * tempel seluruh isi file ini → Simpan → muat ulang spreadsheet →
 * menu "Pustaka Sekolah" → "1. Siapkan Database".
 */
`;
for (const f of files) {
  code += `\n// ============================================================\n// ${f}\n// ============================================================\n\n`;
  code += fs.readFileSync(path.join(src, f), 'utf8').trimEnd() + '\n';
}

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'Code.gs'), code);
fs.copyFileSync(path.join(src, 'appsscript.json'), path.join(out, 'appsscript.json'));
console.log(`dist/Code.gs ditulis (${files.length} file, v${version}, ${(code.length / 1024).toFixed(1)} KB).`);
