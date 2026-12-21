// Tutup Buku Tahunan: pindahkan transaksi tahun pelajaran yang sudah berakhir ke spreadsheet arsip
// agar data aktif tetap kecil dan aplikasi tetap cepat.
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { IS_DEMO } from '../store.js';
import { html, mount, $, $all, toast, withBusy, formatDateTime } from '../ui.js';
import { pageHead, formDialog, save, tanggal } from '../components.js';
import { icon } from '../icons.js';

const LABEL = {
  KUNJUNGAN: 'Kunjungan', BUKU_TAMU: 'Buku tamu', BACA_DI_TEMPAT: 'Baca di tempat', PEMINJAMAN: 'Peminjaman',
  DETAIL_PINJAM: 'Rincian buku dipinjam', PENGEMBALIAN: 'Pengembalian', PERPANJANGAN: 'Perpanjangan',
  DISTRIBUSI_PAKET: 'Distribusi buku paket', LOG_AKTIVITAS: 'Log aktivitas',
};
const angka = (n) => Number(n || 0).toLocaleString('id-ID');
const sheetUrl = (id) => `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;

export async function renderClosing(main, { session }) {
  document.title = `Tutup Buku Tahunan — ${CONFIG.APP_NAME}`;
  if (session.user.role !== 'admin') {
    mount(main, html`<div class="page">${pageHead({ crumb: 'Pengaturan', title: 'Tutup Buku Tahunan' })}<div class="alert alert-info">Menu ini hanya untuk admin.</div></div>`);
    return;
  }
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Pengaturan', title: 'Tutup Buku Tahunan', subtitle: 'Pindahkan transaksi tahun pelajaran yang sudah berakhir ke spreadsheet arsip agar aplikasi tetap cepat. Data buku, anggota, dan pengaturan tidak berubah.' })}
    <section class="card closing-info"><h2>Cara kerja</h2>
      <ol class="small">
        <li>Pilih tahun pelajaran yang <b>sudah berakhir</b> (bukan tahun aktif), lalu lihat pratinjau.</li>
        <li>Aplikasi membuat <b>backup utuh</b> terlebih dahulu.</li>
        <li>Kunjungan, buku tamu, peminjaman yang sudah selesai, pengembalian, dan log tahun itu disalin ke spreadsheet <b>“Arsip Tutup Buku”</b> di Google Drive sekolah, lalu jumlah barisnya diuji.</li>
        <li>Setelah arsip lengkap, data tersebut dihapus dari spreadsheet utama.</li>
      </ol>
      <p class="small muted">Peminjaman yang belum kembali dan denda yang belum lunas <b>tidak dipindahkan</b>, sehingga tetap bisa diproses. Arsipkan dulu laporan tahunan, semester, dan IPLM tahun itu, karena laporan untuk periode yang sudah ditutup tidak lagi lengkap.</p>
    </section>
    <div id="years"></div><div id="preview"></div><div id="history"></div></div>`);

  const load = async () => {
    let res;
    try { res = await api('closing.list'); } catch (ex) { toast(ex.message, 'error'); return; }
    mount($('#years', main), html`<section class="card"><h2>Tahun pelajaran</h2>
      <div class="table-wrap"><table class="table"><thead><tr><th>Tahun pelajaran</th><th>Periode</th><th>Status</th><th></th></tr></thead><tbody>
      ${res.tahun.map((t) => html`<tr><td><b>${t.nama}</b></td><td>${tanggal(t.tanggalMulai)} – ${tanggal(t.tanggalSelesai)}</td>
        <td>${t.bisa ? html`<span class="pill pill-ok">Bisa ditutup</span>` : html`<span class="pill pill-muted">${t.alasan}</span>`}</td>
        <td class="num">${t.bisa ? html`<button class="btn btn-small" data-preview="${t.tahunId}">${icon('search')} Pratinjau</button>` : ''}</td></tr>`)}
      </tbody></table></div>
      ${res.tahun.some((t) => t.bisa) ? '' : html`<p class="small muted">Belum ada tahun pelajaran yang bisa ditutup. Tutup buku tersedia setelah tahun pelajaran berakhir dan tahun berikutnya diaktifkan.</p>`}
    </section>`);
    mount($('#history', main), html`<section class="card"><h2>Riwayat tutup buku</h2>
      ${res.riwayat.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Tahun pelajaran</th><th>Sampai tanggal</th><th>Baris diarsipkan</th><th>Dijalankan</th><th></th></tr></thead><tbody>
        ${res.riwayat.map((r) => html`<tr><td><b>${r.namaTahun}</b></td><td>${tanggal(r.sampaiTanggal)}</td><td>${angka(r.totalBaris)}</td><td>${formatDateTime(r.createdAt)}</td>
          <td class="num">${IS_DEMO ? html`<span class="small muted">Arsip (demo)</span>` : html`<a class="btn btn-small" href="${sheetUrl(r.fileId)}" target="_blank" rel="noopener">${icon('link')} Buka arsip</a>`}</td></tr>`)}
      </tbody></table></div>` : html`<p class="small muted">Belum pernah tutup buku.</p>`}</section>`);
    $all('[data-preview]', main).forEach((b) => b.addEventListener('click', () => withBusy(b, () => preview(b.dataset.preview))));
  };

  const preview = async (tahunId) => {
    let p;
    try { p = await api('closing.preview', { tahunId }); } catch (ex) { toast(ex.message, 'error'); return; }
    const t = p.tahun;
    const tahan = p.tertahan.masihDipinjam + p.tertahan.dendaBelumLunas;
    mount($('#preview', main), html`<section class="card closing-preview">
      <h2>Pratinjau tutup buku ${t.nama}</h2>
      <p class="small muted">Data dengan tanggal sampai ${tanggal(t.tanggalSelesai)} akan dipindahkan.</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>Data</th><th class="num">Dipindah ke arsip</th><th class="num">Tetap di aplikasi</th></tr></thead><tbody>
        ${p.tabel.map((r) => html`<tr><td>${LABEL[r.tabel] || r.label}</td><td class="num"><b>${angka(r.pindah)}</b></td><td class="num">${angka(r.tetap)}</td></tr>`)}
        <tr class="total"><td><b>Total</b></td><td class="num"><b>${angka(p.totalPindah)}</b></td><td></td></tr>
      </tbody></table></div>
      ${tahan ? html`<div class="alert alert-info">${p.tertahan.masihDipinjam ? html`<b>${angka(p.tertahan.masihDipinjam)}</b> peminjaman tahun itu belum kembali` : ''}${p.tertahan.masihDipinjam && p.tertahan.dendaBelumLunas ? ' dan ' : ''}${p.tertahan.dendaBelumLunas ? html`<b>${angka(p.tertahan.dendaBelumLunas)}</b> peminjaman dendanya belum lunas` : ''}. Data ini tetap di aplikasi agar masih bisa diproses.</div>` : ''}
      <h3>Sebelum menutup buku</h3>
      <ul class="closing-check">${p.pengingat.map((x) => html`<li class="${x.ok ? 'is-ok' : 'is-warn'}">${icon(x.ok ? 'check' : 'alert')} ${x.label}${x.ok ? '' : html` — <a href="#/modul/laporan-bulanan">buat & arsipkan</a>`}</li>`)}</ul>
      <div class="closing-act"><button class="btn btn-danger" id="run" ${p.totalPindah ? '' : 'disabled'}>${icon('archive')} Tutup buku ${t.nama}</button></div>
    </section>`);
    $('#preview', main).scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#run', main)?.addEventListener('click', async () => {
      const belum = p.pengingat.filter((x) => !x.ok).length;
      const r = await formDialog({ title: `Tutup buku ${t.nama}?`, danger: true, submitText: 'Tutup buku sekarang',
        intro: html`<p><b>${angka(p.totalPindah)}</b> baris akan dipindahkan ke spreadsheet arsip dan dihapus dari data aktif. Backup utuh dibuat otomatis sebelumnya. Proses ini bisa memakan waktu hingga beberapa menit; jangan tutup halaman.</p>
          ${belum ? html`<p class="text-danger"><b>${belum} laporan belum diarsipkan.</b> Laporan untuk tahun ini tidak akan lengkap lagi setelah tutup buku.</p>` : ''}
          <p>Ketik <b>TUTUP BUKU</b> untuk melanjutkan.</p>`,
        fields: [{ name: 'konfirmasi', label: 'Konfirmasi', req: true, full: true }],
        onSubmit: (v, o) => save('closing.run', { tahunId: t.tahunId, konfirmasi: v.konfirmasi }, o.requestId) });
      if (!r) return;
      toast(`Tutup buku ${t.nama} selesai: ${angka(r.item.totalBaris)} baris diarsipkan.`, 'success');
      mount($('#preview', main), '');
      load();
    });
  };

  load();
}
