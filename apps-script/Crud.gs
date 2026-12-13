/**
 * Helper CRUD bersama untuk modul data master dan transaksi.
 *
 * Spesifikasi field: { namaField: { label, req, max, type, oneOf, pattern, patternMessage, int, min, maxNum } }
 * type: 'string' (default) | 'number' | 'date' (YYYY-MM-DD) | 'bool'
 */

var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Validasi & bersihkan payload sesuai spesifikasi. partial=true → hanya field yang dikirim. */
function cleanFields_(payload, spec, partial) {
  payload = payload || {};
  var out = {};
  Object.keys(spec).forEach(function (f) {
    var r = spec[f];
    if (partial && payload[f] === undefined) return;
    var label = r.label || f;
    var v = payload[f];
    if (r.type === 'number') {
      if (v === '' || v === null || v === undefined) {
        if (r.req) throw AppError_(ERR.VALIDATION, 'Isian "' + label + '" wajib diisi.', { field: f });
        out[f] = '';
        return;
      }
      var n = Number(v);
      if (!isFinite(n) || (r.int && Math.floor(n) !== n) ||
          (r.min !== undefined && n < r.min) || (r.maxNum !== undefined && n > r.maxNum)) {
        throw AppError_(ERR.VALIDATION, 'Isian "' + label + '" harus berupa angka' +
          (r.min !== undefined && r.maxNum !== undefined ? ' ' + r.min + '–' + r.maxNum : '') + '.', { field: f });
      }
      out[f] = n;
      return;
    }
    if (r.type === 'bool') {
      out[f] = v === true || v === 'true' || v === 1 || v === '1';
      return;
    }
    if (r.type === 'date') {
      var d = optionalString_(payload, f, { label: label, max: 10 });
      if (!d && r.req) throw AppError_(ERR.VALIDATION, 'Isian "' + label + '" wajib diisi.', { field: f });
      if (d && !DATE_RE.test(d)) throw AppError_(ERR.VALIDATION, 'Isian "' + label + '" harus berformat tanggal YYYY-MM-DD.', { field: f });
      out[f] = d;
      return;
    }
    var opts = { label: label, max: r.max || 200, oneOf: r.oneOf, pattern: r.pattern, patternMessage: r.patternMessage };
    out[f] = r.req ? requireString_(payload, f, opts) : optionalString_(payload, f, opts);
  });
  return out;
}

function stripRow_(r) {
  var o = shallowCopy_(r);
  delete o._row;
  return o;
}

function auditNew_(ctx) {
  var now = nowIso_();
  return { createdAt: now, createdBy: ctx.user.userId, updatedAt: now, updatedBy: ctx.user.userId };
}

function getById_(table, idField, id, label) {
  var row = id ? table.findOne(idField, String(id)) : null;
  if (!row) throw AppError_(ERR.NOT_FOUND, (label || 'Data') + ' tidak ditemukan.');
  return row;
}

/** Pastikan nilai unik (abaikan huruf besar/kecil & spasi). rows opsional untuk menghemat pembacaan. */
function assertUnique_(rows, field, value, idField, exceptId, label) {
  if (!value) return;
  var needle = String(value).trim().toLowerCase();
  var dup = rows.filter(function (r) {
    return String(r[field] || '').trim().toLowerCase() === needle && r[idField] !== exceptId;
  })[0];
  if (dup) throw AppError_(ERR.CONFLICT, (label || field) + ' "' + value + '" sudah dipakai.', { field: field });
}

/** Perbarui baris; kembalikan objek gabungan (tanpa _row). */
function applyUpdate_(table, row, patch, ctx) {
  var keys = Object.keys(patch);
  if (!keys.length) return stripRow_(row);
  patch.updatedAt = nowIso_();
  patch.updatedBy = ctx.user.userId;
  table.update(row._row, patch);
  Object.keys(patch).forEach(function (k) { row[k] = patch[k]; });
  return stripRow_(row);
}

/**
 * Filter, cari, urutkan, dan paginasi daftar.
 * opts: { search: [field], filters: [field], sort: fn, map: fn }
 */
function listQuery_(rows, payload, opts) {
  payload = payload || {};
  var q = String(payload.q || '').trim().toLowerCase();
  var f = payload.filters && typeof payload.filters === 'object' ? payload.filters : {};
  var items = rows.filter(function (r) {
    for (var i = 0; i < (opts.filters || []).length; i++) {
      var k = opts.filters[i];
      if (f[k] !== undefined && f[k] !== null && f[k] !== '' && String(r[k]) !== String(f[k])) return false;
    }
    if (!q) return true;
    return (opts.search || []).some(function (s) { return String(r[s] || '').toLowerCase().indexOf(q) >= 0; });
  });
  if (opts.sort) items.sort(opts.sort);
  var pageSize = Math.min(Math.max(parseInt(payload.pageSize, 10) || 20, 1), 500);
  var page = Math.max(parseInt(payload.page, 10) || 1, 1);
  var slice = items.slice((page - 1) * pageSize, page * pageSize);
  return {
    items: slice.map(opts.map || stripRow_),
    total: items.length,
    page: page,
    pageSize: pageSize
  };
}

function byText_(field) {
  return function (a, b) { return String(a[field] || '').localeCompare(String(b[field] || ''), 'id', { numeric: true }); };
}

/** Indeks cepat: { id: row } */
function indexBy_(rows, field) {
  var out = {};
  rows.forEach(function (r) { out[r[field]] = r; });
  return out;
}
