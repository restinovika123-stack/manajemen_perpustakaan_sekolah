/**
 * Lapisan akses data Google Sheets.
 *
 * - Kolom dipetakan dari baris header (baris 1), sehingga urutan kolom bebas.
 * - Nilai dikonversi sesuai tipe di SCHEMA saat dibaca dan ditulis.
 * - Baca/tulis memakai operasi batch (getValues/setValues).
 * - Penulisan yang mengubah stok/status harus dibungkus withLock_() (router
 *   melakukannya otomatis untuk route bertanda lock: true).
 */

var DB_CACHE_ = {}; // cache header per eksekusi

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
  var lastCol = sheet.getLastColumn();
  var headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  var indexByName = {};
  headers.forEach(function (h, i) { if (h) indexByName[h] = i; });
  specs.forEach(function (s) {
    if (indexByName[s.name] === undefined) {
      throw AppError_(ERR.NOT_SETUP, 'Kolom "' + s.name + '" tidak ada di sheet ' + name + '. Jalankan menu Setup untuk memperbarui struktur.');
    }
  });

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
      var lastRow = sheet.getLastRow();
      if (lastRow < 2) return [];
      var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
      var out = [];
      for (var r = 0; r < values.length; r++) {
        var row = values[r];
        if (isEmptyRow_(row)) continue;
        out.push(rowToObject_(table, row, r + 2));
      }
      return out;
    },

    /** Cari baris pertama dengan field === value. Hanya membaca satu kolom untuk pencarian. */
    findOne: function (field, value) {
      var row = table.findRowNumber(field, value);
      return row ? table.getRow(row) : null;
    },

    findRowNumber: function (field, value) {
      var lastRow = sheet.getLastRow();
      if (lastRow < 2) return 0;
      var colValues = sheet.getRange(2, table.col(field), lastRow - 1, 1).getValues();
      var needle = String(value);
      for (var i = 0; i < colValues.length; i++) {
        if (String(colValues[i][0]) === needle) return i + 2;
      }
      return 0;
    },

    getRow: function (rowNumber) {
      var row = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
      return rowToObject_(table, row, rowNumber);
    },

    insert: function (obj) {
      return table.insertMany([obj])[0];
    },

    insertMany: function (objs) {
      if (!objs.length) return [];
      var start = sheet.getLastRow() + 1;
      ensureRows_(sheet, start + objs.length - 1);
      var rows = objs.map(function (o) { return objectToRow_(table, o); });
      var range = sheet.getRange(start, 1, rows.length, headers.length);
      range.setNumberFormats(rows.map(function () { return numberFormatsFor_(table); }));
      range.setValues(rows);
      return objs.map(function (o, i) {
        var copy = shallowCopy_(o);
        copy._row = start + i;
        return copy;
      });
    },

    /** Perbarui sebagian field pada baris tertentu. Hanya menulis kolom yang berubah. */
    update: function (rowNumber, patch) {
      Object.keys(patch).forEach(function (field) {
        if (field === '_row') return;
        var cell = sheet.getRange(rowNumber, table.col(field));
        cell.setValue(toCell_(table.typeOf(field), patch[field]));
      });
    },

    /** Kosongkan satu baris (dianggap terhapus; nomor baris lain tidak bergeser). */
    clear: function (rowNumber) {
      sheet.getRange(rowNumber, 1, 1, headers.length).clearContent();
    }
  };

  DB_CACHE_[name] = table;
  return table;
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
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(APP.LOCK_WAIT_MS);
  } catch (e) {
    throw AppError_(ERR.BUSY, 'Server sedang sibuk memproses permintaan lain. Coba lagi beberapa detik lagi.');
  }
  try {
    return fn();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

/** Kosongkan cache header (dipakai setelah setup mengubah struktur sheet). */
function resetDbCache_() {
  DB_CACHE_ = {};
}
