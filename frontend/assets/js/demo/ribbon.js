// Penanda "MODE DEMO" + tombol reset data contoh (hanya dimuat di /demo).
import { dialog, toast } from '../ui.js';
import { store } from '../store.js';
import { clearApiCache } from '../api.js';

export function initDemoRibbon() {
  if (document.querySelector('.demo-ribbon')) return;
  const el = document.createElement('div');
  el.className = 'demo-ribbon';
  el.innerHTML = '<b>MODE DEMO</b><span>Data contoh di browser ini</span><button type="button">Reset data</button>';
  el.querySelector('button').addEventListener('click', async () => {
    const ok = await dialog({
      title: 'Reset data demo?',
      body: 'Semua perubahan yang Anda buat di demo dihapus dan data contoh dibuat ulang.',
      confirmText: 'Reset data',
      danger: true,
    });
    if (!ok) return;
    const { resetDemo } = await import('./backend.js');
    resetDemo();
    clearApiCache();
    store.clearSession();
    store.setSchool(null);
    toast('Data demo direset.', 'success');
    location.hash = '#/login';
  });
  document.body.appendChild(el);
}
