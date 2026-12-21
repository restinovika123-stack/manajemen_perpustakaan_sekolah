// Penyimpanan lokal di browser.
// - URL Web App sekolah & info sekolah: localStorage (tetap ada di perangkat ini).
// - Token sesi: sessionStorage (hilang saat tab ditutup), atau localStorage jika "Ingat saya".
//   Masa berlaku token tetap dibatasi server (8 jam).

// Mode demo (/demo): data dummy di browser. Kunci penyimpanan dipisah agar demo
// tidak pernah menimpa koneksi/sesi aplikasi sekolah yang asli di perangkat yang sama.
export const IS_DEMO = /^\/demo(\/|$)/.test(location.pathname);
export const DEMO_API_URL = 'demo://lokal';
const NS = IS_DEMO ? 'psdemo.' : 'ps.';

const K = {
  apiUrl: NS + 'apiUrl',
  school: NS + 'school',
  session: NS + 'session',
};

function read(storage, key) {
  try {
    const v = storage.getItem(key);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}

function write(storage, key, value) {
  try {
    if (value === null || value === undefined) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    /* penyimpanan diblokir (mode privat) — aplikasi tetap jalan selama tab terbuka */
  }
}

let memorySession = null;

export const store = {
  getApiUrl: () => (IS_DEMO ? DEMO_API_URL : read(localStorage, K.apiUrl)),
  setApiUrl: (url) => write(localStorage, K.apiUrl, url),

  getSchool: () => read(localStorage, K.school),
  setSchool: (info) => write(localStorage, K.school, info),

  getSession() {
    if (memorySession) return memorySession;
    const s = read(sessionStorage, K.session) || read(localStorage, K.session);
    if (s && s.expiresAt && new Date(s.expiresAt) <= new Date()) {
      this.clearSession();
      return null;
    }
    memorySession = s;
    return s;
  },
  setSession(session, remember) {
    memorySession = session;
    write(sessionStorage, K.session, remember ? null : session);
    write(localStorage, K.session, remember ? session : null);
  },
  updateUser(user) {
    const s = this.getSession();
    if (!s) return;
    s.user = user;
    const remembered = !!read(localStorage, K.session);
    this.setSession(s, remembered);
  },
  clearSession() {
    memorySession = null;
    write(sessionStorage, K.session, null);
    write(localStorage, K.session, null);
  },
  getToken() {
    const s = this.getSession();
    return s ? s.token : null;
  },

  /** Putuskan perangkat dari sekolah (dipakai tombol "Ganti sekolah"). */
  disconnect() {
    this.clearSession();
    write(localStorage, K.apiUrl, null);
    write(localStorage, K.school, null);
  },
};

// ---------- Angka pemberitahuan pada lonceng (anggota terlambat / jatuh tempo hari ini) ----------
const NOTIF_KEY = NS + 'notif';
export function getNotifCount() {
  try { return Number(sessionStorage.getItem(NOTIF_KEY) || 0); } catch { return 0; }
}
export function setNotifCount(n) {
  try { sessionStorage.setItem(NOTIF_KEY, String(n || 0)); } catch { /* abaikan */ }
  const el = document.getElementById('bellCount');
  if (el) { el.hidden = !n; el.textContent = n > 99 ? '99+' : String(n); }
}
