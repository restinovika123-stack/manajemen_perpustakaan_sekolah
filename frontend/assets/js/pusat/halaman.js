// Halaman panel super admin: dashboard, daftar lisensi, buat lisensi, dan detail pembeli.
import { CONFIG } from '../config.js';
import { ApiError, newRequestId } from '../api.js';
import { icon } from '../icons.js';
import { html, mount, $, $all, toast, withBusy, showFormError, formValues, dialog, formatDateTime } from '../ui.js';
import { pageHead, downloadCsv } from '../components.js';
import { PESAN, nomorWa, rapikanNomor, tautanWa } from './wa.js';
import { HARGA_BAKU, KONDISI, bacaHarga, barisCsv, hariSejak, kondisi, namaSekolah, perluTindak, ringkasPenjualan, rupiah, saring, tanggal } from './data.js';

const hariIni = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD waktu setempat
const pil = (l) => html`<span class="pill ${KONDISI[kondisi(l)].pill}">${KONDISI[kondisi(l)].label}</span>`;
const kpi = (tone, ic, value, label, href) => html`<a class="kpi kpi-${tone}" href="${href}"><span class="kpi-ico">${icon(ic)}</span>
  <span><b>${typeof value === 'number' ? value.toLocaleString('id-ID') : value}</b><small>${label}</small></span></a>`;

async function salin(teks, pesan) {
  try { await navigator.clipboard.writeText(teks); toast(pesan, 'success'); }
  catch { toast('Tidak dapat menyalin otomatis. Salin secara manual.', 'warn'); }
}

export function buatHalaman({ call, base, go }) {
  // Daftar disimpan sementara agar pindah halaman tidak menunggu server; dibaca ulang setelah ada perubahan.
  let data = null;
  const muat = async (ulang = false) => { if (!data || ulang) data = await call('licenses.list'); return data; };
  const punyaPenjualan = (d) => (d.fitur || []).includes('penjualan');
  const lupakan = () => { data = null; };

  const infoPusatLama = html`<div class="alert alert-warn">Pencatatan penjualan belum aktif. Perbarui kode <b>Pusat.gs</b> di Apps Script Pusat Lisensi,
    lalu buat versi baru dari deployment yang sama. Fitur lain tetap bisa dipakai.</div>`;

  // ---------- Dashboard ----------
  async function dashboard(main, s, _q, _id, ulang = false) {
    document.title = 'Dashboard — Pusat Lisensi';
    const d = await muat(ulang);
    const jual = punyaPenjualan(d);
    const n = (k) => d.items.filter((l) => kondisi(l) === k).length;
    const tindak = perluTindak(d.items, CONFIG.VERSION);
    const r = ringkasPenjualan(d.items, hariIni());
    const bulanIni = r.seri[r.seri.length - 1];
    const maks = Math.max(1, ...r.seri.map((x) => x.omzet));

    mount(main, html`<div class="page">
      ${pageHead({ title: `Halo, ${s.user.nama}`, subtitle: 'Ringkasan lisensi, pembeli, dan penjualan Pustaka Sekolah.',
        actions: html`<a class="btn btn-primary" href="#/lisensi/baru">${icon('plus')} Buat lisensi</a><button class="btn" id="ulang" type="button">${icon('undo')} Muat ulang</button>` })}
      ${jual ? '' : infoPusatLama}
      <section class="kpis kpis-4" aria-label="Ringkasan">
        ${kpi('blue', 'key', d.items.length, 'Total lisensi', '#/lisensi')}
        ${kpi('green', 'check', n('aktif'), 'Sudah terpasang', '#/lisensi?status=aktif')}
        ${kpi('orange', 'hourglass', n('belum'), 'Belum dipasang', '#/lisensi?status=belum')}
        ${jual ? kpi('purple', 'activity', rupiah(bulanIni.omzet), 'Omzet bulan ini', '#/lisensi')
          : kpi('purple', 'activity', d.summary.aktif7Hari, 'Dipakai 7 hari terakhir', '#/lisensi')}
      </section>
      <div class="pusat-grid">
        <section class="panel">
          <div class="panel-head"><h2>${icon('bell', 'panel-ico c-gold-ink')} Perlu ditindaklanjuti</h2>${tindak.length ? html`<span class="muted small">${tindak.length} pembeli</span>` : ''}</div>
          ${tindak.length ? html`<ul class="tindak">${tindak.slice(0, 8).map((t) => html`<li>
              <div><a href="#/lisensi/${t.l.lisensiId}"><b>${t.l.namaPemegang}</b></a><span class="muted small">${namaSekolah(t.l) || 'Sekolah belum dicatat'}</span><span class="small">${t.alasan}</span></div>
              ${t.jenis ? html`<a class="btn btn-small btn-wa" href="${tautanWa(t.l, base, t.jenis)}" target="_blank" rel="noopener noreferrer" title="${PESAN[t.jenis].label}">Kirim WA</a>`
                : html`<a class="btn btn-small" href="#/lisensi/${t.l.lisensiId}">Buka</a>`}</li>`)}</ul>
              ${tindak.length > 8 ? html`<p class="muted small">Dan ${tindak.length - 8} lainnya di Daftar Lisensi.</p>` : ''}`
            : html`<p class="muted">Tidak ada. Semua pembeli sudah memasang dan aktif memakai aplikasi.</p>`}
        </section>
        <section class="panel">
          ${jual ? html`<div class="panel-head"><h2>${icon('activity', 'panel-ico c-blue-ink')} Omzet 6 bulan terakhir</h2></div>
            <table class="omzet"><thead class="sr-only"><tr><th>Bulan</th><th>Grafik</th><th>Omzet</th></tr></thead><tbody>${r.seri.map((x) => html`<tr title="${x.label}: ${rupiah(x.omzet)} dari ${x.jumlah} penjualan">
              <th scope="row">${x.label}</th><td class="omzet-bar" aria-hidden="true"><svg width="100%" height="16">${x.omzet ? html`<rect width="${Math.max(1, (x.omzet / maks) * 100).toFixed(1)}%" height="16" rx="4"/>` : ''}</svg></td>
              <td class="omzet-nilai">${rupiah(x.omzet)}</td></tr>`)}</tbody></table>
            <dl class="omzet-total"><div><dt>Total omzet</dt><dd>${rupiah(r.total)}</dd></div><div><dt>Penjualan lunas</dt><dd>${r.jumlah}</dd></div><div><dt>Uang dikembalikan</dt><dd>${r.refund}</dd></div></dl>
            ${r.tanpaCatatan ? html`<p class="muted small">${r.tanpaCatatan} lisensi belum punya data pembelian, jadi belum terhitung.</p>` : ''}`
          : html`<div class="panel-head"><h2>${icon('activity', 'panel-ico c-blue-ink')} Penjualan</h2></div><p class="muted">Omzet tampil di sini setelah kode Pusat Lisensi diperbarui.</p>`}
        </section>
      </div>
      <section class="panel">
        <div class="panel-head"><h2>${icon('users', 'panel-ico c-blue-ink')} Pembeli terbaru</h2><a class="small" href="#/lisensi">Lihat semua</a></div>
        ${d.items.length ? html`<ul class="tindak">${d.items.slice(0, 5).map((l) => html`<li><div><a href="#/lisensi/${l.lisensiId}"><b>${l.namaPemegang}</b></a>
          <span class="muted small">${namaSekolah(l) || 'Sekolah belum dicatat'} · ${tanggal(l.createdAt)}</span></div>${pil(l)}</li>`)}</ul>` : html`<p class="muted">Belum ada pembeli. Buat lisensi pertama dengan tombol di atas.</p>`}
      </section></div>`);
    $('#ulang', main).addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
      try { await dashboard(main, s, null, null, true); toast('Data diperbarui.', 'success'); } catch (err) { toast(err.message, 'error'); }
    }));
  }

  // ---------- Daftar ----------
  async function daftar(main, s, query) {
    document.title = 'Daftar Lisensi — Pusat Lisensi';
    const d = await muat();
    const jual = punyaPenjualan(d);
    const f = { status: KONDISI[query.get('status')] ? query.get('status') : '', q: '' };
    mount(main, html`<div class="page">
      ${pageHead({ title: 'Daftar Lisensi', subtitle: 'Semua pembeli dan status pemasangannya. Klik nama pembeli untuk melihat detail.',
        actions: html`<a class="btn btn-primary" href="#/lisensi/baru">${icon('plus')} Buat lisensi</a><button class="btn" id="csv" type="button">${icon('download')} Unduh Excel (CSV)</button>` })}
      <section class="panel panel-flush">
        <div class="saring"><input id="q" type="search" placeholder="Cari nama, sekolah, nomor WA, kode, pesanan…" aria-label="Cari lisensi">
          <div class="saring-tombol" role="group" aria-label="Saring status">${[['', 'Semua'], ...Object.entries(KONDISI).map(([k, v]) => [k, v.label])].map(([k, label]) => html`
            <button type="button" data-status="${k}" aria-pressed="false">${label} <b>${saring(d.items, { status: k }).length}</b></button>`)}</div></div>
        <div id="isi"></div>
      </section></div>`);
    const gambar = () => {
      const baris = saring(d.items, f);
      $all('[data-status]', main).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.status === f.status)));
      mount($('#isi', main), baris.length ? html`<div class="table-wrap"><table class="table">
        <thead><tr><th>Pembeli</th><th>Sekolah</th><th>Kode lisensi</th><th>Status</th><th>Terakhir aktif</th>${jual ? html`<th>Pembelian</th>` : ''}<th><span class="sr-only">Aksi</span></th></tr></thead>
        <tbody>${baris.map((l) => html`<tr>
          <td data-label="Pembeli"><a href="#/lisensi/${l.lisensiId}"><b>${l.namaPemegang}</b></a><div class="muted small">${l.kontak || 'Nomor belum dicatat'}</div></td>
          <td data-label="Sekolah">${namaSekolah(l) || '—'}${l.npsnTerlapor ? html`<div class="muted small">NPSN ${l.npsnTerlapor}</div>` : ''}</td>
          <td data-label="Kode lisensi"><span class="lic-code"><code>${l.kodeLisensi}</code><button class="btn btn-small btn-ghost" type="button" data-salin="${l.kodeLisensi}" aria-label="Salin kode" title="Salin kode">${icon('copy')}</button></span></td>
          <td data-label="Status">${pil(l)}</td>
          <td data-label="Terakhir aktif">${l.lastCheckAt ? tanggal(l.lastCheckAt) : '—'}</td>
          ${jual ? html`<td data-label="Pembelian">${l.penjualan ? html`${rupiah(l.penjualan.harga)}<div class="muted small">${l.penjualan.statusBayar === 'refund' ? 'Uang dikembalikan' : tanggal(l.penjualan.tanggalBayar)}</div>` : '—'}</td>` : ''}
          <td class="row-actions"><a class="btn btn-small" href="#/lisensi/${l.lisensiId}">Detail</a></td></tr>`)}</tbody></table></div>`
        : html`<div class="empty"><p class="muted">${d.items.length ? 'Tidak ada lisensi yang cocok dengan pencarian atau saringan ini.' : 'Belum ada lisensi. Klik “Buat lisensi” untuk pembeli pertama.'}</p></div>`);
      $all('[data-salin]', main).forEach((b) => b.addEventListener('click', () => salin(b.dataset.salin, 'Kode disalin.')));
    };
    $('#q', main).addEventListener('input', (e) => { f.q = e.target.value; gambar(); });
    $all('[data-status]', main).forEach((b) => b.addEventListener('click', () => { f.status = b.dataset.status; gambar(); }));
    $('#csv', main).addEventListener('click', () => {
      const baris = saring(d.items, f);
      if (!baris.length) return toast('Tidak ada data untuk diunduh.', 'warn');
      downloadCsv(`lisensi-${hariIni()}.csv`, barisCsv(baris));
      toast(`${baris.length} lisensi diunduh.`, 'success');
    });
    gambar();
  }

  // ---------- Isian formulir (buat & ubah) ----------
  const isian = (l, jual) => html`
    <fieldset class="isian"><legend>Pembeli</legend><div class="grid-2">
      <label class="field"><span>Nama pembeli</span><input name="namaPemegang" required maxlength="120" value="${l.namaPemegang || ''}"></label>
      <label class="field"><span>Nomor WhatsApp pembeli</span><input name="kontak" type="tel" inputmode="tel" autocomplete="off" required maxlength="120" value="${l.kontak || ''}" placeholder="mis. 081234567890"></label>
      <label class="field"><span>Nama sekolah</span><input name="namaSekolah" maxlength="150" value="${l.namaSekolah || ''}"></label>
      <label class="field"><span>Berlaku sampai</span><input name="berlakuSampai" type="date" value="${l.berlakuSampai || ''}"><small class="hint">Kosongkan untuk lisensi selamanya.</small></label>
    </div></fieldset>
    ${jual ? html`<fieldset class="isian"><legend>Pembelian</legend><div class="grid-2">
      <label class="field"><span>Harga (Rp)</span><input name="harga" inputmode="numeric" autocomplete="off" maxlength="16" value="${l.penjualan ? l.penjualan.harga.toLocaleString('id-ID') : ''}"><small class="hint">Isi 0 bila gratis. Kosongkan bila tidak dicatat.</small></label>
      <label class="field"><span>Tanggal bayar</span><input name="tanggalBayar" type="date" value="${l.penjualan?.tanggalBayar || ''}"></label>
      <label class="field"><span>Nomor pesanan Lynk.id</span><input name="nomorPesanan" autocomplete="off" maxlength="80" value="${l.penjualan?.nomorPesanan || ''}"></label>
      ${l.lisensiId ? html`<label class="field"><span>Status pembayaran</span><select name="statusBayar"><option value="lunas">Lunas</option><option value="refund" ${l.penjualan?.statusBayar === 'refund' ? 'selected' : ''}>Uang dikembalikan</option></select></label>` : ''}
    </div></fieldset>` : ''}
    <label class="field"><span>Catatan</span><input name="catatan" maxlength="500" value="${l.catatan || ''}"></label>`;

  /** Baca dan periksa isian; melempar ApiError bila keliru. kontakLama boleh dibiarkan (mis. email dari data lama). */
  function bacaIsian(form, kontakLama) {
    const v = formValues(form);
    if (kontakLama === undefined || (v.kontak && v.kontak !== kontakLama)) {
      const n = rapikanNomor(v.kontak);
      if (v.namaPemegang && !n) throw new ApiError('VALIDATION', 'Nomor WhatsApp belum sesuai. Contoh: 081234567890.', { field: 'kontak' });
      v.kontak = n;
    }
    if (v.harga !== undefined) {
      const h = bacaHarga(v.harga);
      if (h === null) throw new ApiError('VALIDATION', 'Harga harus angka. Contoh: 99.000.', { field: 'harga' });
      v.harga = h;
    }
    return v;
  }

  // ---------- Buat lisensi ----------
  async function baru(main) {
    document.title = 'Buat Lisensi — Pusat Lisensi';
    const d = await muat();
    const jual = punyaPenjualan(d);
    mount(main, html`<div class="page">
      ${pageHead({ title: 'Buat Lisensi', subtitle: 'Cocokkan dulu bukti bayar pembeli dengan pembayaran yang masuk, lalu isi datanya di sini.' })}
      ${jual ? '' : infoPusatLama}
      <section class="panel pusat-form"><form id="buat" novalidate><div class="form-alert alert alert-error" hidden></div>
        ${isian({ penjualan: { harga: HARGA_BAKU, tanggalBayar: hariIni() } }, jual)}
        <button class="btn btn-primary" type="submit">${icon('key')} Buat kode lisensi</button></form></section></div>`);
    const form = $('#buat', main);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(form, null);
      await withBusy(form.querySelector('[type=submit]'), async () => {
        try {
          const { license: l } = await call('licenses.create', bacaIsian(form), { requestId: newRequestId() });
          lupakan();
          await dialog({
            title: 'Lisensi dibuat',
            body: html`<p>Kirimkan kode ini kepada <strong>${l.namaPemegang}</strong> (${l.kontak}).</p><p><code class="big">${l.kodeLisensi}</code></p>
              <p><a class="btn btn-wa" href="${tautanWa(l, base)}" target="_blank" rel="noopener noreferrer">Kirim ke WhatsApp pembeli</a></p>
              <p class="muted small">WhatsApp terbuka dengan pesan yang sudah terisi. Periksa lalu tekan Kirim. Pesan ini bisa dikirim ulang dari halaman detail pembeli.</p>`,
            confirmText: 'Lihat detail', hideCancel: true,
          });
          go('/lisensi/' + l.lisensiId);
        } catch (err) { showFormError(form, err); }
      });
    });
  }

  // ---------- Detail ----------
  async function detail(main, s, query, id) {
    document.title = 'Detail Lisensi — Pusat Lisensi';
    const d = await muat();
    const jual = punyaPenjualan(d);
    const l = d.items.find((x) => x.lisensiId === id);
    if (!l) {
      mount(main, html`<div class="page">${pageHead({ title: 'Lisensi tidak ditemukan', subtitle: 'Lisensi ini tidak ada di Pusat Lisensi.', actions: html`<a class="btn" href="#/lisensi">Kembali ke daftar</a>` })}</div>`);
      return;
    }
    const k = kondisi(l);
    const p = l.penjualan;
    const adaWa = !!nomorWa(l.kontak);
    const jenisAwal = perluTindak([l], CONFIG.VERSION)[0]?.jenis || 'kode';
    const baris = (ic, label, isi) => html`<li>${icon(ic)}<span>${label}</span><b>${isi}</b></li>`;
    mount(main, html`<div class="page">
      ${pageHead({ crumb: html`<a href="#/lisensi">Daftar Lisensi</a>`, title: l.namaPemegang, subtitle: namaSekolah(l) || 'Sekolah belum dicatat',
        actions: html`<button class="btn btn-primary" id="ubah" type="button">${icon('edit')} Ubah data</button>` })}
      <section class="panel detail-kode"><div><span class="muted small">Kode lisensi</span><code>${l.kodeLisensi}</code></div>${pil(l)}
        <button class="btn" id="salin" type="button">${icon('copy')} Salin kode</button></section>
      ${p?.statusBayar === 'refund' && l.status === 'aktif' ? html`<div class="alert alert-warn">Uang pembeli sudah dikembalikan, tetapi lisensinya masih aktif. Nonaktifkan di bagian bawah halaman ini.</div>` : ''}
      <div class="pusat-grid">
        <section class="panel"><div class="panel-head"><h2>${icon('user', 'panel-ico c-blue-ink')} Pembeli dan lisensi</h2></div><ul class="info-list">
          ${baris('phone', 'WhatsApp', l.kontak || 'Belum dicatat')}
          ${baris('school', 'Sekolah saat membeli', l.namaSekolah || '—')}
          ${baris('calendar', 'Lisensi dibuat', formatDateTime(l.createdAt))}
          ${baris('clock', 'Berlaku sampai', tanggal(l.berlakuSampai) || 'Selamanya')}
          ${l.catatan ? baris('file', 'Catatan', l.catatan) : ''}</ul></section>
        <section class="panel"><div class="panel-head"><h2>${icon('monitor', 'panel-ico c-blue-ink')} Pemasangan</h2></div>${l.terikat ? html`<ul class="info-list">
          ${baris('school', 'Nama di aplikasi', l.namaSekolahTerlapor || '—')}
          ${baris('idcard', 'NPSN', l.npsnTerlapor || '—')}
          ${baris('check', 'Dipasang', formatDateTime(l.terikatAt))}
          ${baris('activity', 'Terakhir aktif', l.lastCheckAt ? formatDateTime(l.lastCheckAt) : '—')}
          ${baris('download', 'Versi aplikasi', l.lastVersion || '—')}
          ${baris('users', 'Jumlah akun petugas', l.jumlahAkun || 0)}</ul>`
          : html`<p class="muted">Aplikasi belum dipasang${hariSejak(l.createdAt) >= 1 ? ` sejak lisensi dibuat ${hariSejak(l.createdAt)} hari lalu` : ''}. Data sekolah muncul di sini setelah kodenya diaktifkan.</p>`}</section>
        ${jual ? html`<section class="panel"><div class="panel-head"><h2>${icon('tag', 'panel-ico c-gold-ink')} Pembelian</h2></div>${p ? html`<ul class="info-list">
          ${baris('tag', 'Harga', rupiah(p.harga))}
          ${baris('calendar', 'Tanggal bayar', tanggal(p.tanggalBayar) || '—')}
          ${baris('file', 'Nomor pesanan', p.nomorPesanan || '—')}
          ${baris('check', 'Pembayaran', p.statusBayar === 'refund' ? 'Uang dikembalikan' : 'Lunas')}</ul>`
          : html`<p class="muted">Pembelian belum dicatat. Klik “Ubah data” untuk mengisinya.</p>`}</section>` : ''}
        <section class="panel"><div class="panel-head"><h2>${icon('bell', 'panel-ico c-gold-ink')} Pesan WhatsApp</h2></div>${adaWa ? html`
          <label class="field"><span>Pilih pesan</span><select id="jenis">${Object.entries(PESAN).map(([key, v]) => html`<option value="${key}" ${key === jenisAwal ? 'selected' : ''}>${v.label}</option>`)}</select></label>
          <label class="field"><span>Isi pesan (bisa diubah)</span><textarea id="teks" rows="9"></textarea></label>
          <a class="btn btn-wa" id="kirim" href="${tautanWa(l, base, jenisAwal)}" target="_blank" rel="noopener noreferrer">Buka di WhatsApp</a>`
          : html`<p class="muted">Isi nomor WhatsApp pembeli lewat “Ubah data” agar pesan bisa dikirim.</p>`}</section>
      </div>
      <section class="panel"><div class="panel-head"><h2>${icon('shield', 'panel-ico c-blue-ink')} Pengaturan lisensi</h2></div><ul class="tindak">
        <li><div><b>${l.status === 'aktif' ? 'Nonaktifkan lisensi' : 'Aktifkan lisensi'}</b><span class="muted small">${l.status === 'aktif' ? 'Sekolah tidak dapat login lagi. Data sekolah tidak dihapus.' : 'Sekolah dapat login kembali.'}</span></div>
          <button class="btn ${l.status === 'aktif' ? 'btn-danger-ghost' : ''}" id="status" type="button">${l.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}</button></li>
        ${s.user.role === 'superadmin' && l.terikat ? html`<li><div><b>Lepas ikatan spreadsheet</b><span class="muted small">Dipakai bila sekolah pindah akun Google atau memasang ulang di spreadsheet baru.</span></div>
          <button class="btn" id="lepas" type="button">Lepas ikatan</button></li>` : ''}</ul></section></div>`);

    const segarkan = async () => { lupakan(); await detail(main, s, query, id); };
    const jalankan = (btn, aksi, isi, sukses) => withBusy(btn, async () => {
      try { await call(aksi, { lisensiId: id, ...isi }, { requestId: newRequestId() }); toast(sukses, 'success'); await segarkan(); }
      catch (err) { toast(err.message, 'error'); }
    });
    $('#salin', main).addEventListener('click', () => salin(l.kodeLisensi, 'Kode disalin.'));
    if (adaWa) {
      const teks = $('#teks', main);
      const tautan = () => { $('#kirim', main).href = tautanWa(l, base, 'kode', teks.value); };
      const isi = () => { teks.value = PESAN[$('#jenis', main).value].teks(l, base); tautan(); };
      $('#jenis', main).addEventListener('change', isi);
      teks.addEventListener('input', tautan);
      isi();
    }
    $('#status', main).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const next = l.status === 'aktif' ? 'nonaktif' : 'aktif';
      const ok = await dialog({
        title: next === 'nonaktif' ? 'Nonaktifkan lisensi?' : 'Aktifkan lisensi?',
        body: next === 'nonaktif'
          ? html`Sekolah <strong>${namaSekolah(l) || l.namaPemegang}</strong> tidak dapat login setelah pengecekan berikutnya (paling lambat ±12 jam). Data sekolah tidak dihapus.`
          : html`Sekolah dapat login kembali setelah pengecekan berikutnya (paling lambat ±12 jam).`,
        confirmText: next === 'nonaktif' ? 'Nonaktifkan' : 'Aktifkan', danger: next === 'nonaktif',
      });
      if (ok) await jalankan(btn, 'licenses.update', { status: next }, 'Status lisensi diperbarui.');
    });
    $('#lepas', main)?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const ok = await dialog({
        title: 'Lepas ikatan spreadsheet?',
        body: html`Kode <code>${l.kodeLisensi}</code> dapat diaktifkan di spreadsheet lain. Spreadsheet lama akan ditolak pada pengecekan berikutnya.`,
        confirmText: 'Lepas ikatan', danger: true,
      });
      if (ok) await jalankan(btn, 'licenses.resetBinding', {}, 'Ikatan dilepas.');
    });
    $('#ubah', main).addEventListener('click', () => ubah(l, jual, segarkan));
  }

  function ubah(l, jual, selesai) {
    const d = document.createElement('dialog');
    d.className = 'dialog dialog-lebar';
    d.innerHTML = String(html`<form id="ed" novalidate><h2 class="dialog-title">Ubah data pembeli</h2><div class="form-alert alert alert-error" hidden></div>
      ${isian(l, jual)}<div class="dialog-actions"><button type="button" class="btn btn-ghost" id="batal">Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></form>`);
    document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    d.showModal();
    $('#batal', d).addEventListener('click', () => d.close());
    const f = $('#ed', d);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(f, null);
      await withBusy(f.querySelector('[type=submit]'), async () => {
        try {
          await call('licenses.update', { lisensiId: l.lisensiId, ...bacaIsian(f, l.kontak) }, { requestId: newRequestId() });
          d.close();
          toast('Data pembeli diperbarui.', 'success');
          await selesai();
        } catch (err) { if (d.open) showFormError(f, err); else toast(err.message, 'error'); }
      });
    });
  }

  return { dashboard, daftar, baru, detail, lupakan };
}
