/**
 * Daftar aksi API backend SEKOLAH.
 * Dibangun lewat fungsi (bukan variabel global) karena urutan pemuatan file .gs
 * tidak dijamin: handler di file lain mungkin belum terdefinisi saat file ini dimuat.
 */
function getRoutes_() {
  return {
    'system.info': { handler: systemInfo_, public: true },

    'auth.login': { handler: authLogin_, public: true, lock: true },
    'auth.logout': { handler: authLogout_, lock: true, allowWhenPasswordChangeRequired: true },
    'auth.logoutAll': { handler: authLogoutAll_, lock: true },
    'auth.me': { handler: authMe_, allowWhenPasswordChangeRequired: true },
    'auth.changePassword': { handler: authChangePassword_, lock: true, allowWhenPasswordChangeRequired: true },

    'settings.get': { handler: settingsGet_ },
    'settings.update': { handler: settingsUpdate_, lock: true, idempotent: true },

    'users.list': { handler: usersList_, roles: [ROLES.ADMIN] },
    'users.create': { handler: usersCreate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'users.update': { handler: usersUpdate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'users.resetPassword': { handler: usersResetPassword_, roles: [ROLES.ADMIN], lock: true, idempotent: true }
  };
}

/** Pemeriksaan sebelum setiap aksi: lisensi harus aktif (kecuali system.info). */
function beforeRoute_(action, route) {
  if (action === 'system.info') return;
  licenseGuard_();
}

/** Info publik untuk layar "Hubungkan Sekolah". Tidak memuat data pribadi. */
function systemInfo_() {
  var info = {
    app: APP.NAME,
    kind: 'sekolah',
    version: APP.VERSION,
    apiVersion: APP.API_VERSION,
    setupComplete: isSetupComplete_(),
    namaSekolah: '',
    namaPerpustakaan: '',
    jenjang: '',
    license: licensePublicInfo_()
  };
  if (info.setupComplete) {
    var s = readSettings_();
    info.namaSekolah = s.namaSekolah;
    info.namaPerpustakaan = s.namaPerpustakaan;
    info.jenjang = s.jenjang;
  }
  return info;
}
