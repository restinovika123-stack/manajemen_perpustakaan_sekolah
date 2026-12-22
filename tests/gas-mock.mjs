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

/** Penghitung panggilan layanan (untuk mengukur jumlah round-trip ke Sheets). */
export const IO = { read: 0, write: 0, meta: 0, prop: 0, reset() { this.read = this.write = this.meta = this.prop = 0; } };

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
    IO.read++;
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
    IO.write++;
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  clearContent() { return this.setValues(Array.from({ length: this.nr }, () => Array(this.nc).fill(''))); }
  setNumberFormat() { return this; }
  setNumberFormats() { IO.write++; return this; }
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
    IO.meta++;
    for (let r = this.data.length - 1; r >= 0; r--) {
      if ((this.data[r] || []).some((v) => v !== '' && v !== undefined && v !== null)) return r + 1;
    }
    return 0;
  }
  getLastColumn() {
    IO.meta++;
    let max = 0;
    for (const row of this.data) {
      for (let c = (row || []).length - 1; c >= 0; c--) {
        if (row[c] !== '' && row[c] !== undefined && row[c] !== null) { max = Math.max(max, c + 1); break; }
      }
    }
    return max;
  }
  getMaxRows() { IO.meta++; return this.maxRows; }
  getMaxColumns() { return this.maxCols; }
  insertRowsAfter(_after, n) { this.maxRows += n; }
  insertColumnsAfter(_after, n) { this.maxCols += n; }
  getRange(row, col, nr = 1, nc = 1) { return new Range(this, row, col, nr, nc); }
  getDataRange() {
    IO.meta++;
    const m = IO.meta;
    const r = Math.max(this.getLastRow(), 1), c = Math.max(this.getLastColumn(), 1);
    IO.meta = m;
    return new Range(this, 1, 1, r, c);
  }
  deleteRow(r) { this.data.splice(r - 1, 1); this.maxRows--; }
  setFrozenRows() {}
  /** Bantuan tes: baris sebagai objek berdasarkan header. */
  rowsAsObjects() {
    const [header, ...rows] = this.data;
    return rows.filter((r) => r && r.some((v) => v !== '')).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
  }
}

class Spreadsheet {
  constructor(id = 'SS-' + crypto.randomUUID().slice(0, 8), name = 'Pustaka Sekolah') { this.sheets = new Map(); this.id = id; this.name = name; }
  getId() { return this.id; }
  getName() { return this.name; }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id; }
  /** Salinan dalam (untuk makeCopy / backup). */
  cloneAs(id, name) {
    const c = new Spreadsheet(id, name);
    for (const [k, v] of this.sheets) {
      const sh = new Sheet(k);
      sh.data = v.data.map((r) => (r ? r.slice() : []));
      sh.maxRows = v.maxRows; sh.maxCols = v.maxCols;
      c.sheets.set(k, sh);
    }
    return c;
  }
  getSheetByName(n) { return this.sheets.get(n) || null; }
  insertSheet(n) {
    if (this.sheets.has(n)) throw new Error('Sheet sudah ada');
    const s = new Sheet(n);
    this.sheets.set(n, s);
    return s;
  }
  getSheets() { return [...this.sheets.values()]; }
  getSheetName() { return this.name; }
  deleteSheet(s) { for (const [k, v] of this.sheets) if (v === s) this.sheets.delete(k); }
}

/** Drive tiruan: folder & file di memori. Spreadsheet aktif terdaftar sebagai file agar bisa disalin (backup). */
function makeDrive(ss, spreadsheets) {
  const folders = new Map();
  const files = new Map();
  let seq = 0;
  const nid = (p) => p + '-' + (++seq);
  const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
  const blobOf = (bytes, mime, name) => ({
    getBytes: () => toSigned(bytes), getContentType: () => mime, getName: () => name, setName(n) { name = n; return this; },
    getDataAsString: () => bytes.toString('utf8'),
    _bytes: bytes,
  });
  function fileObj(f) {
    return {
      getId: () => f.id, getName: () => f.name, getMimeType: () => f.mime, getSize: () => f.bytes.length,
      getUrl: () => 'https://drive.google.com/file/d/' + f.id,
      getDateCreated: () => new Date(f.created),
      getBlob: () => blobOf(f.bytes, f.mime, f.name),
      getParents: () => iter([...f.parents].map((id) => folderObj(folders.get(id)))),
      isTrashed: () => !!f.trashed,
      setTrashed: (t) => { f.trashed = !!t; },
      makeCopy: (name, folder) => {
        const id = nid('FILE');
        const c = { ...f, id, name, parents: new Set([folder ? folder.getId() : 'ROOT']), created: Date.now() };
        files.set(id, c);
        if (f.spreadsheetId) { const copy = spreadsheets.get(f.spreadsheetId).cloneAs(id, name); spreadsheets.set(id, copy); c.spreadsheetId = id; }
        return fileObj(c);
      },
    };
  }
  function folderObj(d) {
    return {
      getId: () => d.id, getName: () => d.name,
      createFolder: (name) => { const x = { id: nid('FOLDER'), name, parents: new Set([d.id]) }; folders.set(x.id, x); return folderObj(x); },
      createFile: (blob) => {
        const x = { id: nid('FILE'), name: blob.getName(), mime: blob.getContentType(), bytes: blob._bytes, parents: new Set([d.id]), created: Date.now() };
        files.set(x.id, x); return fileObj(x);
      },
      getFiles: () => iter([...files.values()].filter((f) => f.parents.has(d.id) && !f.trashed).map(fileObj)),
      getParents: () => iter([...d.parents].filter((id) => folders.has(id)).map((id) => folderObj(folders.get(id)))),
      isTrashed: () => false,
    };
  }
  folders.set('ROOT', { id: 'ROOT', name: 'My Drive', parents: new Set() });
  files.set(ss.getId(), { id: ss.getId(), name: ss.getName(), mime: 'application/vnd.google-apps.spreadsheet', bytes: Buffer.alloc(0), parents: new Set(['ROOT']), spreadsheetId: ss.getId(), created: Date.now() });
  const notFound = (id) => { throw new Error('Tidak ditemukan: ' + id); };
  return {
    folders, files, blobOf,
    api: {
      getRootFolder: () => folderObj(folders.get('ROOT')),
      createFolder: (name) => folderObj(folders.get('ROOT')).createFolder(name),
      getFolderById: (id) => (folders.has(id) ? folderObj(folders.get(id)) : notFound(id)),
      getFileById: (id) => (files.has(id) && !files.get(id).trashed ? fileObj(files.get(id)) : notFound(id)),
    },
  };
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
  const spreadsheets = new Map([[ss.getId(), ss]]);
  const drive = makeDrive(ss, spreadsheets);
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
      openById: (id) => { if (!spreadsheets.has(id)) throw new Error('Spreadsheet tidak ditemukan: ' + id); return spreadsheets.get(id); },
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
      newBlob: (data, mime = 'text/plain', name = 'blob') => drive.blobOf(typeof data === 'string' ? Buffer.from(data, 'utf8') : toBuffer(data), mime, name),
      base64Decode: (str) => toSigned(Buffer.from(String(str), 'base64')),
      base64Encode: (bytes) => toBuffer(bytes).toString('base64'),
      formatDate: (date, tz, fmt) => {
        if (fmt === 'yyyy-MM-dd HH:mm') {
          const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date).map((x) => [x.type, x.value]));
          return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
        }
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
        getProperty: (k) => (IO.prop++, props.has(k) ? props.get(k) : null),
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
    DriveApp: drive.api,
    ScriptApp: {
      WeekDay: { MONDAY: 'MONDAY', FRIDAY: 'FRIDAY', SATURDAY: 'SATURDAY', SUNDAY: 'SUNDAY' },
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: (t) => { const i = triggers.indexOf(t); if (i >= 0) triggers.splice(i, 1); },
      newTrigger: (fn) => {
        const b = { timeBased: () => b, everyDays: () => b, everyWeeks: () => b, onWeekDay: () => b, atHour: () => b, create: () => { const t = { getHandlerFunction: () => fn }; triggers.push(t); return t; } };
        return b;
      },
      getService: () => ({ getUrl: () => opts.serviceUrl || '' }),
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

  return { context, ss, props, cache, clock, lockState, triggers, logs, call, drive, spreadsheets };
}
