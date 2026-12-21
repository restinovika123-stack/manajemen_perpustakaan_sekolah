// Tiruan layanan Google Apps Script yang berjalan di BROWSER (khusus halaman /demo).
// Versi browser dari tests/gas-mock.mjs: SpreadsheetApp, CacheService, LockService,
// PropertiesService, Utilities, DriveApp, ContentService — data di memori dan bisa
// disimpan ke localStorage. Tidak ada koneksi ke Google.

const enc = new TextEncoder();
const dec = new TextDecoder();
const toSigned = (bytes) => Array.from(bytes, (b) => (b > 127 ? b - 256 : b));
const toBytes = (v) => (typeof v === 'string' ? enc.encode(v) : Uint8Array.from(v, (b) => b & 0xff));

// ---------- SHA-256 & HMAC (sinkron; WebCrypto hanya async) ----------
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256(bytes) {
  const len = bytes.length;
  const withPad = ((len + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(withPad);
  m.set(bytes);
  m[len] = 0x80;
  const bits = len * 8;
  const dv = new DataView(m.buffer);
  dv.setUint32(withPad - 4, bits >>> 0);
  dv.setUint32(withPad - 8, Math.floor(bits / 0x100000000));
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let off = 0; off < withPad; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K256[i] + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  const out = new Uint8Array(32);
  const odv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) odv.setUint32(i * 4, h[i]);
  return out;
}

function hmacSha256(key, msg) {
  let k = key.length > 64 ? sha256(key) : key;
  const block = new Uint8Array(64);
  block.set(k);
  const ipad = new Uint8Array(64 + msg.length);
  const opad = new Uint8Array(64 + 32);
  for (let i = 0; i < 64; i++) { ipad[i] = block[i] ^ 0x36; opad[i] = block[i] ^ 0x5c; }
  ipad.set(msg, 64);
  opad.set(sha256(ipad), 64);
  return sha256(opad);
}

function b64encode(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64decode(str) {
  const s = atob(String(str));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// ---------- Spreadsheet ----------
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
    if (values.length !== this.nr || values.some((r) => r.length !== this.nc)) throw new Error('Dimensi setValues tidak cocok dengan range');
    for (let r = 0; r < this.nr; r++) {
      const idx = this.row - 1 + r;
      while (this.sheet.data.length <= idx) this.sheet.data.push([]);
      for (let c = 0; c < this.nc; c++) this.sheet.data[idx][this.col - 1 + c] = values[r][c];
    }
    this.sheet.ss.dirty = true;
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  clearContent() { return this.setValues(Array.from({ length: this.nr }, () => Array(this.nc).fill(''))); }
  setNumberFormat() { return this; }
  setNumberFormats() { return this; }
  setFontWeight() { return this; }
  setBackground() { return this; }
  setWrap() { return this; }
}

class Sheet {
  constructor(ss, name) {
    this.ss = ss;
    this.name = name;
    this.data = [];
    this.maxRows = 1000;
    this.maxCols = 26;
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
  getDataRange() { return new Range(this, 1, 1, Math.max(this.getLastRow(), 1), Math.max(this.getLastColumn(), 1)); }
  deleteRow(r) { this.data.splice(r - 1, 1); this.maxRows--; this.ss.dirty = true; }
  setFrozenRows() {}
  setColumnWidth() {}
  autoResizeColumns() {}
}

class Spreadsheet {
  constructor(id, name) { this.sheets = new Map(); this.id = id; this.name = name; this.dirty = false; }
  getId() { return this.id; }
  getName() { return this.name; }
  getUrl() { return '#'; }
  cloneAs(id, name) {
    const c = new Spreadsheet(id, name);
    for (const [k, v] of this.sheets) {
      const sh = new Sheet(c, k);
      sh.data = v.data.map((r) => (r ? r.slice() : []));
      sh.maxRows = v.maxRows; sh.maxCols = v.maxCols;
      c.sheets.set(k, sh);
    }
    return c;
  }
  getSheetByName(n) { return this.sheets.get(n) || null; }
  insertSheet(n) {
    if (this.sheets.has(n)) throw new Error('Sheet sudah ada');
    const s = new Sheet(this, n);
    this.sheets.set(n, s);
    return s;
  }
  getSheets() { return [...this.sheets.values()]; }
  getSheetName() { return this.name; }
  deleteSheet(s) { for (const [k, v] of this.sheets) if (v === s) this.sheets.delete(k); }
  toJSON() {
    const sheets = {};
    for (const [k, v] of this.sheets) sheets[k] = { data: v.data, maxRows: v.maxRows, maxCols: v.maxCols };
    return { id: this.id, name: this.name, sheets };
  }
  static fromJSON(o) {
    const ss = new Spreadsheet(o.id, o.name);
    for (const [k, v] of Object.entries(o.sheets)) {
      const sh = new Sheet(ss, k);
      sh.data = v.data; sh.maxRows = v.maxRows; sh.maxCols = v.maxCols;
      ss.sheets.set(k, sh);
    }
    return ss;
  }
}

// ---------- Drive (ikut disimpan bersama data demo) ----------
function makeDrive(ss, spreadsheets) {
  const touch = () => { ss.dirty = true; };
  const folders = new Map();
  const files = new Map();
  let seq = 0;
  const nid = (p) => p + '-' + (++seq);
  const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
  const blobOf = (bytes, mime, name) => ({
    getBytes: () => toSigned(bytes), getContentType: () => mime, getName: () => name, setName(n) { name = n; return this; },
    getDataAsString: () => dec.decode(bytes),
    _bytes: bytes,
  });
  function fileObj(f) {
    return {
      getId: () => f.id, getName: () => f.name, getMimeType: () => f.mime, getSize: () => f.bytes.length,
      getUrl: () => '#', getDateCreated: () => new Date(f.created),
      getBlob: () => blobOf(f.bytes, f.mime, f.name),
      getParents: () => iter([...f.parents].map((id) => folderObj(folders.get(id)))),
      isTrashed: () => !!f.trashed,
      setTrashed: (t) => { f.trashed = !!t; touch(); },
      setSharing() { return this; },
      makeCopy: (name, folder) => {
        const id = nid('FILE');
        const c = { ...f, id, name, parents: new Set([folder ? folder.getId() : 'ROOT']), created: Date.now() };
        files.set(id, c);
        if (f.spreadsheetId) { spreadsheets.set(id, spreadsheets.get(f.spreadsheetId).cloneAs(id, name)); c.spreadsheetId = id; }
        touch();
        return fileObj(c);
      },
    };
  }
  function folderObj(d) {
    return {
      getId: () => d.id, getName: () => d.name, getUrl: () => '#',
      createFolder: (name) => { const x = { id: nid('FOLDER'), name, parents: new Set([d.id]) }; folders.set(x.id, x); touch(); return folderObj(x); },
      createFile: (blob) => {
        const x = { id: nid('FILE'), name: blob.getName(), mime: blob.getContentType(), bytes: blob._bytes, parents: new Set([d.id]), created: Date.now() };
        files.set(x.id, x); touch(); return fileObj(x);
      },
      getFiles: () => iter([...files.values()].filter((f) => f.parents.has(d.id) && !f.trashed).map(fileObj)),
      getFoldersByName: (n) => iter([...folders.values()].filter((x) => x.parents.has(d.id) && x.name === n).map(folderObj)),
      getParents: () => iter([...d.parents].filter((id) => folders.has(id)).map((id) => folderObj(folders.get(id)))),
      isTrashed: () => false,
      setSharing() { return this; },
    };
  }
  folders.set('ROOT', { id: 'ROOT', name: 'My Drive', parents: new Set() });
  files.set(ss.getId(), { id: ss.getId(), name: ss.getName(), mime: 'application/vnd.google-apps.spreadsheet', bytes: new Uint8Array(0), parents: new Set(['ROOT']), spreadsheetId: ss.getId(), created: Date.now() });
  const notFound = (id) => { throw new Error('Tidak ditemukan: ' + id); };
  const root = () => folderObj(folders.get('ROOT'));
  /** Simpan folder & berkas (kecuali spreadsheet utama) agar arsip, foto, dan backup tetap ada setelah muat ulang. */
  const exportState = () => ({
    seq,
    folders: [...folders.values()].filter((d) => d.id !== 'ROOT').map((d) => ({ id: d.id, name: d.name, parents: [...d.parents] })),
    files: [...files.values()].filter((f) => f.id !== ss.getId()).map((f) => ({
      id: f.id, name: f.name, mime: f.mime, parents: [...f.parents], created: f.created, trashed: !!f.trashed,
      data: f.spreadsheetId ? '' : b64encode(f.bytes), sheet: f.spreadsheetId && spreadsheets.has(f.spreadsheetId) ? spreadsheets.get(f.spreadsheetId).toJSON() : null,
    })),
  });
  const importState = (st) => {
    if (!st) return;
    seq = Math.max(seq, +st.seq || 0);
    (st.folders || []).forEach((d) => folders.set(d.id, { id: d.id, name: d.name, parents: new Set(d.parents) }));
    (st.files || []).forEach((f) => {
      const x = { id: f.id, name: f.name, mime: f.mime, parents: new Set(f.parents), created: f.created, trashed: f.trashed, bytes: f.data ? b64decode(f.data) : new Uint8Array(0) };
      if (f.sheet) { spreadsheets.set(f.id, Spreadsheet.fromJSON(f.sheet)); x.spreadsheetId = f.id; }
      files.set(f.id, x);
    });
  };
  return {
    blobOf,
    exportState,
    importState,
    api: {
      getRootFolder: root,
      createFolder: (name) => root().createFolder(name),
      getFolderById: (id) => (folders.has(id) ? folderObj(folders.get(id)) : notFound(id)),
      getFileById: (id) => (files.has(id) && !files.get(id).trashed ? fileObj(files.get(id)) : notFound(id)),
      getFoldersByName: (n) => root().getFoldersByName(n),
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK', PRIVATE: 'PRIVATE' },
      Permission: { VIEW: 'VIEW', NONE: 'NONE' },
    },
  };
}

function makeCache() {
  const store = new Map();
  return {
    get(k) {
      const e = store.get(k);
      if (!e) return null;
      if (e.exp <= Date.now()) { store.delete(k); return null; }
      return e.v;
    },
    getAll(keys) { const o = {}; keys.forEach((k) => { const v = this.get(k); if (v !== null) o[k] = v; }); return o; },
    put(k, v, ttl = 600) { store.set(k, { v: String(v), exp: Date.now() + ttl * 1000 }); },
    remove(k) { store.delete(k); },
  };
}

function pad(n, w = 2) { return String(n).padStart(w, '0'); }
function formatDate(date, tz, fmt) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map((x) => [x.type, x.value]));
  return fmt.replace(/yyyy|MM|dd|HH|mm|ss/g, (t) => ({ yyyy: p.year, MM: p.month, dd: p.day, HH: p.hour, mm: p.minute, ss: p.second }[t]));
}

/**
 * Buat lingkungan GAS. saved = hasil exportState() sebelumnya (opsional).
 * Mengembalikan { globals, ss, exportState }.
 */
export function createGasEnv(saved) {
  const ss = saved ? Spreadsheet.fromJSON(saved.ss) : new Spreadsheet('DEMO-' + Math.random().toString(36).slice(2, 8), 'Pustaka Sekolah (Demo)');
  const spreadsheets = new Map([[ss.getId(), ss]]);
  const drive = makeDrive(ss, spreadsheets);
  if (saved && saved.drive) drive.importState(saved.drive);
  const props = new Map(saved ? saved.props : []);
  const cache = makeCache();
  const propsApi = {
    getProperty: (k) => (props.has(k) ? props.get(k) : null),
    getProperties: () => Object.fromEntries(props),
    setProperty: (k, v) => { props.set(k, String(v)); ss.dirty = true; return propsApi; },
    setProperties: (o) => { Object.entries(o).forEach(([k, v]) => props.set(k, String(v))); ss.dirty = true; return propsApi; },
    deleteProperty: (k) => { props.delete(k); ss.dirty = true; return propsApi; },
  };

  const globals = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: (id) => { if (!spreadsheets.has(id)) throw new Error('Spreadsheet tidak ditemukan: ' + id); return spreadsheets.get(id); },
      flush: () => {},
      getUi: () => { throw new Error('UI tidak tersedia di demo'); },
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_alg, value) => toSigned(sha256(toBytes(value))),
      computeHmacSha256Signature: (value, key) => toSigned(hmacSha256(toBytes(key), toBytes(value))),
      newBlob: (data, mime = 'text/plain', name = 'blob') => drive.blobOf(toBytes(data), mime, name),
      base64Decode: (str) => toSigned(b64decode(str)),
      base64Encode: (bytes) => b64encode(toBytes(bytes)),
      base64EncodeWebSafe: (bytes) => b64encode(toBytes(bytes)).replace(/\+/g, '-').replace(/\//g, '_'),
      formatDate,
      sleep: () => {},
    },
    CacheService: { getScriptCache: () => cache },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock() { return true; }, releaseLock() {}, hasLock() { return true; } }) },
    PropertiesService: { getScriptProperties: () => propsApi },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (s) => ({ content: s, setMimeType() { return this; }, getContent() { return this.content; } }),
    },
    UrlFetchApp: { fetch: () => { throw new Error('Tidak ada jaringan di mode demo'); } },
    DriveApp: drive.api,
    ScriptApp: {
      WeekDay: { MONDAY: 'MONDAY', FRIDAY: 'FRIDAY', SATURDAY: 'SATURDAY', SUNDAY: 'SUNDAY' },
      getProjectTriggers: () => [],
      deleteTrigger: () => {},
      newTrigger: () => { const b = { timeBased: () => b, everyDays: () => b, everyWeeks: () => b, onWeekDay: () => b, atHour: () => b, create: () => ({}) }; return b; },
      getService: () => ({ getUrl: () => '' }),
      getScriptId: () => '',
    },
    HtmlService: { createHtmlOutput: () => ({ setTitle() { return this; }, setWidth() { return this; }, setHeight() { return this; } }) },
    Session: { getActiveUser: () => ({ getEmail: () => 'demo@contoh.sch.id' }), getScriptTimeZone: () => 'Asia/Jakarta' },
    console,
  };

  return {
    globals,
    ss,
    isDirty: () => ss.dirty,
    exportState: () => { ss.dirty = false; return { ss: ss.toJSON(), props: [...props], drive: drive.exportState() }; },
  };
}
