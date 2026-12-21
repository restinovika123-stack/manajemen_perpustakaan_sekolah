# Kontrak API

Satu endpoint per sekolah: URL Web App (`https://script.google.com/macros/s/<ID>/exec`).

## Request

`POST` dengan header `Content-Type: text/plain;charset=utf-8` dan body JSON:

```json
{
  "action": "settings.update",
  "token": "<token sesi, kecuali aksi publik>",
  "requestId": "<opsional, 8–64 karakter [A-Za-z0-9_-]>",
  "payload": { }
}
```

`requestId` dipakai untuk aksi bertanda *idempoten*: kiriman ulang dengan `requestId` yang sama dalam 10 menit mengembalikan respons pertama tanpa memproses ulang. Frontend membuat `requestId` baru untuk setiap klik tombol simpan.

## Response

```json
{ "ok": true,  "data": { }, "meta": { "apiVersion": 1, "serverTime": "2026-12-02T03:15:00.000Z" } }
{ "ok": false, "error": { "code": "VALIDATION", "message": "NPSN harus 8 digit angka.", "details": { "field": "npsn" } }, "meta": { } }
```

HTTP status selalu 200 (keterbatasan `ContentService`); gunakan `ok` dan `error.code`.

| Kode error | Arti |
|---|---|
| `BAD_REQUEST` | Body kosong, bukan JSON, atau terlalu besar (> 1 MB) |
| `VALIDATION` | Isian tidak valid; `details.field` menunjuk field |
| `UNAUTHENTICATED` | Token tidak ada/tidak valid/kedaluwarsa/dicabut, atau login gagal |
| `PASSWORD_CHANGE_REQUIRED` | Akun memakai password sementara; hanya `auth.me`, `auth.changePassword`, `auth.logout` yang diizinkan |
| `FORBIDDEN` | Peran tidak berhak, atau akun nonaktif saat login |
| `NOT_FOUND` | Aksi atau data tidak ditemukan |
| `CONFLICT` | Duplikat (mis. username) atau melanggar aturan (admin terakhir) |
| `LOCKED` | Akun dikunci sementara setelah 5 kali gagal login |
| `BUSY` | Gagal memperoleh lock dalam 20 detik; coba lagi |
| `NOT_SETUP` | Menu *Pasang Otomatis* belum dijalankan / struktur sheet kurang |
| `LICENSE_REQUIRED` | (Sekolah) Kode lisensi belum diaktifkan di spreadsheet |
| `LICENSE_INACTIVE` | (Sekolah) Lisensi dinonaktifkan, kedaluwarsa, terpasang di spreadsheet lain, atau tidak terverifikasi > 7 hari |
| `INTERNAL` | Kesalahan tak terduga (detail hanya di log eksekusi Apps Script) |

## Aksi

Kolom: **Publik** = tanpa token. **Peran** = semua peran yang login kecuali disebut. **Lock** = berjalan dalam LockService. **Idem** = mendukung `requestId`.

| Aksi | Publik | Peran | Lock | Idem | Payload → Data |
|---|---|---|---|---|---|
| `system.info` | ✓ | | | | `{}` → `{ app, version, apiVersion, setupComplete, namaSekolah, namaPerpustakaan, jenjang }` |
| `system.updateInfo` | | admin | | | `{}` → `{ version, apiVersion, schemaVersion, editorUrl, spreadsheetUrl }` — untuk halaman Pembaruan Aplikasi |
| `auth.login` | ✓ | | ✓ | | `{ username, password, userAgent? }` → `{ token, expiresAt, user, mustChangePassword }` |
| `auth.logout` | | | ✓ | | `{}` → `{ loggedOut }` |
| `auth.logoutAll` | | | ✓ | | `{}` → `{ done }` (cabut semua sesi lain) |
| `auth.me` | | | | | `{}` → `{ user, expiresAt }` |
| `auth.changePassword` | | | ✓ | | `{ oldPassword, newPassword }` → `{ user }` (sesi lain dicabut) |
| `settings.get` | | | | | `{}` → `{ settings }` |
| `settings.update` | | | ✓ | ✓ | `{ values: { key: value } }` → `{ settings }` |
| `users.list` | | admin | | | `{}` → `{ items: [user] }` |
| `users.create` | | admin | ✓ | ✓ | `{ username, nama, role }` → `{ user, tempPassword }` |
| `users.update` | | admin | ✓ | ✓ | `{ userId, nama?, role?, status? }` → `{ user }` |
| `users.resetPassword` | | admin | ✓ | ✓ | `{ userId }` → `{ tempPassword }` |

Objek `user`: `{ userId, username, nama, role: "admin"|"petugas", status: "aktif"|"nonaktif", mustChangePassword, lastLoginAt }`. Hash, salt, dan token tidak pernah dikirim.

Kunci `settings.update` yang diizinkan beserta validasinya ada di `SETTING_RULES` (`apps-script/Settings.gs`).

`system.info` sekolah juga mengembalikan `kind: "sekolah"` dan `license: { enabled, status, berlakuSampai }` (tanpa kode lisensi).

## Aksi Pusat Lisensi (`dist/Pusat.gs`)

Format request/response sama. Aksi `auth.*` dan `users.*` identik dengan backend sekolah, dengan peran `superadmin` (setara admin) dan `operator`.

| Aksi | Publik | Peran | Payload → Data |
|---|---|---|---|
| `system.info` | ✓ | | `{}` → `{ app, kind: "pusat", version, apiVersion, setupComplete }` |
| `license.check` | ✓ | | Dipanggil `Code.gs` sekolah: `{ kodeLisensi, instanceId, namaSekolah, npsn, version, jumlahAkun }` → `{ status: "aktif"\|"nonaktif"\|"kedaluwarsa"\|"terikat_lain"\|"tidak_dikenal", berlakuSampai, pesan }` |
| `license.peek` | ✓ | | Dipanggil installer `/pasang/`: `{ kodeLisensi }` → `{ status, terpakai, namaSekolah, berlakuSampai, pesan }` (hanya membaca, tidak mengikat) |
| `licenses.list` | | superadmin, operator | `{}` → `{ items: [license], summary: { total, aktif, nonaktif, kedaluwarsa, belumDipakai, aktif7Hari } }` |
| `licenses.create` | | superadmin, operator | `{ namaPemegang, kontak?, namaSekolah?, berlakuSampai?, catatan? }` → `{ license }` |
| `licenses.update` | | superadmin, operator | `{ lisensiId, namaPemegang?, kontak?, namaSekolah?, status?, berlakuSampai?, catatan? }` → `{ license }` |
| `licenses.resetBinding` | | superadmin | `{ lisensiId }` → `{ license }` (kode dapat diaktifkan di spreadsheet lain) |
| `activity.list` | | superadmin | `{}` → `{ items }` (100 aktivitas terakhir) |

Objek `license` tidak memuat `instanceId`; panel hanya melihat `terikat: true/false`.

## Menambah aksi baru (modul berikutnya)

1. Tulis handler `namaAksi_(payload, ctx)` di file modul (mis. `Books.gs`). `ctx.user` adalah akun yang login.
2. Validasi input dengan `requireString_`/`optionalString_` dan lempar `AppError_(ERR.X, pesan)`.
3. Akses data lewat `Table_('NAMA_SHEET')`; catat perubahan penting dengan `logActivity_`.
4. Daftarkan di `getRoutes_()` (`Routes.gs`) dengan opsi `lock`/`idempotent`/`roles` yang sesuai.
5. Tambah tes di `tests/`, perbarui tabel di atas.
