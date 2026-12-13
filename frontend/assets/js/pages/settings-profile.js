import { CONFIG } from '../config.js';
import { store } from '../store.js';
import { api, newRequestId } from '../api.js';
import { html, mount, $, withBusy, showFormError, formValues, toast } from '../ui.js';

const field = (name, label, value, attrs = {}) => html`
  <label class="field">
    <span>${label}</span>
    <input name="${name}" value="${value ?? ''}" ${attrs.type ? html`type="${attrs.type}"` : ''}
      ${attrs.min !== undefined ? html`min="${attrs.min}"` : ''} ${attrs.max !== undefined ? html`max="${attrs.max}"` : ''}
      ${attrs.inputmode ? html`inputmode="${attrs.inputmode}"` : ''} ${attrs.maxlength ? html`maxlength="${attrs.maxlength}"` : ''}>
    ${attrs.hint ? html`<small class="hint">${attrs.hint}</small>` : ''}
  </label>`;

export async function renderSettingsProfile(main) {
  document.title = `Profil & Aturan — ${CONFIG.APP_NAME}`;
  const { settings: s } = await api('settings.get');

  mount(main, html`
    <div class="page">
      <header class="page-head"><h1>Profil & Aturan</h1>
        <p class="muted">Data ini tampil di aplikasi dan kop laporan.</p></header>
      <form id="settingsForm" class="stack" novalidate>
        <div class="form-alert alert alert-error" hidden></div>
        <section class="card">
          <h2>Profil sekolah</h2>
          <div class="grid-2">
            ${field('namaSekolah', 'Nama sekolah', s.namaSekolah, { maxlength: 150 })}
            ${field('npsn', 'NPSN', s.npsn, { inputmode: 'numeric', maxlength: 8 })}
            <label class="field"><span>Jenjang</span>
              <select name="jenjang">
                <option value="">— pilih —</option>
                ${['SD', 'SMP', 'SMA', 'SMK'].map((j) => html`<option ${s.jenjang === j ? 'selected' : ''}>${j}</option>`)}
              </select>
              <small class="hint">Termasuk sederajat (MI, MTs, MA).</small>
            </label>
            ${field('kabupatenKota', 'Kabupaten/Kota', s.kabupatenKota)}
            ${field('provinsi', 'Provinsi', s.provinsi)}
            ${field('alamat', 'Alamat', s.alamat, { maxlength: 300 })}
            ${field('kepalaSekolah', 'Kepala sekolah', s.kepalaSekolah)}
            ${field('nipKepalaSekolah', 'NIP kepala sekolah', s.nipKepalaSekolah, { inputmode: 'numeric' })}
          </div>
        </section>
        <section class="card">
          <h2>Profil perpustakaan</h2>
          <div class="grid-2">
            ${field('namaPerpustakaan', 'Nama perpustakaan', s.namaPerpustakaan, { maxlength: 150 })}
            ${field('kepalaPerpustakaan', 'Kepala perpustakaan', s.kepalaPerpustakaan)}
            ${field('nipKepalaPerpustakaan', 'NIP kepala perpustakaan', s.nipKepalaPerpustakaan, { inputmode: 'numeric' })}
          </div>
        </section>
        <section class="card">
          <h2>Aturan peminjaman & kunjungan</h2>
          <div class="grid-2">
            ${field('lamaPinjamHari', 'Lama pinjam (hari)', s.lamaPinjamHari, { type: 'number', min: 1, max: 90 })}
            ${field('maksPinjamPerAnggota', 'Maksimal buku per siswa', s.maksPinjamPerAnggota, { type: 'number', min: 1, max: 20 })}
            ${field('maksPinjamGuru', 'Maksimal buku per guru/tendik', s.maksPinjamGuru, { type: 'number', min: 1, max: 30 })}
            ${field('maksPerpanjangan', 'Maksimal perpanjangan per buku', s.maksPerpanjangan, { type: 'number', min: 0, max: 5, hint: '0 = perpanjangan tidak diizinkan' })}
            ${field('lamaPerpanjanganHari', 'Lama perpanjangan (hari)', s.lamaPerpanjanganHari, { type: 'number', min: 1, max: 60 })}
            <label class="field"><span>Perpanjangan saat sudah terlambat</span>
              <select name="perpanjangSaatTerlambat">
                <option value="false" ${s.perpanjangSaatTerlambat !== 'true' ? 'selected' : ''}>Tidak boleh — kembalikan dulu</option>
                <option value="true" ${s.perpanjangSaatTerlambat === 'true' ? 'selected' : ''}>Boleh</option>
              </select>
            </label>
            <label class="field"><span>Denda keterlambatan</span>
              <select name="dendaAktif">
                <option value="false" ${s.dendaAktif !== 'true' ? 'selected' : ''}>Tidak diterapkan</option>
                <option value="true" ${s.dendaAktif === 'true' ? 'selected' : ''}>Diterapkan</option>
              </select>
              <small class="hint">Denda bersifat opsional sesuai kebijakan sekolah.</small>
            </label>
            ${field('dendaPerHari', 'Denda per hari per buku (Rp)', s.dendaPerHari, { type: 'number', min: 0, max: 100000 })}
            ${field('batasDendaPerBuku', 'Batas denda per buku (Rp)', s.batasDendaPerBuku, { type: 'number', min: 0, max: 1000000, hint: '0 = tanpa batas. Hari terlambat hanya menghitung hari layanan (lihat Kalender Hari Libur).' })}
            ${field('jedaKunjunganMenit', 'Jeda pencatatan kunjungan ganda (menit)', s.jedaKunjunganMenit,
              { type: 'number', min: 0, max: 1440, hint: 'Anggota yang sama tidak tercatat dua kali dalam rentang ini.' })}
          </div>
        </section>
        <div class="actions"><button class="btn btn-primary" type="submit">Simpan pengaturan</button></div>
      </form>
    </div>`);

  const form = $('#settingsForm', main);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(form, null);
    const btn = form.querySelector('button[type=submit]');
    await withBusy(btn, async () => {
      try {
        const res = await api('settings.update', { values: formValues(form) }, { requestId: newRequestId() });
        const ns = res.settings;
        store.setSchool({ ...(store.getSchool() || {}), namaSekolah: ns.namaSekolah, namaPerpustakaan: ns.namaPerpustakaan, jenjang: ns.jenjang });
        toast('Pengaturan tersimpan.', 'success');
        document.querySelector('.brand-school').textContent = ns.namaSekolah || 'Sekolah';
        document.querySelector('.topbar-title').textContent = ns.namaPerpustakaan || ns.namaSekolah || CONFIG.APP_NAME;
      } catch (err) {
        showFormError(form, err);
      }
    });
  });
}
