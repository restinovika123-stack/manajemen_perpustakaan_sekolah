/**
 * Lapisan akses data Google Sheets.
 *
 * - Kolom dipetakan dari baris header (baris 1), sehingga urutan kolom bebas.
 * - Nilai dikonversi sesuai tipe di SCHEMA saat dibaca dan ditulis.
 * - Baca/tulis memakai operasi batch (getValues/setValues). Isi sheet dibaca
 *   paling banyak sekali per eksekusi, lalu dilayani dari memori.
 * - Penulisan yang mengubah stok/status harus dibungkus withLock_() (router
 *   melakukannya otomatis untuk route bertanda lock: true).
 */

var DB_CACHE_ = {}; // tabel (header + salinan isi) per eksekusi

/** Tabel yang hanya ditambah barisnya dan bisa sangat besar: isinya tidak dibaca utuh. */
// Tabel yang terus bertambah (log, kunjungan): saat dibuka hanya header yang dibaca.
// Isi dibaca bila perlu (all/find) atau sebagian dari bawah (recent) — menambah baris
// tidak lagi membaca seluruh sheet.
var APPEND_ONLY_TABLES_ = { LOG_AKTIVITAS: true, KUNJUNGAN: true };
var RECENT_CHUNK_ = 500;

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet_(name) {
  var sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) {
    throw AppError_(ERR.NOT_SETUP, 'Sheet "' + name + '" belum ada. Jalankan menu Setup pada spreadsheet.');
  }
  return sheet;
}

function Table_(name) {
  if (DB_CACHE_[name]) return DB_CACHE_[name];
  var specs = getTableSpec_(name);
  var typeByName = {};
  specs.forEach(function (s) { typeByName[s.name] = s.type; });

  var sheet = getSheet_(name);
  // Tabel yang hanya ditambah (log) cukup dibaca header-nya; tabel lain dibaca
  // utuh sekali (header + isi) dalam satu panggilan.
  var snap = null;      // array baris (tanpa header), indeks 0 = baris 2
  var lastRowKnown = -1;
  var headers;
  if (APPEND_ONLY_TABLES_[name]) {
    headers = readHeadersCached_(name, sheet);
  } else {
    var all = sheet.getDataRange().getValues();
    headers = all.length ? all[0].map(String) : [];
    snap = all.slice(1);
    lastRowKnown = headers.some(function (h) { return h; }) || snap.length ? all.length : 0;
  }
  var indexByName = {};
  headers.forEach(function (h, i) { if (h) indexByName[h] = i; });
  specs.forEach(function (s) {
    if (indexByName[s.name] === undefined) {
      throw AppError_(ERR.NOT_SETUP, 'Kolom "' + s.name + '" tidak ada di sheet ' + name + '. Jalankan menu Setup untuk memperbarui struktur.');
    }
  });

  // Salinan isi sheet untuk satu eksekusi: dibaca sekali (satu panggilan
  // getValues), lalu semua pencarian berikutnya dilayani dari memori. Setiap
  // penulisan lewat tabel ini memperbarui salinan agar tetap sama dengan sheet.
  var maxRowsKnown = -1;

  function lastRow_() {
    if (lastRowKnown < 0) lastRowKnown = sheet.getLastRow();
    return lastRowKnown;
  }
  function load_() {
    if (snap) return snap;
    var lr = lastRow_();
    snap = lr < 2 || !headers.length ? [] : sheet.getRange(2, 1, lr - 1, headers.length).getValues();
    return snap;
  }
  function invalidate_() { snap = null; lastRowKnown = -1; maxRowsKnown = -1; }

  var table = {
    name: name,
    sheet: sheet,
    headers: headers,
    width: headers.length,
    typeOf: function (field) { return typeByName[field] || 'string'; },
    col: function (field) {
      var i = indexByName[field];
      if (i === undefined) throw AppError_(ERR.INTERNAL, 'Kolom tidak dikenal: ' + name + '.' + field);
      return i + 1;
    },

    /** Semua baris sebagai objek. Setiap objek punya properti _row (nomor baris saat dibaca). */
    all: function () {
      var values = load_();
      var out = [];
      for (var r = 0; r < values.length; r++) {
        var row = values[r];
        if (isEmptyRow_(row)) continue;
        out.push(rowToObject_(table, row, r + 2));
      }
      return out;
    },

    /** Cari baris pertama dengan field === value. */
    findOne: function (field, value) {
      var row = table.findRowNumber(field, value);
      return row ? table.getRow(row) : null;
    },

    findRowNumber: function (field, value) {
      var values = load_();
      var c = table.col(field) - 1;
      var needle = String(value);
      for (var i = 0; i < values.length; i++) {
        if (String(values[i][c]) === needle) return i + 2;
      }
      return 0;
    },

    getRow: function (rowNumber) {
      var values = load_();
      var row = values[rowNumber - 2];
      if (!row) row = headers.map(function () { return ''; });
      return rowToObject_(table, row, rowNumber);
    },

    insert: function (obj) {
      return table.insertMany([obj])[0];
    },

    insertMany: function (objs) {
      if (!objs.length) return [];
      var start = lastRow_() + 1;
      var needed = start + objs.length - 1;
      if (maxRowsKnown < 0) maxRowsKnown = sheet.getMaxRows();
      if (needed > maxRowsKnown) {
        var add = Math.max(needed - maxRowsKnown, 100);
        sheet.insertRowsAfter(maxRowsKnown, add);
        maxRowsKnown += add;
      }
      var rows = objs.map(function (o) { return objectToRow_(table, o); });
      var range = sheet.getRange(start, 1, rows.length, headers.length);
      range.setNumberFormats(rows.map(function () { return numberFormatsFor_(table); }));
      range.setValues(rows);
      lastRowKnown = start + rows.length - 1;
      if (snap) {
        while (snap.length < start - 2) snap.push(headers.map(function () { return ''; }));
        rows.forEach(function (r) { snap.push(r.slice()); });
      }
      return objs.map(function (o, i) {
        var copy = shallowCopy_(o);
        copy._row = start + i;
        return copy;
      });
    },

    /**
     * Perbarui sebagian field pada baris tertentu. Kolom yang diubah ditulis
     * dalam satu panggilan setValues (rentang dari kolom terkiri sampai
     * terkanan yang berubah; kolom di antaranya ditulis ulang dengan nilai
     * yang sama dari salinan).
     */
    update: function (rowNumber, patch) {
      var fields = Object.keys(patch).filter(function (f) { return f !== '_row'; });
      if (!fields.length) return;
      var cells = {};
      var minC = Infinity, maxC = -1;
      fields.forEach(function (f) {
        var c = table.col(f) - 1;
        cells[c] = toCell_(table.typeOf(f), patch[f]);
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      });
      var values = load_();
      var current = values[rowNumber - 2];
      if (!current) {
        // Baris di luar salinan (seharusnya tidak terjadi): tulis per sel.
        Object.keys(cells).forEach(function (c) { sheet.getRange(rowNumber, Number(c) + 1).setValue(cells[c]); });
        invalidate_();
        return;
      }
      var line = [];
      for (var c = minC; c <= maxC; c++) {
        var v = Object.prototype.hasOwnProperty.call(cells, c) ? cells[c] : current[c];
        line.push(v);
        current[c] = v;
      }
      sheet.getRange(rowNumber, minC + 1, 1, line.length).setValues([line]);
    },

    /** Kosongkan satu baris (dianggap terhapus; nomor baris lain tidak bergeser). */
    clear: function (rowNumber) {
      sheet.getRange(rowNumber, 1, 1, headers.length).clearContent();
      if (snap && snap[rowNumber - 2]) snap[rowNumber - 2] = headers.map(function () { return ''; });
    },

    /** Hapus baris fisik (nomor baris di bawahnya bergeser; salinan dibaca ulang). */
    deleteRow: function (rowNumber) {
      sheet.deleteRow(rowNumber);
      maxRowsKnown = -1;
      if (snap && snap.length >= rowNumber - 1) {
        snap.splice(rowNumber - 2, 1);
        if (lastRowKnown >= rowNumber) lastRowKnown--;
      } else {
        invalidate_();
      }
    },

    /**
     * Baris dengan field >= minValue (string ISO tanggal/waktu), dibaca dari baris
     * terbawah per potongan sampai satu potongan tidak berisi baris yang cocok.
     * Untuk tabel yang diisi berurutan waktu (kunjungan): tidak perlu membaca seluruh sheet.
     */
    recent: function (field, minValue) {
      var min = String(minValue);
      var keep = function (o) { return String(o[field]) >= min; };
      if (snap) return table.all().filter(keep);
      var lr = lastRow_();
      var out = [];
      var end = lr;
      var size = RECENT_CHUNK_;
      while (end >= 2) {
        var start = Math.max(2, end - size + 1);
        var vals = sheet.getRange(start, 1, end - start + 1, headers.length).getValues();
        var found = false;
        for (var i = vals.length - 1; i >= 0; i--) {
          if (isEmptyRow_(vals[i])) continue;
          var o = rowToObject_(table, vals[i], start + i);
          if (keep(o)) { out.push(o); found = true; }
        }
        if (!found) break;
        end = start - 1;
        size = Math.min(size * 2, 8000);
      }
      return out.reverse();
    },

    /** Paksa baca ulang dari sheet pada akses berikutnya. */
    refresh: invalidate_
  };

  DB_CACHE_[name] = table;
  return table;
}

/**
 * Header tabel log disimpan di CacheService (1 jam) agar setiap
 * penulisan log tidak perlu membaca baris header lagi. Cache dikosongkan
 * setiap kali Setup/migrasi mengubah struktur sheet.
 */
function headerCacheKey_(name) {
  return 'hdr:' + name + ':' + APP.SCHEMA_VERSION;
}

function readHeadersCached_(name, sheet) {
  var cache = CacheService.getScriptCache();
  var key = headerCacheKey_(name);
  var hit = cache.get(key);
  if (hit) {
    try { return JSON.parse(hit); } catch (e) { /* baca ulang */ }
  }
  var lastCol = sheet.getLastColumn();
  var headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  cache.put(key, JSON.stringify(headers), 3600);
  return headers;
}

function clearHeaderCache_() {
  var cache = CacheService.getScriptCache();
  Object.keys(APPEND_ONLY_TABLES_).forEach(function (name) { cache.remove(headerCacheKey_(name)); });
}

function isEmptyRow_(row) {
  for (var i = 0; i < row.length; i++) {
    if (row[i] !== '' && row[i] !== null) return false;
  }
  return true;
}

function rowToObject_(table, row, rowNumber) {
  var obj = { _row: rowNumber };
  for (var i = 0; i < table.headers.length; i++) {
    var h = table.headers[i];
    if (!h) continue;
    obj[h] = fromCell_(table.typeOf(h), row[i]);
  }
  return obj;
}

function objectToRow_(table, obj) {
  return table.headers.map(function (h) {
    return toCell_(table.typeOf(h), obj[h]);
  });
}

function numberFormatsFor_(table) {
  return table.headers.map(function (h) {
    var t = table.typeOf(h);
    return (t === 'number' || t === 'bool') ? 'General' : '@';
  });
}

function toCell_(type, value) {
  if (value === undefined || value === null) return '';
  switch (type) {
    case 'number':
      if (value === '') return '';
      var n = Number(value);
      return isFinite(n) ? n : '';
    case 'bool':
      return value === true || value === 'true' || value === 'TRUE';
    case 'json':
      return typeof value === 'string' ? value : JSON.stringify(value);
    case 'date':
      if (value instanceof Date) return Utilities.formatDate(value, APP.TIMEZONE, 'yyyy-MM-dd');
      return String(value);
    case 'datetime':
      if (value instanceof Date) return value.toISOString();
      return String(value);
    default:
      return String(value);
  }
}

function fromCell_(type, value) {
  switch (type) {
    case 'number':
      if (value === '' || value === null) return null;
      var n = Number(value);
      return isFinite(n) ? n : null;
    case 'bool':
      return value === true || value === 'TRUE' || value === 'true';
    case 'json':
      if (value === '' || value === null) return null;
      try { return JSON.parse(value); } catch (e) { return null; }
    case 'date':
      // Jika sel terlanjur berformat tanggal (diedit manual), kembalikan ke YYYY-MM-DD.
      if (value instanceof Date) return Utilities.formatDate(value, APP.TIMEZONE, 'yyyy-MM-dd');
      return value === null ? '' : String(value);
    case 'datetime':
      if (value instanceof Date) return value.toISOString();
      return value === null ? '' : String(value);
    default:
      if (value instanceof Date) return value.toISOString();
      return value === null ? '' : String(value);
  }
}

function ensureRows_(sheet, neededLastRow) {
  var maxRows = sheet.getMaxRows();
  if (neededLastRow > maxRows) {
    sheet.insertRowsAfter(maxRows, Math.max(neededLastRow - maxRows, 100));
  }
}

function shallowCopy_(o) {
  var out = {};
  Object.keys(o).forEach(function (k) { out[k] = o[k]; });
  return out;
}

/** Jalankan fn dalam kunci script (mencegah transaksi bersamaan merusak data). */
var LOCK_DEPTH_ = 0;

function withLock_(fn) {
  if (LOCK_DEPTH_ > 0) return fn(); // sudah memegang kunci (panggilan bersarang)
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(APP.LOCK_WAIT_MS);
  } catch (e) {
    throw AppError_(ERR.BUSY, 'Server sedang sibuk memproses permintaan lain. Coba lagi beberapa detik lagi.');
  }
  // Data yang dibaca sebelum kunci didapat bisa sudah diubah permintaan lain.
  resetDbCache_();
  LOCK_DEPTH_++;
  try {
    return fn();
  } finally {
    LOCK_DEPTH_--;
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

/** Kosongkan cache header (dipakai setelah setup mengubah struktur sheet). */
function resetDbCache_() {
  DB_CACHE_ = {};
}
