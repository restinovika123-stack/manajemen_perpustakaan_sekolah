/**
 * Titik masuk Web App.
 *
 * Request  (POST, body JSON, Content-Type text/plain agar tidak memicu CORS preflight):
 *   { "action": "auth.login", "token": "...", "requestId": "...", "payload": { ... } }
 * Response:
 *   { "ok": true,  "data": { ... }, "meta": { "apiVersion": 1, "serverTime": "..." } }
 *   { "ok": false, "error": { "code": "VALIDATION", "message": "...", "details": {...} }, "meta": {...} }
 *
 * Opsi route:
 *   public  — tanpa sesi.
 *   roles   — daftar role yang diizinkan (default: semua role yang login).
 *   lock    — jalankan di dalam LockService (wajib untuk operasi yang mengubah data).
 *   idempotent — jika requestId dikirim, respons di-cache sehingga kiriman ganda
 *                (mis. tombol ditekan dua kali / jaringan putus) tidak diproses dua kali.
 *   allowWhenPasswordChangeRequired — tetap boleh diakses walau password sementara belum diganti.
 */
// Dibangun lewat fungsi (bukan variabel global) karena urutan pemuatan file .gs
// tidak dijamin: handler di file lain mungkin belum terdefinisi saat file ini dimuat.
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

function doPost(e) {
  return jsonOutput_(handleRequest_(e && e.postData ? e.postData.contents : ''));
}

/** GET hanya untuk cek koneksi dari browser (tanpa data sensitif). */
function doGet(e) {
  return jsonOutput_(envelope_(true, { app: APP.NAME, version: APP.VERSION, apiVersion: APP.API_VERSION, message: 'Gunakan POST untuk mengakses API.' }));
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function envelope_(ok, dataOrError) {
  var res = { ok: ok, meta: { apiVersion: APP.API_VERSION, serverTime: nowIso_() } };
  if (ok) res.data = dataOrError; else res.error = dataOrError;
  return res;
}

function handleRequest_(raw) {
  try {
    resetDbCache_();
    if (typeof raw !== 'string' || !raw) throw AppError_(ERR.BAD_REQUEST, 'Permintaan kosong.');
    if (raw.length > APP.MAX_REQUEST_BYTES) throw AppError_(ERR.BAD_REQUEST, 'Ukuran permintaan terlalu besar.');

    var req;
    try { req = JSON.parse(raw); } catch (e) { throw AppError_(ERR.BAD_REQUEST, 'Format permintaan bukan JSON yang valid.'); }
    if (!req || typeof req !== 'object') throw AppError_(ERR.BAD_REQUEST, 'Format permintaan tidak valid.');

    var action = String(req.action || '');
    var routes = getRoutes_();
    var route = Object.prototype.hasOwnProperty.call(routes, action) ? routes[action] : null;
    if (!route) throw AppError_(ERR.NOT_FOUND, 'Aksi "' + action.slice(0, 60) + '" tidak dikenal.');

    var payload = req.payload && typeof req.payload === 'object' ? req.payload : {};
    var requestId = typeof req.requestId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(req.requestId) ? req.requestId : '';

    var run = function () {
      var ctx = { requestId: requestId };
      if (!route.public) {
        if (!isSetupComplete_()) throw AppError_(ERR.NOT_SETUP, 'Database belum disiapkan.');
        var auth = requireSession_(req.token, route);
        ctx.user = auth.user;
        ctx.session = auth.session;
        if (route.roles && route.roles.indexOf(ctx.user.role) < 0) {
          throw AppError_(ERR.FORBIDDEN, 'Anda tidak memiliki akses untuk aksi ini.');
        }
      } else if (action !== 'system.info' && !isSetupComplete_()) {
        throw AppError_(ERR.NOT_SETUP, 'Database belum disiapkan. Jalankan menu Setup pada spreadsheet.');
      }

      var idemKey = route.idempotent && requestId && ctx.user ? 'idem:' + ctx.user.userId + ':' + requestId : '';
      if (idemKey) {
        var prev = CacheService.getScriptCache().get(idemKey);
        if (prev) return JSON.parse(prev);
      }
      var data = route.handler(payload, ctx);
      var res = envelope_(true, data);
      if (idemKey) {
        var str = JSON.stringify(res);
        if (str.length < 90000) CacheService.getScriptCache().put(idemKey, str, APP.IDEMPOTENCY_TTL_SECONDS);
      }
      return res;
    };

    return route.lock ? withLock_(run) : run();
  } catch (err) {
    if (err && err.isAppError) {
      return envelope_(false, { code: err.code, message: err.message, details: err.details });
    }
    console.error('INTERNAL: ' + (err && err.stack ? err.stack : err));
    return envelope_(false, { code: ERR.INTERNAL, message: 'Terjadi kesalahan pada server. Coba lagi; jika berulang, hubungi pengelola aplikasi.' });
  }
}

function isSetupComplete_() {
  return PropertiesService.getScriptProperties().getProperty('SETUP_COMPLETE') === 'true';
}

/** Info publik untuk layar "Hubungkan Sekolah". Tidak memuat data pribadi. */
function systemInfo_() {
  var info = {
    app: APP.NAME,
    version: APP.VERSION,
    apiVersion: APP.API_VERSION,
    setupComplete: isSetupComplete_(),
    namaSekolah: '',
    namaPerpustakaan: '',
    jenjang: ''
  };
  if (info.setupComplete) {
    var s = readSettings_();
    info.namaSekolah = s.namaSekolah;
    info.namaPerpustakaan = s.namaPerpustakaan;
    info.jenjang = s.jenjang;
  }
  return info;
}
