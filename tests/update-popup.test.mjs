// Aturan popup "Pembaruan aplikasi tersedia" (frontend/assets/js/pages/update.js).
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location ??= { pathname: '/', hash: '', hostname: 'localhost' };
const { perluPopup } = await import('../frontend/assets/js/pages/update.js');
const dasar = { versiServer: '0.4.0', versiRilis: '0.4.1', demo: false, tersimpan: null, tanda: 'U1|0.4.1|2026-12-22', hash: '#/dashboard' };

test('popup muncul hanya bila Code.gs sekolah tertinggal', () => {
  assert.equal(perluPopup(dasar), true);
  assert.equal(perluPopup({ ...dasar, versiServer: '0.4.1' }), false);
  assert.equal(perluPopup({ ...dasar, versiServer: '0.5.0' }), false);
});

test('popup sekali sehari per admin dan per versi', () => {
  assert.equal(perluPopup({ ...dasar, tersimpan: dasar.tanda }), false);
  assert.equal(perluPopup({ ...dasar, tersimpan: 'U1|0.4.1|2026-12-21' }), true, 'besoknya muncul lagi');
  assert.equal(perluPopup({ ...dasar, tersimpan: 'U1|0.4.0|2026-12-22' }), true, 'rilis baru langsung diberitahukan');
});

test('popup tidak muncul di demo atau di halaman Pembaruan', () => {
  assert.equal(perluPopup({ ...dasar, demo: true }), false);
  assert.equal(perluPopup({ ...dasar, hash: '#/pengaturan/pembaruan' }), false);
});
