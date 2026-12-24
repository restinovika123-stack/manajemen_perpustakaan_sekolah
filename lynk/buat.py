# Membuat deskripsi-lynk.html (untuk ditempel di Lynk.id) dan pratinjau.html. Jalankan: python lynk/buat.py
import os, urllib.parse
D = os.path.dirname(os.path.abspath(__file__))
SITUS = 'https://pustaka-sekolah-delta.vercel.app'
IMG = SITUS + '/assets/img/jual/'
DEMO = SITUS + '/demo/'
WA = 'https://wa.me/6285788408882?text=' + urllib.parse.quote('Halo Admin, saya mau bertanya tentang aplikasi Pustaka Sekolah.')
CHECKOUT = 'https://lynk.id/restinovika/yox1763qlnlr/checkout'  # tujuan semua tombol BELI SEKARANG
HARGA = 'Rp99.000'
N, G, B = '#0F2557', '#F5B82E', '#1D4ED8'

def a(url, isi, gaya): return f'<a href="{url}" target="_blank" rel="noopener" style="{gaya}">{isi}</a>'
def judul(t): return f'<div style="font-weight:800;font-size:21px;line-height:1.3;color:{N};margin:32px 0 10px;">{t}</div>'
def p(t, x=''): return f'<div style="font-size:15px;color:#334155;margin:0 0 10px;{x}">{t}</div>'
def baris(items, ikon): return ''.join(f'<div style="padding:9px 0;border-bottom:1px solid #E8EDF6;font-size:15px;">{ikon} {i}</div>' for i in items)
def gambar(f, alt, x=''): return f'<img src="{IMG}{f}" alt="{alt}" style="display:block;width:100%;height:auto;border-radius:14px;border:1px solid #DCE4F2;{x}">'
def kotak(isi, bg='#F4F7FD', bd='#DCE4F2', x=''): return f'<div style="background:{bg};border:1px solid {bd};border-radius:16px;padding:16px;margin-top:14px;font-size:14.5px;color:#334155;{x}">{isi}</div>'
def tombol_demo(t='▶ Coba Demo Aplikasi'): return a(DEMO, t, f'display:block;background:{G};color:{N};font-weight:800;font-size:17px;text-align:center;text-decoration:none;border-radius:14px;padding:15px 16px;')
def beli(t): return a(CHECKOUT, f'BELI SEKARANG<span style="display:block;font-weight:600;font-size:13px;color:#DBE6FF;margin-top:2px;">{t}</span>', f'display:block;background:{B};color:#ffffff;font-weight:800;font-size:18px;text-align:center;text-decoration:none;border-radius:14px;padding:14px 16px;')

fitur = [
 ('📚 Katalog buku dan eksemplar', 'Mencatat judul, setiap eksemplar, nomor induk, lokasi rak, dan kondisinya.', 'Anda tahu buku ada di mana dan berapa yang masih tersedia.'),
 ('🔄 Peminjaman dan pengembalian', 'Pilih anggota, masukkan nomor buku, lalu simpan. Jatuh tempo melewati hari libur. Denda bisa diaktifkan atau dimatikan.', 'Antrean lebih singkat, dan buku yang terlambat langsung kelihatan di dashboard.'),
 ('🎒 Buku paket per kelas', 'Membagikan buku pelajaran ke satu kelas sekaligus.', 'Awal tahun pelajaran tidak perlu mencatat siswa satu per satu.'),
 ('🏷️ Label, barcode, dan kartu anggota', 'Mencetak label punggung, label barcode, dan kartu anggota di kertas A4.', 'Koleksi tertata rapi dan bisa dipindai dengan alat pemindai USB.'),
 ('🚪 Kunjungan dan buku tamu', 'Mencatat siswa, rombongan kelas, tamu, dan buku yang dibaca di tempat.', 'Angka kunjungan sudah siap saat laporan diminta.'),
 ('📦 Inventaris dan stock opname', 'Mengelola usulan buku, pengadaan, penerimaan, perawatan, dan pencocokan rak dengan data.', 'Buku yang hilang atau rusak ketahuan dan tercatat.'),
 ('🏅 Program kerja dan akreditasi', 'Menyimpan program, kegiatan literasi, foto, dan bukti akreditasi, serta mengecek pemenuhan standar.', 'Bukti terkumpul sejak awal, tidak dicari mendadak menjelang penilaian.'),
 ('📊 Pusat laporan', 'Menyusun laporan inventaris, pelayanan, kegiatan, bulanan, semester, tahunan, dan data untuk IPLM.', 'Angka ditarik otomatis dari catatan harian. Anda tinggal memeriksa dan mencetak.'),
]
faq = [
 ('Apakah ada biaya bulanan?', f'Tidak ada. Cukup bayar {HARGA} satu kali untuk satu sekolah.'),
 ('Data sekolah disimpan di mana?', 'Di Google Spreadsheet dan Google Drive milik sekolah Anda sendiri. Penjual tidak menerima nama siswa atau riwayat peminjaman.'),
 ('Saya kurang paham teknologi. Bisa memasang sendiri?', 'Bisa. Ada panduan langkah demi langkah dan video bersuara. Kalau masih bingung, hubungi admin lewat WhatsApp.'),
 ('Bisa dipakai di HP?', 'Bisa. Tampilannya menyesuaikan HP, tablet, dan laptop, serta bisa dipasang sebagai ikon di layar utama. Untuk pemasangan pertama, gunakan laptop.'),
 ('Bisa dipakai tanpa internet?', 'Tidak. Data tersimpan di Google milik sekolah, jadi aplikasi perlu internet saat dipakai.'),
 ('Apakah siswa mendapat akun?', 'Tidak. Aplikasi dipakai oleh petugas perpustakaan. Siswa cukup dicatat sebagai anggota dan bisa diberi kartu.'),
 ('Apakah harus punya alat pemindai barcode?', 'Tidak wajib. Nomor buku dan anggota bisa diketik. Kalau ada pemindai USB, pencatatan lebih cepat.'),
 ('Satu pembelian untuk berapa sekolah?', 'Satu sekolah (satu NPSN). Beberapa petugas di sekolah itu bisa memakai akun masing-masing.'),
 ('Apakah uang bisa kembali?', 'Bisa, dalam 7 hari sejak pembelian, bila aplikasi tetap gagal dipasang setelah dibantu lewat WhatsApp. Di luar itu tidak ada pengembalian uang, jadi silakan coba demonya dulu sebelum membeli.'),
 ('Bagaimana kalau lupa password?', 'Admin bisa mengatur ulang password petugas. Kalau admin yang lupa, caranya ada di panduan dan bisa dibantu lewat WhatsApp.'),
]
langkah = [
 'Buka <b>link panduan pemasangan</b> yang Anda terima setelah membayar.',
 'Minta <b>kode lisensi</b> lewat tombol WhatsApp di halaman itu dan kirim bukti pembayaran.',
 'Ikuti panduan dari laptop: salin spreadsheet, klik <b>Pasang Otomatis</b>, lalu masukkan kode lisensi (±5 menit).',
 'Login sebagai admin, isi data sekolah, dan aplikasi siap dipakai.',
]
def angka(i, t): return f'<div style="padding:7px 0;font-size:15px;"><span style="display:inline-block;width:26px;height:26px;line-height:26px;text-align:center;border-radius:999px;background:{N};color:{G};font-weight:800;font-size:13px;margin-right:8px;">{i}</span>{t}</div>'
def rinci(k, v, akhir=False): return f'<div style="padding:9px 0;{"" if akhir else "border-bottom:1px solid #E8EDF6;"}"><div style="font-size:12.5px;color:#64748B;">{k}</div><div style="font-size:15px;color:#1E293B;font-weight:600;">{v}</div></div>'

isi = f'''<!-- Pustaka Sekolah: deskripsi produk Lynk.id ({HARGA}).
     Salin SEMUA kode ini ke kolom deskripsi / kode HTML produk di Lynk.id.
     Gaya ditulis inline dan tanpa JavaScript. Gambar diambil dari {IMG} -->
<div style="font-family:'Plus Jakarta Sans','Segoe UI',Roboto,Arial,sans-serif;color:#1E293B;line-height:1.6;max-width:600px;margin:0 auto;">

<!-- 1. HEADER -->
<div style="text-align:center;padding:4px 0 12px;">
<img src="{SITUS}/assets/img/pwa/icon-192.png" alt="Logo Pustaka Sekolah" style="display:inline-block;width:40px;height:40px;border-radius:10px;vertical-align:middle;">
<span style="font-weight:800;font-size:19px;color:{N};vertical-align:middle;margin-left:8px;">Pustaka Sekolah</span>
</div>

<!-- 2. HERO -->
<div style="background:{N};color:#ffffff;border-radius:20px;padding:26px 20px 22px;text-align:center;">
<div style="font-weight:800;font-size:27px;line-height:1.25;margin:0 0 10px;">Kelola Perpustakaan Sekolah Lebih Rapi <span style="color:{G};">dalam Satu Aplikasi</span></div>
<div style="font-size:15px;color:#D3DDF2;margin:0 0 18px;">Untuk petugas perpustakaan dan guru yang masih mencatat buku, peminjaman, dan kunjungan di banyak buku besar atau file. Cukup catat sekali, laporannya ikut tersusun.</div>
{tombol_demo('▶ COBA DEMO APLIKASI, GRATIS')}
<div style="font-size:13px;color:#B9C7E6;margin:8px 0 14px;">Langsung terbuka dengan data contoh. Tidak perlu daftar.</div>
{beli(f'{HARGA} sekali bayar, akses selamanya')}
</div>

{a(DEMO, gambar('laptop-beranda.jpg', 'Dashboard aplikasi Pustaka Sekolah di laptop', 'margin-top:14px;'), 'display:block;text-decoration:none;')}

<!-- 3. MASALAH -->
{judul('Apakah Anda Masih Mengalami Hal-Hal Berikut?')}
{baris(['Peminjaman ditulis di buku besar, dan sulit dicari saat dibutuhkan.', 'Data buku, anggota, dan kunjungan tersebar di banyak file.', 'Buku tidak kembali, tetapi baru ketahuan saat kenaikan kelas.', 'Laporan bulanan harus dihitung ulang dari awal.', 'Bukti akreditasi dicari mendadak menjelang penilaian.'], '❌')}

<!-- 4. SOLUSI -->
{judul('Sekarang Ada Cara yang Lebih Praktis!')}
{p('Dengan <b>Pustaka Sekolah</b>, petugas mencatat kegiatan harian di satu tempat. Dari catatan itu, aplikasi menghitung stok buku, menandai yang terlambat, dan menyusun angka laporan.')}
{p('Anda tidak perlu lagi mencocokkan beberapa file. Saat kepala sekolah meminta laporan, pilih periodenya lalu cetak.')}

<!-- 5. PENGENALAN -->
{judul('Kenali Lebih Dekat Pustaka Sekolah')}
{p('Pustaka Sekolah adalah aplikasi manajemen perpustakaan berbasis web untuk SD/MI, SMP/MTs, dan SMA/SMK/MA. Isinya mencakup katalog, sirkulasi, kunjungan, inventaris, kegiatan literasi, akreditasi, sampai laporan.')}
<div style="border:1px solid #DCE4F2;border-radius:16px;overflow:hidden;margin-top:12px;font-size:14.5px;">
<div style="background:#FEF3F2;padding:14px 16px;"><b style="color:#B42318;">Cara manual</b><br>Mencari catatan lembar demi lembar, menyalin data yang sama berkali-kali, lalu menghitung rekap sendiri.</div>
<div style="background:#ECFDF3;padding:14px 16px;"><b style="color:#067647;">Dengan Pustaka Sekolah</b><br>Mencari dengan mengetik nama atau judul, mencatat satu kali, dan rekap terhitung otomatis.</div>
</div>

<!-- 6. FITUR -->
{judul('Semua Kebutuhan Perpustakaan dalam Satu Aplikasi')}
<div style="text-align:center;white-space:nowrap;font-size:0;background:#EAF0FB;border-radius:16px;padding:12px 6px;margin-bottom:12px;">
''' + ''.join(f'<img src="{IMG}{f}" alt="{t}" style="display:inline-block;width:31.5%;height:auto;border-radius:10px;margin:0 0.7%;border:1px solid #D3DDF2;vertical-align:top;">\n' for f, t in (('hp-beranda.jpg','Dashboard di HP'),('hp-peminjaman.jpg','Peminjaman buku di HP'),('hp-kunjungan.jpg','Catat kunjungan di HP'))) + f'''</div>
<div style="font-size:13px;color:#64748B;text-align:center;margin-bottom:8px;">Dari kiri: dashboard, peminjaman, dan kunjungan. Tampilan asli dengan data contoh.</div>
''' + ''.join(f'<div style="border:1px solid #DCE4F2;border-radius:14px;padding:14px 16px;margin-top:10px;"><div style="font-weight:800;font-size:16px;color:{N};">{n}</div><div style="font-size:14.5px;color:#334155;margin-top:4px;">{f}</div><div style="font-size:14.5px;color:#067647;margin-top:6px;"><b>Manfaatnya:</b> {m}</div></div>\n' for n, f, m in fitur) + f'''
<!-- 7. DEMO -->
<div style="background:#FFF7E0;border:2px solid {G};border-radius:20px;padding:22px 18px;margin-top:32px;text-align:center;">
<div style="font-weight:800;font-size:21px;line-height:1.3;color:{N};">Lihat Bagaimana Aplikasi Ini Bekerja</div>
<div style="font-size:15px;color:#4A3B0A;margin:8px 0 16px;">Buka demonya dan coba sendiri: tambah buku, catat peminjaman, lalu cetak laporan. Datanya hanya contoh, jadi bebas dicoba.</div>
{tombol_demo('👉 COBA DEMO APLIKASI SEKARANG')}
<div style="font-size:13px;color:#6B5A1E;margin-top:8px;">Saat pertama dibuka, tunggu sebentar sampai data contohnya siap, lalu tekan tombol Masuk.</div>
</div>

<!-- 8. HASIL -->
{judul('Ini Hasil yang Bisa Anda Dapatkan')}
{gambar('hasil-laporan-inventaris.jpg', 'Contoh laporan inventaris perpustakaan')}
<div style="font-size:13.5px;color:#64748B;margin:6px 0 14px;">Laporan inventaris lengkap dengan kop sekolah dan tanda tangan.</div>
{gambar('hasil-bebas-pustaka.jpg', 'Contoh surat keterangan bebas pustaka')}
<div style="font-size:13.5px;color:#64748B;margin:6px 0 14px;">Surat bebas pustaka bernomor, bisa diterbitkan per siswa atau per kelas.</div>
{gambar('hasil-kartu-label.jpg', 'Contoh kartu anggota, label barcode, dan label punggung buku')}
<div style="font-size:13.5px;color:#64748B;margin:6px 0 10px;">Kartu anggota, label barcode, dan label punggung buku.</div>
{p('Dokumen bisa <b>dicetak atau disimpan sebagai PDF</b>. Laporan rutin juga bisa diunduh ke <b>Word</b>, dan data tabel diunduh sebagai CSV yang bisa dibuka di <b>Excel</b>.')}

<!-- 9. COCOK UNTUK -->
{judul('Dirancang untuk Membantu Anda')}
{baris(['<b>Petugas perpustakaan</b> yang melayani peminjaman setiap hari.', '<b>Guru yang merangkap</b> mengurus perpustakaan dan waktunya terbatas.', '<b>Kepala perpustakaan dan kepala sekolah</b> yang memerlukan laporan rutin.', '<b>Sekolah yang menyiapkan akreditasi</b> perpustakaan dan perlu mengumpulkan bukti.'], '✅')}
{kotak('<b>Kurang cocok</b> bila sekolah mencari perpustakaan digital berisi e-book atau akun baca untuk siswa. Aplikasi ini untuk mengelola buku fisik dan layanan perpustakaan.')}

<!-- 10. KEUNGGULAN -->
{judul('Mengapa Memilih Pustaka Sekolah?')}
{baris(['<b>Data milik sekolah.</b> Tersimpan di Google Drive sekolah, bukan di server penjual.', '<b>Semua terhubung.</b> Satu catatan dipakai untuk stok, riwayat, dan laporan.', '<b>Bisa di HP, tablet, dan laptop.</b> Bisa dipasang sebagai ikon di layar utama.', '<b>Beberapa petugas, akun masing-masing.</b> Setiap perubahan tercatat.', '<b>Data siswa bisa diimpor</b> dari berkas CSV, misalnya hasil unduhan Dapodik.', '<b>Tidak ada biaya server.</b> Aplikasi berjalan di akun Google sekolah.'], '⭐')}

<!-- 11. YANG DIDAPAT -->
{judul('Apa yang Anda Dapatkan Setelah Membeli?')}
{baris(['Lisensi aplikasi Pustaka Sekolah untuk <b>satu sekolah</b>', 'Semua fitur terbuka, tanpa paket tambahan', 'Template spreadsheet dan pemasangan otomatis', 'Panduan pemasangan dengan video bersuara', 'Panduan petugas untuk pemakaian sehari-hari', 'Pembaruan aplikasi tanpa biaya', 'Bantuan pemasangan lewat WhatsApp'], '✔️')}
<div style="font-weight:800;font-size:16px;color:{N};margin:20px 0 6px;">Cara mengaktifkannya</div>
{''.join(angka(i + 1, t) for i, t in enumerate(langkah))}
{kotak('<b>📌 Penting diketahui sebelum membeli</b><br>• Aplikasi dibuka lewat browser dan <b>harus terhubung ke internet</b>.<br>• Yang diperlukan: <b>akun Google sekolah</b> dan laptop untuk pemasangan pertama.<br>• Saat memasang, Google menampilkan peringatan bahwa aplikasi belum diverifikasi. Ini wajar karena skripnya berjalan di akun Anda sendiri, dan cara melewatinya ada di panduan.', '#FFF7E0', '#F3DFA0')}

<!-- 12. HARGA -->
<div style="border:2px solid {B};border-radius:20px;padding:22px 18px 18px;margin-top:32px;background:#F7FAFF;">
<div style="text-align:center;">
<div style="font-weight:800;font-size:20px;line-height:1.3;color:{N};">Dapatkan Kemudahan Mengelola Perpustakaan Mulai Hari Ini!</div>
<div style="font-weight:800;font-size:42px;letter-spacing:-1px;line-height:1.2;color:{B};margin-top:8px;">{HARGA}</div>
<div style="font-size:15px;font-weight:700;color:{N};margin-bottom:10px;">Sekali bayar untuk satu sekolah</div>
</div>
{rinci('Nama produk', 'Aplikasi Pustaka Sekolah')}
{rinci('Akses', 'Selamanya, tanpa biaya bulanan atau tahunan')}
{rinci('Pembaruan', 'Gratis. Tampilan baru muncul otomatis, dan admin diberi tahu bila server sekolah perlu diperbarui.')}
{rinci('Dukungan', 'WhatsApp admin pada hari dan jam kerja')}
{rinci('Garansi', 'Uang kembali dalam 7 hari bila gagal dipasang setelah dibantu')}
{rinci('Perangkat', 'Laptop, HP, tablet, MacBook, dan iPhone', True)}
<div style="margin-top:12px;">{beli('Lanjut ke halaman pembayaran')}</div>
</div>

<!-- 13. DUKUNGAN -->
{judul('Anda Tidak Sendiri Setelah Membeli')}
{baris(['<b>Bingung memasang?</b> Ikuti video, atau minta bantuan lewat WhatsApp.', '<b>Ada kendala saat dipakai?</b> Kirim tangkapan layarnya ke admin agar bisa diperiksa.', '<b>Ada pembaruan?</b> Admin sekolah melihat pemberitahuannya di dalam aplikasi, lengkap dengan caranya.', '<b>Ingin menyimpan cadangan?</b> Gunakan menu Backup dan Pemulihan.'], '🤝')}
{kotak('<b style="color:#067647;font-size:16px;">🛡️ Garansi pemasangan 7 hari</b><br>Uang kembali dalam 7 hari sejak pembelian bila aplikasi tetap gagal dipasang setelah dibantu lewat WhatsApp.', '#ECFDF3', '#ABEFC6')}
{a(WA, '💬 Chat WhatsApp 0857-8840-8882', 'display:block;background:#067647;color:#ffffff;font-weight:800;font-size:16px;text-align:center;text-decoration:none;border-radius:14px;padding:13px 16px;margin-top:14px;')}

<!-- 14. FAQ -->
{judul('Masih Ada yang Ingin Ditanyakan?')}
{''.join(f'<div style="padding:11px 0;border-bottom:1px solid #E8EDF6;font-size:14.5px;color:#334155;"><b style="color:{N};font-size:15px;">{q}</b><br>{j}</div>' for q, j in faq)}

<!-- 15. PENUTUP -->
<div style="background:{N};color:#ffffff;border-radius:20px;padding:24px 18px;margin-top:32px;text-align:center;">
<div style="font-weight:800;font-size:21px;line-height:1.3;">Saatnya Mengelola Perpustakaan dengan Cara yang Lebih Praktis!</div>
<div style="font-size:15px;color:#D3DDF2;margin:8px 0 16px;">Mulai dari mencatat buku hari ini. Saat laporan diminta, datanya sudah ada.</div>
{beli(f'{HARGA} sekali bayar, akses selamanya')}
<div style="font-size:14px;color:#D3DDF2;margin:16px 0 8px;">Masih ragu? Coba dulu, gratis.</div>
{tombol_demo()}
</div>

<!-- 16. FOOTER -->
<div style="text-align:center;font-size:13px;color:#64748B;margin-top:20px;">
<b style="color:{N};font-size:15px;">Pustaka Sekolah</b><br>Aplikasi manajemen perpustakaan untuk sekolah.<br>
{a(WA, 'WhatsApp 0857-8840-8882', f'color:{B};font-weight:700;')}<br>
{a(SITUS + '/info/privasi.html', 'Kebijakan Privasi', f'color:{B};')} · {a(SITUS + '/info/syarat.html', 'Syarat dan Ketentuan', f'color:{B};')} · {a(SITUS + '/info/syarat.html#pembelian', 'Pembelian dan Refund', f'color:{B};')}<br>
© 2026 Pustaka Sekolah
</div>

</div>
'''
open(os.path.join(D, 'deskripsi-lynk.html'), 'w', encoding='utf-8', newline='\n').write(isi)
lokal = isi.replace(SITUS + '/assets/', '../frontend/assets/')
open(os.path.join(D, 'pratinjau.html'), 'w', encoding='utf-8', newline='\n').write(f'''<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Pratinjau Lynk.id: Pustaka Sekolah</title><meta name="robots" content="noindex">
<style>body{{margin:0;background:#E9EEF7}}.lynk{{max-width:600px;margin:0 auto;background:#fff;padding:18px 16px 28px;box-sizing:border-box}}</style></head>
<body><div class="lynk">{lokal}</div></body></html>''')
print(len(isi), 'karakter')

# Salinan berisi kode saja (tanpa catatan di atasnya), mudah dibuka di Notepad.
import pathlib, re as _re
_d = pathlib.Path(__file__).parent
_kode = _re.sub(r'\A\s*<!--.*?-->\s*', '', (_d / 'deskripsi-lynk.html').read_text(encoding='utf-8'), flags=_re.S)
(_d / 'KODE-LANDING-PAGE.txt').write_text(_kode, encoding='utf-8-sig', newline='\r\n')
