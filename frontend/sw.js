// Service worker Pustaka Sekolah: membuat aplikasi bisa dipasang (PWA) dan tetap terbuka saat koneksi putus.
// Strategi "jaringan dulu": berkas selalu diambil terbaru dari server; salinan cache hanya dipakai bila offline.
// Data perpustakaan (Google Apps Script) TIDAK pernah disimpan di cache.
const CACHE = 'pustaka-shell-v1';
const SHELL = ['./', 'index.html', 'assets/css/app.css', 'assets/js/app.js', 'manifest.webmanifest',
  'assets/img/logo.svg', 'assets/img/pwa/icon-192.png', 'assets/img/pwa/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pustaka-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;           // server sekolah & Google: langsung ke jaringan
  if (url.pathname.includes('/pembaruan/')) return;            // kode pembaruan selalu terbaru
  if (req.headers.has('range') || url.pathname.endsWith('.mp4')) return; // video panduan: streaming langsung, tidak di-cache
  event.respondWith(fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
    }
    return res;
  }).catch(async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate' && !url.pathname.includes('/pusat/')) return (await caches.match('./')) || (await caches.match('index.html')) || Response.error();
    return Response.error();
  }));
});
