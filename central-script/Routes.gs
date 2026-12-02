/** Daftar aksi API Pusat Lisensi. */
function getRoutes_() {
  var staff = [ROLES.ADMIN, ROLES.PETUGAS];
  return {
    'system.info': { handler: centralInfo_, public: true },

    // Dipanggil oleh Code.gs sekolah (server ke server).
    'license.check': { handler: licenseCheck_, public: true, lock: true },
    // Dipanggil halaman installer /pasang/ — hanya membaca.
    'license.peek': { handler: licensePeek_, public: true },

    'auth.login': { handler: authLogin_, public: true, lock: true },
    'auth.logout': { handler: authLogout_, lock: true, allowWhenPasswordChangeRequired: true },
    'auth.logoutAll': { handler: authLogoutAll_, lock: true },
    'auth.me': { handler: authMe_, allowWhenPasswordChangeRequired: true },
    'auth.changePassword': { handler: authChangePassword_, lock: true, allowWhenPasswordChangeRequired: true },

    'licenses.list': { handler: licensesList_, roles: staff },
    'licenses.create': { handler: licensesCreate_, roles: staff, lock: true, idempotent: true },
    'licenses.update': { handler: licensesUpdate_, roles: staff, lock: true, idempotent: true },
    'licenses.resetBinding': { handler: licensesResetBinding_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'activity.list': { handler: activityList_, roles: [ROLES.ADMIN] },

    'users.list': { handler: usersList_, roles: [ROLES.ADMIN] },
    'users.create': { handler: usersCreate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'users.update': { handler: usersUpdate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'users.resetPassword': { handler: usersResetPassword_, roles: [ROLES.ADMIN], lock: true, idempotent: true }
  };
}

function centralInfo_() {
  return { app: APP.NAME, kind: 'pusat', version: APP.VERSION, apiVersion: APP.API_VERSION, setupComplete: isSetupComplete_() };
}
