// Helper tampilan. Semua nilai yang disisipkan lewat html`` otomatis di-escape.

class SafeHtml {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}

export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderValue(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof SafeHtml) return v.s;
  if (Array.isArray(v)) return v.map(renderValue).join('');
  return escapeHtml(v);
}

/** Template HTML aman: html`<p>${nama}</p>` */
export function html(strings, ...values) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < values.length) out += renderValue(values[i]);
  });
  return new SafeHtml(out);
}

/**
 * Tata letak layar masuk dua kolom (storyboard S-01–S-04): panel identitas biru tua + kartu formulir.
 * opts.icon: path ikon relatif halaman; opts.title/subtitle/headline/lead/foot: teks panel kiri.
 */
export function authLayout(card, opts = {}) {
  return html`
    <div class="auth">
      <aside class="auth-side">
        <div class="auth-logo"><img src="${opts.icon || 'assets/img/icon.svg'}" alt="" width="30" height="30">
          <div><b>${opts.title || 'Pustaka Sekolah'}</b><small>${opts.subtitle || 'Aplikasi manajemen perpustakaan'}</small></div></div>
        <div><h2>${opts.headline || 'Administrasi perpustakaan sekolah dalam satu tempat.'}</h2>
          <p>${opts.lead || 'Koleksi, anggota, peminjaman, kunjungan, inventaris, kegiatan literasi, dan laporan pemeriksaan.'}</p></div>
        <small>${opts.foot || 'Data tersimpan di Google Spreadsheet milik sekolah Anda.'}</small>
      </aside>
      <div class="auth-main"><div class="auth-card">${card}</div></div>
    </div>`;
}

export function mount(el, content) {
  el.innerHTML = String(content);
}

export function $(sel, root = document) {
  return root.querySelector(sel);
}

export function $all(sel, root = document) {
  return [...root.querySelectorAll(sel)];
}

// ---------- Toast ----------
export function toast(message, type = 'info', ms = 4000) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// ---------- Status proses pada tombol/form ----------
export async function withBusy(button, fn) {
  const form = button?.form;
  const label = button?.textContent;
  if (button) {
    button.disabled = true;
    button.classList.add('is-busy');
    button.textContent = 'Memproses…';
  }
  form?.setAttribute('aria-busy', 'true');
  try {
    return await fn();
  } finally {
    if (button) {
      button.disabled = false;
      button.classList.remove('is-busy');
      button.textContent = label;
    }
    form?.removeAttribute('aria-busy');
  }
}

/** Tampilkan pesan error di form (dan sorot field jika server menyebutkannya). */
export function showFormError(form, err) {
  $all('.field-error', form).forEach((e) => e.remove());
  $all('[aria-invalid]', form).forEach((e) => e.removeAttribute('aria-invalid'));
  const box = $('.form-alert', form);
  if (box) {
    box.textContent = err ? err.message : '';
    box.hidden = !err;
  }
  const field = err?.details?.field;
  const input = field ? form.elements[field] : null;
  if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  } else if (err && box) {
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

export function formValues(form) {
  const out = {};
  new FormData(form).forEach((v, k) => { out[k] = typeof v === 'string' ? v.trim() : v; });
  return out;
}

// ---------- Dialog ----------
export function dialog({ title, body, confirmText = 'OK', cancelText = 'Batal', danger = false, hideCancel = false }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialog';
    d.innerHTML = String(html`
      <form method="dialog">
        <h2 class="dialog-title">${title}</h2>
        <div class="dialog-body">${body}</div>
        <div class="dialog-actions">
          ${hideCancel ? '' : html`<button value="cancel" class="btn btn-ghost">${cancelText}</button>`}
          <button value="ok" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${confirmText}</button>
        </div>
      </form>`);
    document.body.appendChild(d);
    d.addEventListener('close', () => {
      resolve(d.returnValue === 'ok');
      d.remove();
    });
    d.showModal();
  });
}

/** Tampilkan password sementara sekali saja. */
export function showTempPassword(username, tempPassword) {
  return dialog({
    title: 'Password sementara',
    body: html`
      <p>Berikan informasi ini kepada pemilik akun. Password ini <strong>hanya ditampilkan sekali</strong>
      dan wajib diganti saat login pertama.</p>
      <dl class="kv">
        <dt>Username</dt><dd><code>${username}</code></dd>
        <dt>Password sementara</dt><dd><code class="big">${tempPassword}</code></dd>
      </dl>`,
    confirmText: 'Sudah saya catat',
    hideCancel: true,
  });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}
