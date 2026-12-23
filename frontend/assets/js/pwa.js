// Dukungan pemasangan aplikasi (PWA): daftar service worker, tangkap tawaran pasang dari browser,
// dan kenali perangkat agar petunjuk pemasangan yang tepat bisa ditampilkan.
let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => { try { fn(); } catch { /* abaikan */ } });

export function initPwa(sw = 'sw.js') {
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => { navigator.serviceWorker.register(sw).catch(() => {}); });
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; notify(); });
  window.addEventListener('appinstalled', () => { deferred = null; notify(); });
}

/** Panggil fn setiap kali status pasang berubah. Mengembalikan fungsi untuk berhenti. */
export function onInstallChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export const canPrompt = () => !!deferred;

/** Tampilkan dialog pasang bawaan browser (Chrome/Edge/Android). Hasil: 'accepted' | 'dismissed' | 'unavailable'. */
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  const ev = deferred;
  deferred = null;
  ev.prompt();
  const choice = await ev.userChoice.catch(() => ({ outcome: 'dismissed' }));
  notify();
  return choice.outcome;
}

export function isInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true;
}

/** Kenali perangkat & browser: { os: ios|android|mac|windows|chromeos|linux, browser: safari|chrome|edge|firefox|samsung|lain, tablet } */
export function detectDevice() {
  const ua = navigator.userAgent;
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1; // iPadOS menyamar sebagai Mac
  let os = 'lain';
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) os = 'ios';
  else if (/Android/.test(ua)) os = 'android';
  else if (/CrOS/.test(ua)) os = 'chromeos';
  else if (/Macintosh/.test(ua)) os = 'mac';
  else if (/Windows/.test(ua)) os = 'windows';
  else if (/Linux/.test(ua)) os = 'linux';
  let browser = 'lain';
  if (/SamsungBrowser/.test(ua)) browser = 'samsung';
  else if (/Edg(A|iOS)?\//.test(ua)) browser = 'edge';
  else if (/Firefox|FxiOS/.test(ua)) browser = 'firefox';
  else if (/Chrome|CriOS/.test(ua)) browser = 'chrome';
  else if (/Safari/.test(ua)) browser = 'safari';
  const tablet = /iPad/.test(ua) || touchMac || (os === 'android' && !/Mobile/.test(ua));
  return { os, browser, tablet };
}
