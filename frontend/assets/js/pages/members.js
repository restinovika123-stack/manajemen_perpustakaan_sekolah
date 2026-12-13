// Data anggota — storyboard S-11.
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { html, mount, $, toast } from '../ui.js';
import { pageHead, pill, createListView, formDialog, save, tanggal } from '../components.js';

export const JENIS_ANGGOTA = [{ value: 'siswa', label: 'Siswa' }, { value: 'guru', label: 'Guru' }, { value: 'tendik', label: 'Tenaga kependidikan' }, { value: 'lainnya', label: 'Lainnya' }];
const STATUS = [{ value: 'aktif', label: 'Aktif' }, { value: 'nonaktif', label: 'Nonaktif' }, { value: 'lulus', label: 'Lulus' }, { value: 'pindah', label: 'Pindah' }];

export async function editMember(item, opts) {
  opts = opts || (await api('master.options'));
  return formDialog({
    title: item ? `Ubah anggota` : 'Tambah anggota', values: item || { jenisAnggota: 'siswa', status: 'aktif' },
    fields: [
      { name: 'nama', label: 'Nama lengkap', req: true, full: true },
      { name: 'jenisAnggota', label: 'Jenis anggota', type: 'select', options: JENIS_ANGGOTA, req: true, placeholderOption: false },
      { name: 'nomorInduk', label: 'Nomor induk (NIS/NIP/internal)', req: true },
      { name: 'kelasId', label: 'Kelas', type: 'select', options: opts.kelas, hint: opts.kelas.length ? 'Wajib untuk siswa' : 'Belum ada kelas pada tahun pelajaran aktif' },
      { name: 'nisn', label: 'NISN', hint: '10 digit, opsional' },
      { name: 'angkatan', label: 'Angkatan', placeholder: 'mis. 2025' },
      { name: 'kontak', label: 'Kontak', hint: 'Opsional — simpan hanya bila diperlukan' },
      { name: 'tanggalBergabung', label: 'Tanggal bergabung', type: 'date' },
      { name: 'status', label: 'Status', type: 'select', options: STATUS, placeholderOption: false },
    ],
    onSubmit: (v, o) => save(item ? 'members.update' : 'members.create', item ? { ...v, anggotaId: item.anggotaId } : v, o.requestId),
  });
}

export async function renderMembers(main) {
  document.title = `Data Anggota — ${CONFIG.APP_NAME}`;
  const opts = await api('master.options');
  mount(main, html`<div class="page">
    ${pageHead({ crumb: 'Data Master', title: 'Data Anggota', subtitle: 'Siswa, guru, tenaga kependidikan, dan anggota lain. Anggota tidak memiliki akun login.',
      actions: html`<a class="btn" href="#/modul/import-anggota">Import (Dapodik/Excel)</a><a class="btn" href="#/modul/cetak-label">Cetak kartu</a><button class="btn btn-primary" id="add">+ Tambah anggota</button>` })}
    ${!opts.kelas.length ? html`<div class="alert alert-info">Belum ada kelas pada tahun pelajaran aktif. <a href="#/modul/kelas">Buat kelas</a> sebelum menambahkan siswa.</div>` : ''}
    <div id="list"></div></div>`);
  const list = createListView($('#list', main), {
    action: 'members.list', searchPlaceholder: 'Cari nama, NIS/NIP, NISN…', pageSize: 25,
    filters: [
      { name: 'jenisAnggota', label: 'Jenis', options: [{ value: '', label: 'Semua jenis' }, ...JENIS_ANGGOTA] },
      { name: 'kelasId', label: 'Kelas', options: [{ value: '', label: 'Semua kelas' }, ...opts.kelas] },
      { name: 'status', label: 'Status', value: 'aktif', options: [...STATUS, { value: 'semua', label: 'Semua status' }] },
    ],
    columns: [
      { label: 'No. induk', cls: 'mono', render: (r) => r.nomorInduk },
      { label: 'Nama', render: (r) => html`<b>${r.nama}</b>${r.nisn ? html`<span class="cell-sub">NISN ${r.nisn}</span>` : ''}` },
      { label: 'Jenis', render: (r) => JENIS_ANGGOTA.find((j) => j.value === r.jenisAnggota)?.label || r.jenisAnggota },
      { label: 'Kelas', render: (r) => r.kelasSnapshot || '—' },
      { label: 'Bergabung', render: (r) => tanggal(r.tanggalBergabung) },
      { label: 'Pinjaman aktif', cls: 'num', render: (r) => r.pinjamanAktif },
      { label: 'Status', render: (r) => pill(r.status) },
    ],
    emptyText: 'Belum ada anggota',
    emptyHint: 'Tambahkan anggota satu per satu, atau gunakan import (paket berikutnya).',
    onRowClick: async (r) => { if (await editMember(r, opts)) { toast('Anggota tersimpan.', 'success'); list.reload(); } },
  });
  $('#add', main).addEventListener('click', async () => {
    if (await editMember(null, opts)) { toast('Anggota tersimpan.', 'success'); list.reload(); }
  });
}
