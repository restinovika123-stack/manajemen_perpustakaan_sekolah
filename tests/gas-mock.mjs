// Tiruan minimal layanan Google Apps Script untuk menguji kode backend di Node.
// Setiap panggilan createBackend() menghasilkan "spreadsheet sekolah" terpisah
// (global scope, Script Properties, cache, dan data sendiri) — sama seperti
// setiap sekolah yang men-deploy salinan template-nya sendiri.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT_DIR = path.join(__dirname, '..', 'apps-script');

const toSigned = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
const toBuffer = (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : Buffer.from(v.map((b) => b & 0xff)));

class Range {
  constructor(sheet, row, col, nr, nc) {
    if (row < 1 || col < 1 || row + nr - 1 > sheet.maxRows || col + nc - 1 > sheet.maxCols) {
      throw new Error(`Range di luar dimensi sheet ${sheet.name}: r${row} c${col} ${nr}x${nc}`);
    }
    Object.assign(this, { sheet, row, col, nr, nc });
  }
  getValues() {
    const out = [];
    for (let r = 0; r < this.nr; r++) {
      const src = this.sheet.data[this.row - 1 + r] || [];
      const line = [];
      for (let c = 0; c < this.nc; c++) {
        const v = src[this.col - 1 + c];
        line.push(v === undefined || v === null ? '' : v);
      }
      out.push(line);
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  setValues(values) {
    if (values.length !== this.nr || values.some((r) => r.length !== this.nc)) {
      throw new Error('Dimensi setValues tidak cocok dengan range');
    }
    for (let r = 0; r < this.nr; r++) {
      const idx = this.row - 1 + r;
      while (this.sheet.data.length <= idx) this.sheet.data.push([]);
      for (let c = 0; c < this.nc; c++) {
        const v = values[r][c];
        if (v !== null && typeof v === 'object' && !(v instanceof Date)) throw new Error('Nilai sel tidak boleh objek');
        this.sheet.data[idx][this.col - 1 + c] = v;
      }
    }
    this.sheet.writes++;
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  setNumberFormat() { return this; }
  setNumberFormats() { return this; }
  setFontWeight() { return this; }
}

class Sheet {
  constructor(name) {
    this.name = name;
    this.data = [];
    this.maxRows = 1000;
    this.maxCols = 26;
    this.writes = 0;
  }
  getName() { return this.name; }
  getLastRow() {
    for (let r = this.data.length - 1; r >= 0; r--) {
      if ((this.data[r] || []).some((v) => v !== '' && v !== undefined && v !== null)) return r + 1;
    }
    return 0;
  }
  getLastColumn() {
    let max = 0;
    for (const row of this.data) {
      for (let c = (row || []).length - 1; c >= 0; c--) {
        if (row[c] !== '' && row[c] !== undefined && row[c] !== null) { max = Math.max(max, c + 1); break; }
      }
    }
    return max;
  }
  getMaxRows() { return this.maxRows; }
  getMaxColumns() { return this.maxCols; }
  insertRowsAfter(_after, n) { this.maxRows += n; }
  insertColumnsAfter(_after, n) { this.maxCols += n; }
  getRange(row, col, nr = 1, nc = 1) { return new Range(this, row, col, nr, nc); }
  deleteRow(r) { this.data.splice(r - 1, 1); this.maxRows--; }
  setFrozenRows() {}
  /** Bantuan tes: baris sebagai objek berdasarkan header. */
  rowsAsObjects() {
    const [header, ...rows] = this.data;
    return rows.filter((r) => r && r.some((v) => v !== '')).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
  }
}

class Spreadsheet {
  constructor() { this.sheets = new Map(); }
  getSheetByName(n) { return this.sheets.get(n) || null; }
  insertSheet(n) {
    if (this.sheets.has(n)) throw new Error('Sheet sudah ada');
    const s = new Sheet(n);
    this.sheets.set(n, s);
    return s;
  }
  getSheets() { return [...this.sheets.values()]; }
  deleteSheet(s) { for (const [k, v] of this.sheets) if (v === s) this.sheets.delete(k); }
}

function makeCache(clock) {
  const store = new Map();
  return {
    store,
    get(k) {
      const e = store.get(k);
      if (!e) return null;
      if (e.exp <= clock.now()) { store.delete(k); return null; }
      return e.v;
    },
    put(k, v, ttl = 600) {
      if (typeof v !== 'string') throw new Error('Cache hanya menyimpan string');
      if (v.length > 100 * 1024) throw new Error('Nilai cache > 100KB');
      store.set(k, { v, exp: clock.now() + ttl * 1000 });
    },
    remove(k) { store.delete(k); },
  };
}

/**
 * opts.bundle   : path ke satu file gabungan (dist/Code.gs / dist/Pusat.gs) alih-alih folder apps-script/.
 * opts.urlFetch : fungsi tiruan untuk UrlFetchApp.fetch.
 */
export function createBackend(opts = {}) {
  const ss = new Spreadsheet();
  const props = new Map();
  const clock = { offsetMs: 0, now() { return Date.now() + this.offsetMs; } };
  const cache = makeCache(clock);
  const lockState = { held: 0, acquired: 0 };
  const triggers = [];
  const logs = [];

  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(clock.now());
      else super(...args);
    }
    static now() { return clock.now(); }
  }

  const context = {
    console: {
      log: (...a) => logs.push(['log', a.join(' ')]),
      error: (...a) => logs.push(['error', a.join(' ')]),
      warn: (...a) => logs.push(['warn', a.join(' ')]),
    },
    Date: FakeDate,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      flush: () => {},
      getUi: () => { throw new Error('UI tidak tersedia dalam tes'); },
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (alg, value) => toSigned(crypto.createHash(alg).update(toBuffer(value)).digest()),
      computeHmacSha256Signature: (value, key) =>
        toSigned(crypto.createHmac('sha256', toBuffer(key)).update(toBuffer(value)).digest()),
      newBlob: (str) => ({ getBytes: () => toSigned(Buffer.from(String(str), 'utf8')) }),
      formatDate: (date, tz, fmt) => {
        if (fmt !== 'yyyy-MM-dd') throw new Error('Format tanggal belum didukung mock: ' + fmt);
        return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
      },
    },
    CacheService: { getScriptCache: () => cache },
    LockService: {
      getScriptLock: () => ({
        waitLock() { lockState.held++; lockState.acquired++; },
        tryLock() { lockState.held++; lockState.acquired++; return true; },
        releaseLock() { lockState.held--; },
        hasLock() { return lockState.held > 0; },
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.has(k) ? props.get(k) : null),
        setProperty: (k, v) => { props.set(k, String(v)); },
        deleteProperty: (k) => { props.delete(k); },
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (s) => ({ content: s, mime: 'text/plain', setMimeType(m) { this.mime = m; return this; }, getContent() { return this.content; } }),
    },
    // opts.urlFetch(url, options) → { code, body }. Default: jaringan tidak tersedia.
    UrlFetchApp: {
      fetch: (url, options) => {
        if (!opts.urlFetch) throw new Error('Jaringan tidak tersedia (mock)');
        const r = opts.urlFetch(url, options);
        return { getResponseCode: () => r.code, getContentText: () => r.body };
      },
    },
    ScriptApp: {
      getProjectTriggers: () => triggers,
      newTrigger: (fn) => {
        const b = { timeBased: () => b, everyDays: () => b, atHour: () => b, create: () => { triggers.push({ getHandlerFunction: () => fn }); } };
        return b;
      },
      getService: () => ({ getUrl: () => '' }),
    },
  };
  vm.createContext(context);

  if (opts.bundle) {
    vm.runInContext(fs.readFileSync(opts.bundle, 'utf8'), context, { filename: path.basename(opts.bundle) });
  } else {
    const files = fs.readdirSync(SCRIPT_DIR).filter((f) => f.endsWith('.gs')).sort().reverse();
    // Sengaja dimuat dalam urutan terbalik untuk memastikan kode tidak bergantung pada urutan file.
    for (const f of files) {
      vm.runInContext(fs.readFileSync(path.join(SCRIPT_DIR, f), 'utf8'), context, { filename: f });
    }
  }

  /** Simulasikan POST dari frontend; mengembalikan JSON hasil parse. */
  function call(action, payload = {}, token, requestId) {
    const body = JSON.stringify({ action, payload, token, requestId });
    const out = context.doPost({ postData: { contents: body, type: 'text/plain' } });
    if (out.mime !== 'application/json') throw new Error('Respons bukan JSON');
    return JSON.parse(out.getContent());
  }

  return { context, ss, props, cache, clock, lockState, triggers, logs, call };
}
