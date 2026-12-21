// Komponen yang dipakai ulang oleh modul: kepala halaman, daftar (cari/filter/paginasi), dialog formulir.
import { api, newRequestId } from './api.js';
import { html, mount, $, $all, escapeHtml, toast } from './ui.js';
import { icon } from './icons.js';
import { findMenuItem } from './menu.js';

const currentRoute = () => (location.hash.slice(1).split('?')[0] || '/dashboard');

/**
 * Kepala halaman: banner berilustrasi (buku terbuka + rak buku) dengan judul, keterangan, dan tombol aksi.
 * Bila subtitle kosong, keterangan diambil dari menu (desc) sesuai rute aktif.
 */
export function pageHead({ crumb, title, subtitle, actions }) {
  const sub = subtitle || findMenuItem(currentRoute())?.desc || '';
  return html`<header class="page-head">
    <div class="page-head-row">
      <div class="page-head-text">${crumb ? html`<p class="eyebrow">${crumb}</p>` : ''}<h1>${title}</h1>
        ${sub ? html`<p class="muted">${sub}</p>` : ''}</div>
      ${actions ? html`<div class="page-actions">${actions}</div>` : ''}
    </div></header>`;
}

/** Kartu ringkasan angka berwarna (dipakai di atas daftar). items: [{ icon, label, value, tone }] */
const TONES = ['blue', 'green', 'purple', 'orange', 'teal', 'red'];
export function statCards(items) {
  return html`${items.map((it, i) => html`<div class="lstat lstat-${it.tone || TONES[i % TONES.length]}">
    <span class="lstat-ico">${icon(it.icon || 'book')}</span>
    <div><span class="lstat-label">${it.label}</span><b class="lstat-value">${typeof it.value === 'number' ? it.value.toLocaleString('id-ID') : it.value}</b></div>
  </div>`)}`;
}

/** Label status berwarna. */
const PILL = {
  aktif: 'ok', tersedia: 'ok', baik: 'ok', selesai: 'ok', kembali: 'ok', lengkap: 'ok',
  dipinjam: 'info', di_kelas: 'info', proses: 'info', perbaikan: 'warn',
  rusak: 'warn', rusak_ringan: 'warn', terlambat: 'danger', hilang: 'danger', rusak_berat: 'danger',
  arsip: 'muted', nonaktif: 'muted', lulus: 'muted', pindah: 'muted', batal: 'muted', dihapus: 'muted',
};
const LABEL = { di_kelas: 'di kelas', rusak_ringan: 'rusak ringan', rusak_berat: 'rusak berat' };
export function pill(status, text) {
  return html`<span class="pill pill-${PILL[status] || 'muted'}">${text || LABEL[status] || status || '—'}</span>`;
}

export function rupiah(n) {
  if (n === '' || n === null || n === undefined) return '—';
  return 'Rp ' + Number(n).toLocaleString('id-ID');
}

export function tanggal(iso) {
  if (!iso) return '—';
  const d = new Date(String(iso).length === 10 ? iso + 'T00:00:00' : iso);
  return isNaN(d) ? iso : d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

// ---------------------------------------------------------------------------
// Daftar data
// ---------------------------------------------------------------------------
/**
 * createListView(container, {
 *   action, payload?: () => extra, columns: [{ label, render(item), cls }], filters: [{ name, label, options: [{value,label}] }],
 *   searchPlaceholder, rowActions?: (item) => html, onRowClick?: (item) => void, emptyText, pageSize, bindActions?: (root, items) => void
 * }) → { reload }
 */
export function createListView(container, cfg) {
  const state = { q: '', filters: {}, page: 1, pageSize: cfg.pageSize || 20 };
  (cfg.filters || []).forEach((f) => { if (f.value !== undefined) state.filters[f.name] = f.value; });
  const page = container.closest('.page');
  const menu = findMenuItem(currentRoute());
  const h1 = page?.querySelector('.page-head h1')?.textContent.trim() || menu?.label || 'Data';
  const title = cfg.title || (/^(daftar|riwayat|laporan|arsip|rekap)\b/i.test(h1) ? h1 : `Daftar ${h1.replace(/^data\s+/i, '')}`);
  const FILTER_ICONS = ['stack', 'grid', 'tag', 'tag', 'tag'];
  const numbered = cfg.numbered !== false;

  mount(container, html`
    <div class="fbar">
      <label class="fsearch">${icon('search')}<input type="search" class="fbar-search" placeholder="${cfg.searchPlaceholder || 'Cari…'}" aria-label="Cari"></label>
      ${(cfg.filters || []).map((f, i) => html`
        <label class="fselect">${icon(f.icon || FILTER_ICONS[i])}<select data-filter="${f.name}" aria-label="${f.label}">
          ${f.options.map((o) => html`<option value="${o.value}" ${String(state.filters[f.name] ?? '') === String(o.value) ? 'selected' : ''}>${o.label}</option>`)}
        </select>${icon('down', 'fcaret')}</label>`)}
      <span class="fbar-actions"></span>
    </div>
    ${cfg.stats ? html`<div class="lstats" aria-live="polite"></div>` : ''}
    <section class="card card-flush list-card">
      <div class="list-card-head">
        <h2>${icon(cfg.titleIcon || menu?.icon || 'list')}<span>${title}</span></h2>
        <span class="fbar-count muted small"></span>
        ${cfg.exportable !== false ? html`<button type="button" class="btn btn-small btn-export" data-export>${icon('download')}<span>Export Data</span></button>` : ''}
      </div>
      <div class="list-body"><div class="boot">Memuat…</div></div>
    </section>`);

  // Tombol aksi utama halaman (mis. "+ Tambah buku") dipindah ke ujung bar filter, seperti desain.
  const prims = [...(page?.querySelectorAll('.page-head .page-actions .btn-primary') || [])];
  const primary = prims.find((b) => /^\s*\+|tambah|baru/i.test(b.textContent)) || (prims.length === 1 ? prims[0] : null);
  if (primary && cfg.moveAction !== false) {
    const holder = primary.parentElement;
    $('.fbar-actions', container).append(primary);
    if (!holder.children.length) holder.remove();
  }

  const body = $('.list-body', container);
  const count = $('.fbar-count', container);
  let timer;
  $('.fbar-search', container).addEventListener('input', (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => { state.q = e.target.value; state.page = 1; load(); }, 300);
  });
  $all('[data-filter]', container).forEach((sel) => sel.addEventListener('change', () => {
    state.filters[sel.dataset.filter] = sel.value; state.page = 1; load();
  }));

  const query = (pageNo, size) => {
    const extra = cfg.payload ? cfg.payload() : {};
    return api(cfg.action, { ...extra, q: state.q, page: pageNo, pageSize: size, filters: { ...state.filters, ...(extra.filters || {}) } });
  };

  async function load() {
    body.setAttribute('aria-busy', 'true');
    try {
      render(await query(state.page, state.pageSize));
    } catch (err) {
      mount(body, html`<div class="alert alert-error list-error">${err.message}</div>`);
    } finally {
      body.removeAttribute('aria-busy');
    }
  }

  async function loadStats() {
    const box = $('.lstats', container);
    if (!box) return;
    try { mount(box, statCards(await cfg.stats())); } catch { box.remove(); }
  }

  function pageButtons(cur, pages) {
    let start = Math.max(1, cur - 2);
    const end = Math.min(pages, start + 4);
    start = Math.max(1, end - 4);
    const nums = [];
    for (let n = start; n <= end; n++) nums.push(n);
    return html`<nav class="pager-nums" aria-label="Halaman">
      <button class="pg" data-go="${cur - 1}" ${cur <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">«</button>
      ${nums.map((n) => html`<button class="pg ${n === cur ? 'is-on' : ''}" data-go="${n}" ${n === cur ? html`aria-current="page"` : ''}>${n}</button>`)}
      <button class="pg" data-go="${cur + 1}" ${cur >= pages ? 'disabled' : ''} aria-label="Halaman berikutnya">»</button></nav>`;
  }

  function render(res) {
    count.textContent = `${res.total.toLocaleString('id-ID')} data`;
    if (!res.items.length) {
      mount(body, html`<div class="empty empty-inline"><p><strong>${state.q ? 'Tidak ada hasil' : (cfg.emptyText || 'Belum ada data')}</strong></p>
        ${state.q ? html`<p class="muted">Coba kata kunci lain.</p>` : (cfg.emptyHint ? html`<p class="muted">${cfg.emptyHint}</p>` : '')}</div>`);
      return;
    }
    const from = (res.page - 1) * res.pageSize + 1;
    const to = from + res.items.length - 1;
    const pages = Math.max(1, Math.ceil(res.total / res.pageSize));
    mount(body, html`
      <div class="table-wrap"><table class="table">
        <thead><tr>${numbered ? html`<th class="col-no">No.</th>` : ''}${cfg.columns.map((c) => html`<th class="${c.cls || ''}">${c.label}</th>`)}${cfg.rowActions ? html`<th class="col-act">Aksi</th>` : ''}</tr></thead>
        <tbody>${res.items.map((it, i) => html`<tr data-i="${i}" class="${cfg.onRowClick ? 'is-clickable' : ''}">
          ${numbered ? html`<td class="col-no" data-label="No.">${from + i}</td>` : ''}
          ${cfg.columns.map((c) => html`<td data-label="${c.label}" class="${c.cls || ''}">${c.render(it)}</td>`)}
          ${cfg.rowActions ? html`<td class="row-actions" data-label="Aksi">${cfg.rowActions(it)}</td>` : ''}</tr>`)}
        </tbody></table></div>
      <div class="pager"><span>Menampilkan ${from.toLocaleString('id-ID')} - ${to.toLocaleString('id-ID')} dari ${res.total.toLocaleString('id-ID')} data</span>
        ${pages > 1 ? pageButtons(res.page, pages) : ''}</div>`);
    $all('[data-go]', body).forEach((b) => b.addEventListener('click', () => {
      state.page = Number(b.dataset.go); load();
      container.querySelector('.list-card')?.scrollIntoView({ block: 'nearest' });
    }));
    if (cfg.onRowClick) {
      $all('tbody tr', body).forEach((tr) => tr.addEventListener('click', (e) => {
        if (e.target.closest('button, a, input, select')) return;
        cfg.onRowClick(res.items[+tr.dataset.i]);
      }));
    }
    cfg.bindActions?.(body, res.items);
  }

  // Ekspor CSV: semua baris sesuai pencarian & filter saat ini (bukan hanya halaman yang tampil).
  const exportBtn = $('[data-export]', container);
  exportBtn?.addEventListener('click', async () => {
    exportBtn.disabled = true;
    try {
      const items = [];
      for (let p = 1; p <= 40; p++) {
        const res = await query(p, 500);
        items.push(...res.items);
        if (items.length >= res.total || !res.items.length) break;
      }
      const tmp = document.createElement('div');
      const text = (v) => {
        tmp.innerHTML = String(v ?? '');
        $all('.cell-sub', tmp).forEach((el) => el.prepend(' — '));
        return tmp.textContent.replace(/\s+/g, ' ').trim();
      };
      const rows = [[...(numbered ? ['No.'] : []), ...cfg.columns.map((c) => c.label)],
        ...items.map((it, i) => [...(numbered ? [i + 1] : []), ...cfg.columns.map((c) => text(c.render(it)))])];
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      downloadCsv(`${slug || 'data'}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
      toast(`${items.length.toLocaleString('id-ID')} baris diekspor ke CSV.`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      exportBtn.disabled = false;
    }
  });

  load();
  loadStats();
  return { reload: () => { loadStats(); return load(); }, state };
}

// ---------------------------------------------------------------------------
// Dialog formulir
// ---------------------------------------------------------------------------
/**
 * formDialog({ title, intro?, fields: [{ name, label, type, options, req, hint, full, placeholder, min, max, step, readonly }],
 *              values, submitText, danger, wide, onSubmit: async (values) => result }) → Promise<result|null>
 * Error dari server (ApiError) ditampilkan di dialog; field yang disebut server disorot.
 */
export function formDialog(cfg) {
  return new Promise((resolve) => {
    const values = cfg.values || {};
    const d = document.createElement('dialog');
    d.className = `dialog ${cfg.wide ? 'dialog-wide' : ''}`;
    const field = (f) => {
      if (f.type === 'section') return html`<h3 class="form-section full">${f.label}</h3>`;
      const v = values[f.name] ?? f.default ?? '';
      const common = html`name="${f.name}" ${f.req ? 'required' : ''} ${f.readonly ? 'readonly' : ''}`;
      let input;
      if (f.type === 'select') {
        input = html`<select ${common}>${(f.placeholderOption !== false) ? html`<option value="">${f.placeholder || '— pilih —'}</option>` : ''}
          ${(f.options || []).map((o) => html`<option value="${o.value}" ${String(v) === String(o.value) ? 'selected' : ''}>${o.label}</option>`)}</select>`;
      } else if (f.type === 'file') {
        input = html`<input name="${f.name}" type="file" accept="${f.accept || FILE_ACCEPT}" ${f.req ? 'required' : ''}>
          ${f.current ? html`<small class="hint">Sudah ada berkas tersimpan. Pilih berkas baru hanya bila ingin mengganti.</small>` : ''}`;
      } else if (f.type === 'textarea') {
        input = html`<textarea ${common} rows="${f.rows || 3}" placeholder="${f.placeholder || ''}">${v}</textarea>`;
      } else {
        input = html`<input ${common} type="${f.type || 'text'}" value="${v}" placeholder="${f.placeholder || ''}"
          ${f.min !== undefined ? html`min="${f.min}"` : ''} ${f.max !== undefined ? html`max="${f.max}"` : ''} ${f.step ? html`step="${f.step}"` : ''}
          ${f.type === 'number' ? 'inputmode="decimal"' : ''} autocomplete="off">`;
      }
      return html`<label class="field ${f.full ? 'full' : ''}"><span>${f.label}${f.req ? html` <em class="req">*</em>` : ''}</span>${input}
        ${f.hint ? html`<small class="hint">${f.hint}</small>` : ''}</label>`;
    };
    d.innerHTML = String(html`
      <form novalidate>
        <h2 class="dialog-title">${cfg.title}</h2>
        ${cfg.intro ? html`<div class="dialog-intro">${cfg.intro}</div>` : ''}
        <div class="form-alert alert alert-error" hidden></div>
        <div class="form-grid">${cfg.fields.map(field)}</div>
        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" data-cancel>Batal</button>
          ${cfg.extraButton ? html`<button type="button" class="btn" data-extra>${cfg.extraButton}</button>` : ''}
          <button type="submit" class="btn ${cfg.danger ? 'btn-danger' : 'btn-primary'}">${cfg.submitText || 'Simpan'}</button>
        </div>
      </form>`);
    document.body.appendChild(d);
    const form = $('form', d);
    const alertBox = $('.form-alert', d);
    let result = null;
    const close = () => { d.close(); };
    d.addEventListener('close', () => { d.remove(); resolve(result); });
    $('[data-cancel]', d).addEventListener('click', close);
    const collect = async () => {
      const out = {};
      for (const f of cfg.fields) {
        const el = f.name && form.elements[f.name];
        if (!el) continue;
        if (f.type === 'file') {
          out[f.name] = el.files[0] ? await readFilePayload(el.files[0]) : null;
        } else out[f.name] = el.value.trim();
      }
      return out;
    };
    const run = async (extra) => {
      const btn = $('[type=submit]', d);
      const label = btn.textContent;
      alertBox.hidden = true;
      $all('[aria-invalid]', form).forEach((e) => e.removeAttribute('aria-invalid'));
      btn.disabled = true;
      btn.textContent = 'Memproses…';
      try {
        result = await cfg.onSubmit(await collect(), { extra, requestId: newRequestId() });
        if (result !== undefined) close();
      } catch (err) {
        if (cfg.onError && (await cfg.onError(err, await collect()))) { result = cfg.onErrorResult; close(); return; }
        alertBox.textContent = err.message;
        alertBox.hidden = false;
        const fld = err.details?.field && form.elements[err.details.field];
        if (fld) { fld.setAttribute('aria-invalid', 'true'); fld.focus(); }
        alertBox.scrollIntoView({ block: 'nearest' });
      } finally {
        btn.disabled = false;
        btn.textContent = label;
      }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); run(false); });
    $('[data-extra]', d)?.addEventListener('click', () => run(true));
    d.showModal();
    const first = form.querySelector('input:not([readonly]), select, textarea');
    first?.focus();
  });
}

// ---------------------------------------------------------------------------
// Berkas (unggah/unduh lewat API; berkas tetap privat di Drive sekolah)
// ---------------------------------------------------------------------------
export const FILE_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,.xls,.xlsx,.pptx';
const EXT_MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };

/** File → { namaFile, mimeType, data(base64) }. Maks 5 MB (sama dengan batas server). */
export function readFilePayload(file) {
  return new Promise((resolve, reject) => {
    if (file.size > 5 * 1024 * 1024) { reject(new Error(`Berkas "${file.name}" lebih dari 5 MB. Perkecil dulu (mis. kompres foto).`)); return; }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const mimeType = EXT_MIME[ext] || file.type;
    const r = new FileReader();
    r.onload = () => resolve({ namaFile: file.name, mimeType, data: String(r.result).split(',')[1] || '' });
    r.onerror = () => reject(new Error('Berkas tidak dapat dibaca.'));
    r.readAsDataURL(file);
  });
}

/** Ambil berkas dari API lalu tampilkan (gambar) atau unduh (lainnya). */
export async function openFile(action, payload) {
  const f = await api(action, payload);
  if (/^image\//.test(f.mimeType)) {
    const d = document.createElement('dialog');
    d.className = 'dialog dialog-wide';
    d.innerHTML = String(html`<div class="dlg"><h2 class="dialog-title">${f.namaFile}</h2><img class="viewer-img" alt="${f.namaFile}" src="data:${f.mimeType};base64,${f.data}">
      <div class="dialog-actions"><button type="button" class="btn" data-dl>Unduh</button><button type="button" class="btn btn-primary" data-close>Tutup</button></div></div>`);
    document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    $('[data-close]', d).addEventListener('click', () => d.close());
    $('[data-dl]', d).addEventListener('click', () => downloadBase64(f));
    d.showModal();
    return;
  }
  downloadBase64(f);
}

export function downloadBase64(f) {
  const bin = atob(f.data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: f.mimeType }));
  const a = document.createElement('a');
  a.href = url; a.download = f.namaFile; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Ringkas: panggil API tulis dengan requestId baru. */
export function save(action, payload, requestId) {
  return api(action, payload, { requestId: requestId || newRequestId() });
}

/**
 * Unduh CSV (dibuka di Excel). Sel yang diawali = + - @ diberi tanda kutip tunggal
 * agar tidak dieksekusi sebagai rumus (CSV injection).
 */
export function downloadCsv(filename, rows) {
  const cell = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[";\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/** Grafik batang sederhana (CSS) — label + nilai. */
export function barChart(series, { max } = {}) {
  const top = max || Math.max(1, ...series.map((s) => s.jumlah));
  return html`<div class="vbars">${series.map((s) => html`<div title="${s.label}: ${s.jumlah}">
    <b class="vbar" data-h="${Math.round((s.jumlah / top) * 100)}"></b><span>${s.short || s.label}</span></div>`)}</div>`;
}
/** Panggil setelah mount untuk mengatur tinggi batang (CSP melarang style inline). */
export function applyBars(root) {
  root.querySelectorAll('[data-h]').forEach((b) => { b.style.height = Math.max(2, +b.dataset.h) + '%'; });
  root.querySelectorAll('[data-w]').forEach((b) => { b.style.width = Math.max(0, +b.dataset.w) + '%'; });
}

export { escapeHtml };
