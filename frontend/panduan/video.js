// Pemutar video panduan: klik daftar untuk mengganti video, klik bab untuk melompat.
// Tanpa JavaScript, tautan di daftar tetap membuka berkas videonya.
const pemutar = document.getElementById('pemutar');
const judul = document.getElementById('videoJudul');
const babEl = document.getElementById('videoBab');
const tautan = [...document.querySelectorAll('.vd')];
const menit = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function pilih(a, putar) {
  tautan.forEach((x) => (x === a ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current')));
  pemutar.poster = a.querySelector('img').src;
  pemutar.src = a.href;
  judul.textContent = a.querySelector('b').textContent;
  babEl.replaceChildren(...JSON.parse(a.dataset.bab).filter(([, nama]) => nama !== 'Pembuka' && nama !== 'Selesai').map(([detik, nama]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = '<time></time> ';
    b.firstChild.textContent = menit(detik);
    b.append(nama);
    b.addEventListener('click', () => { pemutar.currentTime = detik; pemutar.play().catch(() => {}); });
    return b;
  }));
  if (putar) pemutar.play().catch(() => {});
}

/** Buka lewat tautan #video-3 dari bagian lain halaman (sengaja tanpa elemen ber-id itu, agar layar berhenti di pemutar). */
function dariAlamat(putar) {
  const m = /^#video-(\d+)$/.exec(location.hash);
  if (!m || !tautan[m[1] - 1]) return false;
  pilih(tautan[m[1] - 1], putar);
  document.getElementById('video').scrollIntoView({ behavior: putar ? 'smooth' : 'instant' });
  return true;
}

tautan.forEach((a) => a.addEventListener('click', (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  pilih(a, true);
  document.getElementById('video').scrollIntoView();
}));
window.addEventListener('hashchange', () => dariAlamat(true));
if (!dariAlamat(false)) pilih(tautan[0], false);
