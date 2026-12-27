// Sirkulasi — storyboard S-13–S-20: peminjaman, pengembalian, riwayat, keterlambatan & denda.
import { CONFIG } from '../config.js';
import { api, newRequestId } from '../api.js';
import { html, mount, $, $all, toast, dialog, escapeHtml } from '../ui.js';
import { pageHead, pill, createListView, formDialog, save, rupiah, tanggal } from '../components.js';
import { receiptHtml, printReceipt } from '../print.js';
import { tombolKamera } from '../kamera.js';

const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const KONDISI = [['baik', 'Baik'], ['rusak_ringan', 'Rusak ringan'], ['rusak_berat', 'Rusak berat']];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function steps(labels, cur) {
  return html`<div class="steps">${labels.map((l, i) => html`<div class="${i < cur ? 'is-done' : i === cur ? 'is-on' : ''}"><i>${i < cur ? '✓' : i + 1}</i><span>${l}</span></div>`)}</div>`;
}

// =============================================================== Peminjaman (S-13–S-15)
export function renderLoan(main, { navigate }) {
  document.title = `Peminjaman — ${CONFIG.APP_NAME}`;
  const st = { member: null, check: null, books: [], error: '' };

  const shell = (body, step) => mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Transaksi', title: step === 2 ? 'Peminjaman tersimpan' : 'Peminjaman baru',
      actions: html`<a class="btn" href="#/modul/pengembalian">Pengembalian</a><a class="btn" href="#/modul/riwayat">Riwayat</a>` })}
    ${steps(['Anggota', 'Buku & tanggal', 'Selesai'], step)}${body}</div>`);

  // ---- Langkah 1: anggota
  function step1() {
    shell(html`<div class="side-r">
      <div class="stack">
        <label class="scan"><b>ANGGOTA</b><input id="q" placeholder="Pindai kartu atau ketik nama / nomor induk, lalu Enter" autocomplete="off" aria-label="Cari anggota">${tombolKamera('pinjam-anggota', { sekali: true })}</label>
        <section class="card card-flush" id="res" hidden></section>
      </div>
      <section class="card" id="pick"><h2>Anggota terpilih</h2><p class="muted small m0">Belum ada anggota dipilih.</p></section>
    </div>`, 0);
    const q = $('#q', main);
    const res = $('#res', main);
    let timer, items = [];
    const search = async () => {
      const v = q.value.trim();
      if (!v) { res.hidden = true; return; }
      const r = await api('members.list', { q: v, pageSize: 8 });
      items = r.items;
      res.hidden = false;
      mount(res, items.length ? html`<ul class="suggest">${items.map((m, i) => html`<li><button type="button" data-i="${i}">
          <span><b>${m.nama}</b> <span class="muted small">${m.nomorInduk}</span></span><span class="muted small">${m.kelasSnapshot || m.jenisAnggota} · ${m.pinjamanAktif} dipinjam</span></button></li>`)}</ul>`
        : html`<p class="muted small m0 pad">Tidak ditemukan. <a href="#/modul/anggota">Tambah anggota</a></p>`);
      $all('[data-i]', res).forEach((b) => b.addEventListener('click', () => choose(items[+b.dataset.i])));
    };
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 250); });
    q.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      clearTimeout(timer);
      await search();
      // Kode kartu = nomor induk persis → langsung pilih
      const exact = items.find((m) => m.nomorInduk === q.value.trim()) || (items.length === 1 ? items[0] : null);
      if (exact) choose(exact);
    });
    q.focus();
    if (st.member) choose(st.member);
  }

  async function choose(m) {
    st.member = m;
    const pick = $('#pick', main);
    mount(pick, html`<h2>Anggota terpilih</h2><p class="muted small">Memeriksa status…</p>`);
    try {
      st.check = await api('loans.checkMember', { anggotaId: m.anggotaId });
    } catch (err) { mount(pick, html`<div class="alert alert-error">${err.message}</div>`); return; }
    const c = st.check;
    mount(pick, html`<h2>Anggota terpilih</h2>
      <div class="member"><span class="avatar">${initials(c.anggota.nama)}</span><div><b>${c.anggota.nama}</b>
        <span class="cell-sub">${c.anggota.kelasSnapshot || c.anggota.jenisAnggota} · ${c.anggota.nomorInduk}</span></div></div>
      <dl class="kv mt"><dt>Status</dt><dd>${pill(c.anggota.status)}</dd>
        <dt>Pinjaman aktif</dt><dd>${c.pinjamanAktif.length} (sisa kuota ${c.sisaKuota} dari ${c.batas})</dd>
        <dt>Terlambat</dt><dd>${c.terlambat ? html`<span class="text-danger">${c.terlambat} buku</span>` : 'Tidak ada'}</dd></dl>
      ${c.pinjamanAktif.length ? html`<ul class="timeline mt">${c.pinjamanAktif.map((p) => html`<li>${p.judulSnapshot} <span class="muted small">· s.d. ${tanggal(p.jatuhTempo)}</span>
        ${p.hariTerlambat ? pill('terlambat', `${p.hariTerlambat} hari`) : ''}</li>`)}</ul>` : ''}
      ${c.blocked ? html`<div class="alert alert-error mt">${c.blocked}</div>` : ''}
      <button class="btn btn-primary btn-block mt" id="next" ${c.blocked ? 'disabled' : ''}>Lanjut →</button>`);
    $('#next', pick)?.addEventListener('click', step2);
    if (!c.blocked) $('#next', pick).focus();
  }

  // ---- Langkah 2: buku & tanggal
  function step2() {
    const c = st.check;
    shell(html`<div class="side-r">
      <div class="stack">
        <label class="scan"><b>BUKU</b><input id="code" placeholder="Pindai barcode atau ketik nomor induk, lalu Enter" autocomplete="off" aria-label="Kode eksemplar">${tombolKamera('pinjam-buku')}</label>
        <div id="err"></div>
        <section class="card card-flush"><div class="table-wrap"><table class="table">
          <thead><tr><th>No. induk</th><th>Judul</th><th>No. panggil</th><th><span class="sr-only">Hapus</span></th></tr></thead>
          <tbody id="books"></tbody></table></div>
          <div class="pager"><span id="quota"></span></div></section>
      </div>
      <div class="stack">
        <section class="card"><h2>Peminjam</h2><div class="member"><span class="avatar">${initials(c.anggota.nama)}</span><div><b>${c.anggota.nama}</b>
          <span class="cell-sub">${c.anggota.kelasSnapshot || c.anggota.jenisAnggota} · ${c.pinjamanAktif.length} pinjaman aktif</span></div></div>
          <button class="link mt" id="back" type="button">Ganti anggota</button></section>
        <section class="card"><h2>Tanggal</h2>
          <label class="field"><span>Tanggal pinjam</span><input type="date" id="tp" value="${c.tanggalPinjam}" max="${c.tanggalPinjam}"></label>
          <label class="field"><span>Jatuh tempo</span><input type="date" id="jt" value="${c.jatuhTempo}">
            <small class="hint">Otomatis ${c.lamaPinjamHari} hari (melewati hari libur). Bisa diubah.</small></label>
          <label class="field"><span>Catatan</span><input id="cat" placeholder="Opsional"></label>
        </section>
        <button class="btn btn-primary btn-block" id="saveLoan">Simpan peminjaman (Ctrl+Enter)</button>
      </div></div>`, 1);
    const code = $('#code', main);
    const renderBooks = () => {
      mount($('#books', main), st.books.length ? html`${st.books.map((b, i) => html`<tr><td class="mono" data-label="No. induk">${b.eksemplar.nomorInduk}</td>
        <td data-label="Judul">${b.judul}</td><td class="mono" data-label="No. panggil">${b.nomorPanggil || '—'}</td>
        <td class="row-actions"><button class="btn btn-small btn-ghost" data-rm="${i}" aria-label="Hapus">✕</button></td></tr>`)}`
        : html`<tr><td colspan="4" class="muted">Belum ada buku. Pindai barcode buku.</td></tr>`);
      $all('[data-rm]', main).forEach((b) => b.addEventListener('click', () => { st.books.splice(+b.dataset.rm, 1); renderBooks(); code.focus(); }));
      const sisa = c.sisaKuota - st.books.length;
      $('#quota', main).textContent = `${st.books.length} buku dipilih · sisa kuota ${Math.max(0, sisa)}`;
      code.disabled = sisa <= 0;
      code.placeholder = sisa <= 0 ? 'Kuota pinjaman penuh' : 'Pindai barcode atau ketik nomor induk, lalu Enter';
    };
    const showErr = (msg) => mount($('#err', main), msg ? html`<div class="alert alert-error">${msg}</div>` : '');
    code.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const v = code.value.trim();
      if (!v) return;
      code.value = '';
      try {
        const r = await api('copies.lookup', { code: v });
        if (st.books.some((b) => b.eksemplar.eksemplarId === r.eksemplar.eksemplarId)) { showErr(`${r.eksemplar.nomorInduk} sudah ada di daftar.`); return; }
        if (r.eksemplar.status !== 'tersedia') {
          showErr(r.dipinjamOleh
            ? html`<b>${r.eksemplar.nomorInduk} — ${r.judul}</b> sedang dipinjam oleh ${r.dipinjamOleh.nama} (${r.dipinjamOleh.kelas}) sampai ${tanggal(r.dipinjamOleh.jatuhTempo)}.`
            : html`<b>${r.eksemplar.nomorInduk} — ${r.judul}</b> tidak tersedia (status: ${r.eksemplar.status}).`);
          return;
        }
        showErr('');
        st.books.push(r);
        renderBooks();
      } catch (err) { showErr(err.message); }
    });
    const submit = async () => {
      if (!st.books.length) { showErr('Pindai minimal satu buku.'); code.focus(); return; }
      const btn = $('#saveLoan', main);
      btn.disabled = true; btn.textContent = 'Menyimpan…';
      try {
        const r = await save('loans.create', {
          anggotaId: c.anggota.anggotaId, eksemplar: st.books.map((b) => b.eksemplar.eksemplarId),
          tanggalPinjam: $('#tp', main).value, jatuhTempo: $('#jt', main).value, catatan: $('#cat', main).value,
        });
        step3(r);
      } catch (err) { showErr(err.message); btn.disabled = false; btn.textContent = 'Simpan peminjaman (Ctrl+Enter)'; }
    };
    $('#saveLoan', main).addEventListener('click', submit);
    main.onkeydown = (e) => { if (e.key === 'Enter' && e.ctrlKey && $('#saveLoan', main)) { e.preventDefault(); submit(); } };
    $('#back', main).addEventListener('click', () => { st.books = []; step1(); });
    renderBooks();
    code.focus();
  }

  // ---- Langkah 3: selesai & bukti
  function step3(r) {
    main.onkeydown = null;
    const p = r.pinjaman;
    const receipt = receiptHtml({
      judul: 'BUKTI PEMINJAMAN', nomor: p.nomorTransaksi,
      rows: [['Nama', `${r.anggota.nama}${r.anggota.kelas ? ` (${r.anggota.kelas})` : ''}`], ['Tgl', tanggal(p.tanggalPinjam)], ['Batas', html`<b>${tanggal(p.jatuhTempo)}</b>`]],
      items: r.detail.map((d) => [d.judulSnapshot, d.nomorIndukSnapshot]),
      footer: 'Kembalikan paling lambat tanggal batas.',
    });
    shell(html`<div class="side-r">
      <section class="card">
        <div class="alert alert-success"><b>${p.nomorTransaksi} tersimpan.</b> ${r.detail.length} eksemplar berstatus Dipinjam.</div>
        <dl class="kv"><dt>Anggota</dt><dd>${r.anggota.nama}${r.anggota.kelas ? ` (${r.anggota.kelas})` : ''}</dd>
          <dt>Buku</dt><dd>${r.detail.map((d) => html`${d.judulSnapshot} <span class="muted small">${d.nomorIndukSnapshot}</span><br>`)}</dd>
          <dt>Dipinjam</dt><dd>${tanggal(p.tanggalPinjam)}</dd><dt>Jatuh tempo</dt><dd><b>${tanggal(p.jatuhTempo)}</b></dd></dl>
        <div class="page-actions mt"><button class="btn btn-primary" id="again">+ Peminjaman berikutnya</button>
          <a class="btn" href="#/transaksi/${encodeURIComponent(p.pinjamId)}">Detail / batalkan</a></div>
      </section>
      <section class="card"><h2>Bukti peminjaman</h2>${receipt}
        <div class="page-actions mt"><button class="btn btn-primary" id="print">Cetak</button></div></section>
    </div>`, 3);
    $('#print', main).addEventListener('click', () => printReceipt(receipt));
    $('#again', main).addEventListener('click', () => { st.member = null; st.check = null; st.books = []; step1(); });
    $('#again', main).focus();
  }

  step1();
}

// =============================================================== Pengembalian (S-16, S-17)
export function renderReturn(main) {
  document.title = `Pengembalian — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Transaksi', title: 'Pengembalian', actions: html`<a class="btn" href="#/modul/peminjaman">Peminjaman</a><a class="btn" href="#/modul/keterlambatan">Keterlambatan</a>` })}
    <label class="scan"><b>BUKU</b><input id="code" placeholder="Pindai eksemplar, atau ketik nomor induk / nomor transaksi (PJ-…), lalu Enter" autocomplete="off" aria-label="Kode">${tombolKamera('kembali', { sekali: true })}</label>
    <div id="out"></div></div>`);
  const code = $('#code', main);
  const out = $('#out', main);
  code.focus();
  code.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const v = code.value.trim();
    if (!v) return;
    try {
      const r = await api('returns.lookup', { code: v });
      code.value = '';
      showLoan(r);
    } catch (err) { mount(out, html`<div class="alert alert-error">${err.message}</div>`); code.select(); }
  });

  function showLoan(r) {
    const p = r.pinjaman;
    const aktif = r.detail.filter((d) => d.status === 'dipinjam');
    mount(out, html`<div class="side-r">
      <section class="card card-flush">
        <div class="list-head pad"><h2>${p.nomorTransaksi} · ${p.anggotaNamaSnapshot}${p.kelasSnapshot ? ` (${p.kelasSnapshot})` : ''}</h2>
          <span class="muted small">Dipinjam ${tanggal(p.tanggalPinjam)}</span></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Kembali</th><th>No. induk</th><th>Judul</th><th>Jatuh tempo</th><th class="num">Terlambat</th><th>Kondisi kembali</th>${r.dendaAktif ? html`<th class="num">Denda</th>` : ''}</tr></thead>
          <tbody>${r.detail.map((d) => d.status === 'dipinjam' ? html`<tr>
            <td data-label="Kembali"><input type="checkbox" data-d="${d.detailId}" ${!r.focusDetailId || r.focusDetailId === d.detailId ? 'checked' : ''} aria-label="Kembalikan"></td>
            <td class="mono" data-label="No. induk">${d.nomorIndukSnapshot}</td><td data-label="Judul">${d.judulSnapshot}</td>
            <td data-label="Jatuh tempo">${tanggal(d.jatuhTempo)}</td>
            <td class="num" data-label="Terlambat">${d.hariTerlambat ? html`<b class="text-danger">${d.hariTerlambat} hari</b>` : '—'}</td>
            <td data-label="Kondisi"><select data-k="${d.detailId}">${KONDISI.map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select></td>
            ${r.dendaAktif ? html`<td class="num" data-label="Denda">${d.dendaBerjalan ? rupiah(d.dendaBerjalan) : '—'}</td>` : ''}</tr>`
            : html`<tr class="muted"><td>—</td><td class="mono">${d.nomorIndukSnapshot}</td><td>${d.judulSnapshot}</td><td colspan="${r.dendaAktif ? 4 : 3}">${pill(d.status === 'batal' ? 'batal' : 'kembali', d.status === 'batal' ? 'batal' : `kembali ${tanggal(d.tanggalKembali)}`)}</td></tr>`)}</tbody>
        </table></div></section>
      <div class="stack"><section class="card"><h2>Pengembalian</h2>
        <label class="field"><span>Tanggal kembali</span><input type="date" id="tk" value="${today()}" max="${today()}"></label>
        <label class="field"><span>Catatan</span><input id="cat" placeholder="mis. sampul sobek"></label>
        ${r.dendaAktif ? html`<div class="alert alert-info">Denda dihitung per hari layanan sesuai aturan.</div>` : ''}
        <button class="btn btn-primary btn-block" id="proc" ${aktif.length ? '' : 'disabled'}>Proses pengembalian</button></section></div>
    </div>`);
    $('#proc', main)?.addEventListener('click', async () => {
      const items = $all('[data-d]', out).filter((c) => c.checked).map((c) => ({ detailId: c.dataset.d, kondisiKembali: $(`[data-k="${c.dataset.d}"]`, out).value }));
      if (!items.length) { toast('Centang buku yang dikembalikan.', 'warn'); return; }
      const btn = $('#proc', main);
      btn.disabled = true; btn.textContent = 'Memproses…';
      try {
        const res = await save('returns.process', { pinjamId: p.pinjamId, items, tanggalKembali: $('#tk', main).value, catatan: $('#cat', main).value });
        done(res);
      } catch (err) { toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Proses pengembalian'; }
    });
  }

  function done(res) {
    const receipt = receiptHtml({
      judul: 'BUKTI PENGEMBALIAN', nomor: res.nomor,
      rows: [['Nama', `${res.pinjaman.nama}${res.pinjaman.kelas ? ` (${res.pinjaman.kelas})` : ''}`], ['Tgl', tanggal(res.pengembalian.tanggalKembali)], ['Asal', res.pinjaman.nomorTransaksi]],
      items: res.items.map((i) => [i.judul, `${i.nomorInduk}${i.hariTerlambat ? ` · terlambat ${i.hariTerlambat} hr` : ''}${i.denda ? ` · ${rupiah(i.denda)}` : ''}`]),
      footer: res.totalDenda ? `Total denda: ${rupiah(res.totalDenda)}` : '',
    });
    mount(out, html`<div class="side-r">
      <section class="card"><div class="alert alert-success"><b>${res.items.length} buku dikembalikan.</b>
        ${res.totalDenda ? html` Denda ${rupiah(res.totalDenda)}.` : ''} ${res.sisa ? html` Sisa ${res.sisa} buku dalam ${res.pinjaman.nomorTransaksi} masih dipinjam.` : ' Transaksi selesai.'}</div>
        <ul class="timeline">${res.items.map((i) => html`<li>${i.judul} <span class="muted small">${i.nomorInduk}</span> ${pill(i.kondisi)}
          ${i.hariTerlambat ? pill('terlambat', `${i.hariTerlambat} hari`) : ''}</li>`)}</ul>
        <p class="muted small mt">Kolom pindai siap untuk pengembalian berikutnya.</p></section>
      <section class="card"><h2>Bukti pengembalian</h2>${receipt}<div class="page-actions mt"><button class="btn btn-primary" id="print">Cetak</button></div></section>
    </div>`);
    $('#print', out).addEventListener('click', () => printReceipt(receipt));
    toast('Pengembalian tersimpan.', 'success');
    code.focus();
  }
}

// =============================================================== Riwayat & detail transaksi (S-20)
const STATUS_LOAN = [{ value: '', label: 'Semua status' }, { value: 'aktif', label: 'Aktif' }, { value: 'terlambat', label: 'Terlambat' }, { value: 'selesai', label: 'Selesai' }, { value: 'batal', label: 'Batal' }];

export function renderHistory(main, { navigate }) {
  document.title = `Riwayat Transaksi — ${CONFIG.APP_NAME}`;
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Transaksi', title: 'Riwayat Transaksi', subtitle: 'Transaksi tidak pernah dihapus; pembatalan tercatat beserta alasannya.' })}
    <div id="list"></div></div>`);
  createListView($('#list', main), {
    action: 'loans.list', searchPlaceholder: 'Cari nomor transaksi, anggota, kelas, judul…',
    filters: [
      { name: 'statusEfektif', label: 'Status', options: STATUS_LOAN },
      { name: 'jenisPinjam', label: 'Jenis', options: [{ value: '', label: 'Semua jenis' }, { value: 'reguler', label: 'Reguler' }, { value: 'paket', label: 'Buku paket' }] },
    ],
    columns: [
      { label: 'No. transaksi', cls: 'mono', render: (r) => r.nomorTransaksi },
      { label: 'Anggota', render: (r) => html`<b>${r.anggotaNamaSnapshot}</b><span class="cell-sub">${r.kelasSnapshot || r.jenisAnggotaSnapshot}</span>` },
      { label: 'Buku', render: (r) => html`${r.jumlahBuku} buku<span class="cell-sub">${String(r.judul).slice(0, 70)}</span>` },
      { label: 'Pinjam', render: (r) => tanggal(r.tanggalPinjam) },
      { label: 'Jatuh tempo', render: (r) => tanggal(r.jatuhTempo) },
      { label: 'Status', render: (r) => pill(r.statusEfektif === 'aktif' ? 'dipinjam' : r.statusEfektif, r.statusEfektif + (r.statusEfektif !== 'batal' && r.kembali && r.kembali < r.jumlahBuku ? ` (${r.kembali}/${r.jumlahBuku} kembali)` : '')) },
    ],
    emptyText: 'Belum ada transaksi',
    onRowClick: (r) => navigate(`/transaksi/${encodeURIComponent(r.pinjamId)}`),
  });
}

export async function renderLoanDetail(main, { path, navigate }) {
  const pinjamId = decodeURIComponent(path.split('/')[2] || '');
  const r = await api('loans.get', { pinjamId });
  const p = r.pinjaman;
  document.title = `${p.nomorTransaksi} — ${CONFIG.APP_NAME}`;
  const aktif = r.detail.filter((d) => d.status === 'dipinjam');
  const canCancel = p.status !== 'batal' && r.detail.every((d) => d.status === 'dipinjam');
  mount(main, html`<div class="page">
    ${pageHead({ crumb: html`<a href="#/modul/riwayat">Riwayat Transaksi</a> ›`, title: `${p.nomorTransaksi} · ${p.anggotaNamaSnapshot}`,
      subtitle: `${p.kelasSnapshot || p.jenisAnggotaSnapshot} · dipinjam ${tanggal(p.tanggalPinjam)}${p.jenisPinjam === 'paket' ? ' · buku paket' : ''}`,
      actions: html`${canCancel ? html`<button class="btn btn-danger-ghost" id="cancel">Batalkan transaksi</button>` : ''}
        ${aktif.length ? html`<a class="btn btn-primary" href="#/modul/pengembalian">Proses pengembalian</a>` : ''}` })}
    ${p.status === 'batal' ? html`<div class="alert alert-warn">Transaksi dibatalkan: ${p.alasanBatal}</div>` : ''}
    <section class="card card-flush"><div class="table-wrap"><table class="table">
      <thead><tr><th>No. induk</th><th>Judul</th><th>Jatuh tempo</th><th>Perpanjangan</th><th>Status</th><th>Kembali</th><th class="num">Denda</th><th><span class="sr-only">Aksi</span></th></tr></thead>
      <tbody>${r.detail.map((d) => html`<tr>
        <td class="mono" data-label="No. induk">${d.nomorIndukSnapshot}</td><td data-label="Judul">${d.judulSnapshot}</td>
        <td data-label="Jatuh tempo">${tanggal(d.jatuhTempo)} ${d.hariTerlambat && d.status === 'dipinjam' ? pill('terlambat', `${d.hariTerlambat} hari`) : ''}</td>
        <td data-label="Perpanjangan">${d.jumlahPerpanjangan || 0} / ${r.maksPerpanjangan}</td>
        <td data-label="Status">${pill(d.status === 'kembali' ? 'kembali' : d.status)}</td>
        <td data-label="Kembali">${d.tanggalKembali ? html`${tanggal(d.tanggalKembali)}<span class="cell-sub">${d.kondisiKembali}</span>` : '—'}</td>
        <td class="num" data-label="Denda">${d.denda ? html`${rupiah(d.denda)}<span class="cell-sub">${d.dendaStatus}</span>` : (d.dendaBerjalan ? html`<span class="muted">${rupiah(d.dendaBerjalan)} (berjalan)</span>` : '—')}</td>
        <td class="row-actions">${d.status === 'dipinjam' && (d.jumlahPerpanjangan || 0) < r.maksPerpanjangan ? html`<button class="btn btn-small" data-renew="${d.detailId}">Perpanjang</button>` : ''}</td></tr>`)}</tbody>
    </table></div></section>
    ${r.perpanjangan.length ? html`<section class="card"><h2>Riwayat perpanjangan</h2><ul class="timeline">${r.perpanjangan.map((x) => html`<li>${tanggal(x.jatuhTempoLama)} → <b>${tanggal(x.jatuhTempoBaru)}</b>${x.alasan ? ` — ${x.alasan}` : ''}</li>`)}</ul></section>` : ''}
    ${p.catatan ? html`<section class="card"><h2>Catatan</h2><p class="m0">${p.catatan}</p></section>` : ''}
  </div>`);
  const reload = () => renderLoanDetail(main, { path, navigate });
  $all('[data-renew]', main).forEach((b) => b.addEventListener('click', async () => {
    const ok = await dialog({ title: 'Perpanjang pinjaman?', body: 'Jatuh tempo diperpanjang sesuai aturan (hari libur dilewati).', confirmText: 'Perpanjang' });
    if (!ok) return;
    try {
      const res = await save('loans.renew', { detailIds: [b.dataset.renew] });
      toast(`Jatuh tempo baru: ${tanggal(res.items[0].jatuhTempoBaru)}.`, 'success');
      reload();
    } catch (err) { toast(err.message, 'error'); }
  }));
  $('#cancel', main)?.addEventListener('click', async () => {
    const res = await formDialog({
      title: `Batalkan ${p.nomorTransaksi}?`, danger: true, submitText: 'Batalkan transaksi',
      intro: html`<p class="m0">Status ${r.detail.length} eksemplar kembali menjadi <b>Tersedia</b>. Transaksi tetap tersimpan dengan status <b>Batal</b>.</p>`,
      fields: [{ name: 'alasan', label: 'Alasan pembatalan', req: true, full: true, placeholder: 'mis. salah memilih anggota' }],
      onSubmit: (v, o) => save('loans.cancel', { pinjamId: p.pinjamId, alasan: v.alasan }, o.requestId),
    });
    if (res) { toast('Transaksi dibatalkan.', 'success'); reload(); }
  });
}

// =============================================================== Keterlambatan & denda (S-18)
export async function renderOverdue(main, { path }) {
  const fines = path === '/modul/denda';
  document.title = `Keterlambatan — ${CONFIG.APP_NAME}`;
  const opts = await api('master.options');
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Transaksi', title: 'Keterlambatan & Denda', actions: html`<a class="btn btn-primary" href="#/modul/pengembalian">Proses pengembalian</a>` })}
    <nav class="tabs"><a href="#/modul/keterlambatan" class="${fines ? '' : 'is-active'}">Belum kembali (terlambat)</a><a href="#/modul/denda" class="${fines ? 'is-active' : ''}">Denda belum lunas</a></nav>
    <div id="list"></div></div>`);
  if (!fines) {
    createListView($('#list', main), {
      action: 'overdue.list', searchPlaceholder: 'Cari nama, kelas, judul…', pageSize: 50,
      filters: [{ name: 'kelas', label: 'Kelas', options: [{ value: '', label: 'Semua kelas' }, ...opts.kelas.map((k) => ({ value: k.label, label: k.label })), { value: 'Guru', label: 'Guru' }] }],
      columns: [
        { label: 'Anggota', render: (r) => html`<b>${r.nama}</b><span class="cell-sub">${r.kelas || r.jenisAnggota}</span>` },
        { label: 'Buku', render: (r) => html`${r.judul}<span class="cell-sub mono">${r.nomorInduk}</span>` },
        { label: 'No. transaksi', cls: 'mono', render: (r) => html`<a href="#/transaksi/${encodeURIComponent(r.pinjamId)}">${r.nomorTransaksi}</a>` },
        { label: 'Jatuh tempo', render: (r) => tanggal(r.jatuhTempo) },
        { label: 'Terlambat', cls: 'num', render: (r) => html`<b class="text-danger">${r.hariTerlambat} hari</b>` },
        { label: 'Denda berjalan', cls: 'num', render: (r) => (r.dendaBerjalan ? rupiah(r.dendaBerjalan) : '—') },
      ],
      emptyText: 'Tidak ada buku yang terlambat dikembalikan 🎉',
    });
    return;
  }
  const list = createListView($('#list', main), {
    action: 'fines.list', searchPlaceholder: 'Cari nama, kelas, judul…', pageSize: 50,
    columns: [
      { label: '', render: (r) => html`<input type="checkbox" data-f="${r.detailId}" aria-label="Pilih">` },
      { label: 'Anggota', render: (r) => html`<b>${r.nama}</b><span class="cell-sub">${r.kelas}</span>` },
      { label: 'Buku', render: (r) => r.judul },
      { label: 'Dikembalikan', render: (r) => tanggal(r.tanggalKembali) },
      { label: 'Terlambat', cls: 'num', render: (r) => `${r.hariTerlambat} hari` },
      { label: 'Denda', cls: 'num', render: (r) => html`<b>${rupiah(r.denda)}</b>` },
    ],
    emptyText: 'Tidak ada denda yang belum diselesaikan',
    bindActions: (root) => { root.querySelectorAll('[data-f]').forEach((c) => c.addEventListener('change', updateBar)); },
  });
  const bar = document.createElement('div');
  bar.className = 'page-actions';
  bar.innerHTML = String(html`<button class="btn btn-primary" data-cara="lunas" disabled>Tandai lunas</button><button class="btn" data-cara="dibebaskan" disabled>Bebaskan denda</button>`);
  $('#list', main).before(bar);
  function updateBar() {
    const n = $all('[data-f]:checked', main).length;
    $all('[data-cara]', bar).forEach((b) => { b.disabled = !n; });
  }
  $all('[data-cara]', bar).forEach((b) => b.addEventListener('click', async () => {
    const ids = $all('[data-f]:checked', main).map((c) => c.dataset.f);
    const ok = await dialog({ title: b.dataset.cara === 'lunas' ? 'Tandai denda lunas?' : 'Bebaskan denda?', body: `${ids.length} denda akan ditandai ${b.dataset.cara}. Tercatat di log aktivitas.`, confirmText: 'Ya, lanjutkan' });
    if (!ok) return;
    try { const r = await save('fines.settle', { detailIds: ids, cara: b.dataset.cara }); toast(`${ids.length} denda (${rupiah(r.total)}) ditandai ${b.dataset.cara}.`, 'success'); list.reload(); updateBar(); }
    catch (err) { toast(err.message, 'error'); }
  }));
}

// =============================================================== Kalender hari libur (S-48)
const HARI = [['1', 'Senin'], ['2', 'Selasa'], ['3', 'Rabu'], ['4', 'Kamis'], ['5', 'Jumat'], ['6', 'Sabtu'], ['0', 'Minggu']];

export async function renderHolidays(main) {
  document.title = `Kalender Hari Libur — ${CONFIG.APP_NAME}`;
  const year = new Date().getFullYear();
  const r = await api('holidays.list', { tahun: year });
  const closed = new Set(String(r.hariTutup || '').split(',').filter(Boolean));
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pengaturan', title: 'Kalender Hari Libur', subtitle: 'Dipakai untuk menggeser jatuh tempo dan menghitung hari terlambat & denda (hanya hari layanan).',
      actions: html`<button class="btn" id="imp">Impor libur nasional tetap ${year}</button><button class="btn btn-primary" id="add">+ Tambah libur</button>` })}
    <section class="card"><h2>Hari tutup mingguan</h2>
      <div class="weekdays">${HARI.map(([v, l]) => html`<label><input type="checkbox" value="${v}" ${closed.has(v) ? 'checked' : ''}> ${l}</label>`)}</div>
      <div class="page-actions mt"><button class="btn btn-primary" id="saveDays">Simpan hari tutup</button></div></section>
    <section class="card card-flush"><div class="table-wrap"><table class="table">
      <thead><tr><th>Tanggal</th><th>Hari</th><th>Keterangan</th><th>Jenis</th><th><span class="sr-only">Aksi</span></th></tr></thead>
      <tbody>${r.items.length ? r.items.map((h) => html`<tr><td data-label="Tanggal">${tanggal(h.tanggal)}</td>
        <td data-label="Hari">${new Date(h.tanggal + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long' })}</td>
        <td data-label="Keterangan">${h.keterangan}</td><td data-label="Jenis">${pill(h.jenis === 'nasional' ? 'terlambat' : h.jenis === 'semester' ? 'perbaikan' : 'dipinjam', h.jenis)}</td>
        <td class="row-actions"><button class="btn btn-small btn-danger-ghost" data-del="${h.liburId}">Hapus</button></td></tr>`)
        : html`<tr><td colspan="5" class="muted">Belum ada hari libur ${year}–${year + 1}.</td></tr>`}</tbody></table></div></section>
    <p class="muted small">Libur nasional bertanggal tetap (1 Jan, 1 Mei, 1 Jun, 17 Agu, 25 Des) dapat diimpor. Libur yang mengikuti kalender Hijriah/Imlek/Saka dan cuti bersama ditetapkan SKB setiap tahun — tambahkan secara manual.</p>
  </div>`);
  const reload = () => renderHolidays(main);
  $('#saveDays', main).addEventListener('click', async () => {
    const v = $all('.weekdays input:checked', main).map((c) => c.value).sort().join(',');
    try { await save('settings.update', { values: { hariTutup: v } }); toast('Hari tutup tersimpan.', 'success'); }
    catch (err) { toast(err.message, 'error'); }
  });
  $('#imp', main).addEventListener('click', async () => {
    try { const x = await save('holidays.importFixed', { tahun: year }); toast(`${x.added} libur nasional ditambahkan.`, 'success'); reload(); }
    catch (err) { toast(err.message, 'error'); }
  });
  $('#add', main).addEventListener('click', async () => {
    const res = await formDialog({
      title: 'Tambah hari libur',
      fields: [
        { name: 'tanggal', label: 'Tanggal', type: 'date', req: true },
        { name: 'sampai', label: 'Sampai tanggal', type: 'date', hint: 'Isi untuk libur beberapa hari (mis. libur semester)' },
        { name: 'keterangan', label: 'Keterangan', req: true, full: true },
        { name: 'jenis', label: 'Jenis', type: 'select', placeholderOption: false, options: [{ value: 'sekolah', label: 'Libur sekolah' }, { value: 'nasional', label: 'Libur nasional / cuti bersama' }, { value: 'semester', label: 'Libur semester' }] },
      ],
      onSubmit: (v, o) => save('holidays.create', v, o.requestId),
    });
    if (res) { toast(`${res.added} hari libur ditambahkan.`, 'success'); reload(); }
  });
  $all('[data-del]', main).forEach((b) => b.addEventListener('click', async () => {
    if (!(await dialog({ title: 'Hapus hari libur?', body: 'Transaksi yang sudah tercatat tidak berubah.', confirmText: 'Hapus', danger: true }))) return;
    try { await save('holidays.delete', { liburId: b.dataset.del }); reload(); } catch (err) { toast(err.message, 'error'); }
  }));
}

export { escapeHtml, newRequestId };
