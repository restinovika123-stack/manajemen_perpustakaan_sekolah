// Cetak bukti transaksi (struk 58/80 mm atau A6) tanpa membuka jendela baru.
import { store } from './store.js';
import { html } from './ui.js';
import { tanggal } from './components.js';

/** rows: [[label, nilai]], items: [[baris1, baris2]] */
export function receiptHtml({ judul, nomor, rows = [], items = [], footer }) {
  const school = store.getSchool() || {};
  const line = '-'.repeat(30);
  return html`<div class="receipt">
    <b>${(school.namaPerpustakaan || 'PERPUSTAKAAN').toUpperCase()}</b><br>${school.namaSekolah || ''}<br>${judul}<br>${line}<br>
    No   : ${nomor}<br>${rows.map(([k, v]) => html`${k.padEnd(5, ' ')}: ${v}<br>`)}${line}<br>
    ${items.map(([a, b], i) => html`${i + 1}. ${a}<br>${b ? html`&nbsp;&nbsp;&nbsp;${b}<br>` : ''}`)}${line}<br>
    ${footer ? html`${footer}<br>` : ''}Dicetak ${tanggal(new Date().toISOString())}</div>`;
}

export function printReceipt(content) {
  let area = document.getElementById('print-area');
  if (!area) {
    area = document.createElement('div');
    area.id = 'print-area';
    document.body.appendChild(area);
  }
  area.innerHTML = String(content);
  window.print();
}
