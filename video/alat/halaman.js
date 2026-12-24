// Disuntikkan ke halaman saat merekam: kursor, pencari elemen, kartu judul, dan pratinjau kertas.
(() => {
  const gi = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) { return /tour|tur/i.test(k) && k !== 'x' && !/db$/.test(k) ? 'x' : gi.call(this, k); };
  window.print = () => window.__kertas();
  const hp = () => innerWidth < 700; // dibaca saat dipakai: di awal muat, lebar mode HP masih 980
  const css = `.demo-hint,.demo-ribbon{display:none!important}
  *{scrollbar-width:none!important}
  #rkDetak{position:fixed;inset:auto 0 0 auto;width:2px;height:2px;margin:0;padding:0;border:0;background:#888;opacity:.03;pointer-events:none}
  #rkKartu{position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;border:0;z-index:2147483600;background:linear-gradient(135deg,#0f2557,#1c4392);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;transition:opacity .45s;font-family:inherit}
  #rkKartu img{width:120px;margin-bottom:20px} #rkKartu small{font-size:18px;color:#f5c542;font-weight:700;letter-spacing:.04em} #rkKartu b{font-size:46px;line-height:1.15;margin:8px 40px} #rkKartu p{font-size:20px;color:#dbe4f3;max-width:820px;margin:8px 0 0;line-height:1.5}
  #rkGelap{position:fixed;inset:0;background:#5b6472;z-index:2147480000;opacity:0;transition:opacity .3s}
  html.rkKertas #print-area{display:block!important;position:fixed!important;z-index:2147480001;left:50%;top:26px;width:794px;margin-left:-397px;min-height:1123px;background:#fff;color:#000;padding:56px 60px;box-shadow:0 8px 40px rgb(0 0 0/.4);transform-origin:50% 0}
  html.rkKertas.rkStruk #print-area{width:360px;margin-left:-180px;min-height:0;padding:26px;transform-origin:50% 0}`;
  const siap = () => { if (document.getElementById('rkCss')) return; const s = document.createElement('style'); s.id = 'rkCss'; s.textContent = css; document.head.append(s);
    // Titik 2px yang berubah terus: memaksa layar tetap mengirim bingkai terbaru.
    const d = document.createElement('div'); d.id = 'rkDetak'; d.popover = 'manual'; document.body.append(d); d.showPopover(); let i = 0; setInterval(() => { d.style.opacity = (i ^= 1) ? .02 : .04; }, 160); };
  document.addEventListener('DOMContentLoaded', siap);
  window.__cari = (s) => { const [c, t] = s.split('|'); const D = [...document.querySelectorAll('dialog[open]')].pop();
    for (const R of D ? [D] : [document]) for (const e of R.querySelectorAll(c)) if (e.getClientRects().length && (!t || (e.textContent + ' ' + (e.value || '')).toLowerCase().includes(t.toLowerCase()))) return e; return null; };
  const wadah = (e) => { for (let p = e.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) { const c = getComputedStyle(p); if (/auto|scroll/.test(c.overflowY) && p.scrollHeight > p.clientHeight + 4) return p; if (c.position === 'fixed') return null; } return document.scrollingElement; };
  // Gulir dengan animasi sendiri. LAMBAT dipadatkan lagi saat perakitan sehingga geraknya halus.
  const LAMBAT = 3;
  window.__anim = (w, y, ms) => new Promise((r) => { const a = w.scrollTop, z = Math.max(0, Math.min(y, w.scrollHeight - w.clientHeight)), T = ms * LAMBAT; if (Math.abs(z - a) < 3) return r(); const t = performance.now();
    const f = () => { const p = Math.min(1, (performance.now() - t) / T); w.scrollTo({ top: a + (z - a) * (p < .5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p)), behavior: 'instant' }); p < 1 ? requestAnimationFrame(f) : r(); }; f(); });
  window.__perlu = (s, blok) => { const e = __cari(s); if (!e) throw Error('tidak ada: ' + s); const w = wadah(e); if (!w) return null; const r = e.getBoundingClientRect(), doc = w === document.scrollingElement, wr = doc ? { top: 0, bottom: innerHeight } : w.getBoundingClientRect();
    const atas = wr.top + (doc ? 80 : 12), bawah = Math.min(wr.bottom, innerHeight) - (doc ? hp() ? 90 : 40 : 16); if (!blok && r.top >= atas && r.bottom <= bawah) return null;
    const y = w.scrollTop + r.top - (blok === 'start' || r.height > (bawah - atas) * .7 ? atas + 4 : (atas + bawah - r.height) / 2); if (Math.abs(Math.max(0, Math.min(y, w.scrollHeight - w.clientHeight)) - w.scrollTop) < 4) return null; window.__w = w; return y; };
  window.__ke = (s, dx) => { const e = __cari(s), r = e.getBoundingClientRect(); return { x: r.left + Math.min(r.width * (dx ?? .5), r.width - 4), y: r.top + Math.min(r.height / 2, 200) }; };
  window.__isi = (s, v) => { const e = __cari(s); if (e.tagName === 'SELECT') { const o = [...e.options].find((x) => x.value === v || x.text.toLowerCase().includes(v.toLowerCase())); if (!o) throw Error('opsi tidak ada: ' + v + ' di ' + s); v = o.value; }
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, v); e.focus(); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  window.__kartu = async (o) => { let k = document.getElementById('rkKartu'); if (!o) { if (k) { k.style.opacity = 0; await new Promise((r) => setTimeout(r, 480)); k.remove(); } return; }
    k = document.createElement('div'); k.id = 'rkKartu'; k.popover = 'manual'; k.innerHTML = `<img src="/assets/img/logo.svg" alt=""><small>${o.atas || ''}</small><b>${o.judul}</b><p>${o.isi || ''}</p>`; document.body.append(k); k.showPopover(); };
  window.__kertas = () => { const g = document.createElement('div'); g.id = 'rkGelap'; document.body.append(g); const a = document.getElementById('print-area'); const st = !!a.querySelector('.receipt');
    document.documentElement.classList.add('rkKertas'); document.documentElement.classList.toggle('rkStruk', st); const z = st ? (hp() ? .98 : 1.3) : hp() ? 381 / 794 : 1; a.dataset.z = z; a.style.zoom = z; g.getBoundingClientRect(); g.style.opacity = .96; };
  window.__geserKertas = (ms) => new Promise((r) => { const a = document.getElementById('print-area'), z = +a.dataset.z, isi = Math.max(...[...a.querySelectorAll('*')].map((x) => x.getBoundingClientRect().bottom)), g = Math.max(0, Math.min(isi, 1276) + 40 - innerHeight); if (!g) return r(0); const t = performance.now(), T = ms * LAMBAT;
    const f = () => { const p = Math.min(1, (performance.now() - t) / T); a.style.transform = `translateY(${-g / z * (p < .5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p))}px)`; p < 1 ? requestAnimationFrame(f) : r(g); }; f(); });
  window.__tutupKertas = async () => { const g = document.getElementById('rkGelap'); document.documentElement.classList.remove('rkKertas', 'rkStruk'); const a = document.getElementById('print-area'); if (a) { a.style.transform = ''; a.style.zoom = ''; } if (g) { g.style.opacity = 0; await new Promise((r) => setTimeout(r, 300)); g.remove(); } };
})();
