/**
 * Pemasangan terpandu ("Pasang Otomatis").
 *
 * Satu menu menjalankan: aktivasi lisensi → setup database → akun admin → trigger,
 * lalu membuka dialog panduan deploy. Setelah sekolah men-deploy Web App, dialog
 * mendeteksi URL-nya dan menampilkan tombol "Buka aplikasi" yang langsung
 * menghubungkan aplikasi ke database ini (tanpa menyalin URL secara manual).
 */

var WEBAPP_URL_PATTERN = /^https:\/\/script\.google\.com\/(macros|a\/macros\/[A-Za-z0-9.-]+)\/s\/[A-Za-z0-9_-]+\/exec$/;
var WEBAPP_URL_PROP_ = 'WEBAPP_URL';

/**
 * Pastikan URL benar-benar Web App sekolah ini dan bisa dibuka publik (tanpa login Google).
 * Penting: ScriptApp.getService().getUrl() pada script terikat spreadsheet sering mengembalikan
 * URL deployment "HEAD" (uji coba) yang hanya bisa dibuka editor, bukan deployment buatan pengguna.
 */
function verifyWebAppUrl_(url) {
  if (!WEBAPP_URL_PATTERN.test(url || '')) return false;
  try {
    var res = UrlFetchApp.fetch(url, { method: 'get', muteHttpExceptions: true, followRedirects: true });
    if (res.getResponseCode() !== 200) return false;
    var body = JSON.parse(res.getContentText());
    return !!(body && body.ok && body.data && body.data.app === APP.NAME);
  } catch (e) {
    return false;
  }
}

/** URL Web App yang sudah terbukti bisa diakses: tersimpan dulu, lalu hasil getService(). '' bila belum ada. */
function findWebAppUrl_() {
  var props = PropertiesService.getScriptProperties();
  var saved = props.getProperty(WEBAPP_URL_PROP_) || '';
  if (saved && verifyWebAppUrl_(saved)) return saved;
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  if (url && url !== saved && verifyWebAppUrl_(url)) {
    props.setProperty(WEBAPP_URL_PROP_, url);
    return url;
  }
  return '';
}

function menuInstall() {
  var ui = SpreadsheetApp.getUi();
  // Selalu minta lisensi bila belum aktif — termasuk spreadsheet lama yang baru
  // diperbarui ke Code.gs berlisensi (setup sudah selesai sebelumnya).
  if (licensingEnabled_() && !hasActiveLicense_()) {
    if (!promptAndActivateLicense_(ui)) return;
  }
  // Penyiapan database TIDAK dijalankan di sini: waktu menunggu kotak "Kode Lisensi" ikut
  // dihitung dalam batas 6 menit per eksekusi. Dialog langsung dibuka lalu memanggil
  // installRun() sebagai eksekusi baru, sehingga password admin selalu sempat tampil.
  showInstallDialog_(null, true);
}

/** Dipanggil dari dialog pemasangan: siapkan database, akun admin pertama, dan trigger. */
function installRun() {
  if (licensingEnabled_() && !hasActiveLicense_()) {
    throw new Error('Lisensi belum aktif. Jalankan menu Pustaka Sekolah → Pasang Otomatis lagi.');
  }
  if (isSetupComplete_()) {
    // Spreadsheet lama: pastikan struktur terbaru tanpa membuat admin baru.
    setupDatabase_();
    installTriggers_();
    return { admin: null };
  }
  var result = setupDatabase_();
  installTriggers_();
  return { admin: result.admin ? { username: result.admin.username, tempPassword: result.admin.tempPassword } : null };
}

function menuInstallStatus() {
  showInstallDialog_(null);
}

/** Tautan aplikasi yang langsung menghubungkan ke Web App ini. */
function buildAppLink_(webAppUrl) {
  if (!APP.APP_URL || !WEBAPP_URL_PATTERN.test(webAppUrl || '')) return '';
  return APP.APP_URL.replace(/\/+$/, '') + '/#/hubungkan?api=' + encodeURIComponent(webAppUrl) + '&auto=1';
}

/** Dipanggil dari dialog (google.script.run). Hanya pemilik/editor spreadsheet yang bisa membuka dialog. */
function installerStatus() {
  var url = findWebAppUrl_();
  var deployed = !!url;
  return {
    setupComplete: isSetupComplete_(),
    webAppUrl: deployed ? url : '',
    appLink: deployed ? buildAppLink_(url) : '',
    appUrl: APP.APP_URL || '',
    license: licensePublicInfo_()
  };
}

/** Dipanggil dari dialog: simpan URL yang ditempel pengguna setelah dipastikan bisa diakses publik. */
function installerSaveUrl(url) {
  url = String(url || '').trim();
  if (!WEBAPP_URL_PATTERN.test(url)) {
    throw new Error('URL tidak valid. Salin URL "Aplikasi web" dari jendela Deployment (berakhiran /exec).');
  }
  if (!verifyWebAppUrl_(url)) {
    throw new Error('URL belum bisa dibuka. Pastikan "Yang memiliki akses / Who has access" = "Siapa saja / Anyone", lalu salin URL dari deployment terbaru.');
  }
  PropertiesService.getScriptProperties().setProperty(WEBAPP_URL_PROP_, url);
  return { webAppUrl: url, appLink: buildAppLink_(url) };
}

function htmlEscape_(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function showInstallDialog_(admin, run) {
  var html = HtmlService.createHtmlOutput(installDialogHtml_(admin, ScriptApp.getScriptId(), run))
    .setWidth(560).setHeight(admin || run ? 640 : 560);
  SpreadsheetApp.getUi().showModalDialog(html, 'Pasang ' + APP.NAME);
}

function installDialogHtml_(admin, scriptId, run) {
  var editorUrl = 'https://script.google.com/home/projects/' + encodeURIComponent(scriptId) + '/edit';
  var adminBox = admin
    ? '<div class="box ok"><b>✓ Database & akun admin siap.</b> Catat sekarang — password hanya tampil sekali:' +
      '<table><tr><td>Username</td><td><code>' + htmlEscape_(admin.username) + '</code></td></tr>' +
      '<tr><td>Password sementara</td><td><code class="big">' + htmlEscape_(admin.tempPassword) + '</code></td></tr></table></div>'
    : '<div class="box ok"><b>✓ Database sudah terpasang.</b> Lupa password admin? Gunakan menu "Reset Password Admin".</div>';

  return '<!doctype html><html><head><base target="_blank"><style>' +
    'body{font:13px/1.5 system-ui,"Segoe UI",Roboto,sans-serif;color:#111c2e;margin:0;padding:4px 6px}' +
    'h3{font-size:14px;margin:14px 0 6px}.box{border:1px solid #d9dee7;border-radius:6px;padding:10px 12px;margin-bottom:10px}' +
    '.ok{background:#dcf3ef;border-color:#a9e0d5}.warn{background:#fdefd3;border-color:#f3d89a}' +
    'table{margin-top:6px}td{padding:2px 10px 2px 0}code{font:600 13px ui-monospace,Consolas,monospace}.big{font-size:16px;letter-spacing:.05em}' +
    'ol{margin:4px 0;padding-left:20px}li{margin-bottom:3px}' +
    '.btn{display:inline-block;background:#1e4fd8;color:#fff;border:0;border-radius:5px;padding:9px 14px;font-weight:600;font-size:13px;text-decoration:none;cursor:pointer}' +
    '.btn.s{background:#fff;color:#111c2e;border:1px solid #d9dee7}.btn.t{background:#0e9384}' +
    'input{width:100%;box-sizing:border-box;border:1px solid #d9dee7;border-radius:5px;padding:8px;font:inherit;margin:6px 0}' +
    '.muted{color:#5b6576}#done,#paste{display:none}' +
    '</style></head><body>' +
    (run ? '<div id="adm" class="box warn"><b>⏳ Menyiapkan database, akun admin, dan jadwal otomatis…</b><br>' +
      'Sekitar 30–60 detik. Jangan tutup jendela ini.</div><div id="next" style="display:none">' : adminBox) +
    '<h3>Langkah terakhir: aktifkan sebagai Web App (±1 menit)</h3>' +
    '<p style="margin:0 0 6px"><a class="btn s" href="' + htmlEscape_(editorUrl) + '">Buka editor Apps Script ↗</a></p>' +
    '<ol><li>Klik tombol biru <b>Deploy</b> (kanan atas) → <b>New deployment</b>.</li>' +
    '<li>Klik ikon roda ⚙ → pilih <b>Web app</b>.</li>' +
    '<li>Execute as: <b>Me</b> · Who has access: <b>Anyone</b>.</li>' +
    '<li>Klik <b>Deploy</b>, izinkan akses bila diminta, lalu kembali ke jendela ini.</li></ol>' +
    '<p><button class="btn" onclick="cek()">Saya sudah deploy — cek sekarang</button> <span id="msg" class="muted"></span></p>' +
    (run ? '</div>' : '') +
    '<div id="done" class="box ok"><b>✓ Web App aktif.</b><p style="margin:6px 0"><a id="open" class="btn t" href="#">Buka aplikasi &amp; login →</a></p>' +
    '<div class="muted">Simpan tautan ini atau bagikan ke petugas lain:</div><input id="link" readonly onclick="this.select()"></div>' +
    '<div id="paste" class="box warn"><b>Tempel URL Web App.</b> Di jendela Deployment, klik <b>Salin</b> di bawah URL <b>Aplikasi web</b> ' +
    '(berakhiran <code>/exec</code>), lalu tempel di sini. Bisa juga dari <b>Terapkan → Kelola deployment</b>.' +
    '<input id="url" placeholder="https://script.google.com/macros/s/…/exec"><button class="btn" id="tpl" onclick="tempel()">Periksa &amp; lanjut</button><div id="pmsg" class="muted"></div></div>' +
    '<script>' +
    'function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}' +
    'function siap(r){var b=document.getElementById("adm");b.className="box ok";b.innerHTML=r.admin?' +
    '"<b>✓ Database &amp; akun admin siap.</b> Catat sekarang — password hanya tampil sekali:<table><tr><td>Username</td><td><code>"+esc(r.admin.username)+"</code></td></tr>' +
    '<tr><td>Password sementara</td><td><code class=big>"+esc(r.admin.tempPassword)+"</code></td></tr></table>"' +
    ':"<b>✓ Database sudah terpasang.</b> Lupa password admin? Gunakan menu <b>Reset Password Admin</b>.";document.getElementById("next").style.display="block";}' +
    'function gagal(e){var b=document.getElementById("adm");b.innerHTML="<b>Pemasangan belum selesai:</b> "+esc(e.message)+' +
    '"<p><button class=btn onclick=jalan()>Coba lagi</button></p>";}' +
    'function jalan(){var b=document.getElementById("adm");b.className="box warn";b.innerHTML="<b>⏳ Menyiapkan database, akun admin, dan jadwal otomatis…</b><br>Sekitar 30–60 detik. Jangan tutup jendela ini.";' +
    'google.script.run.withSuccessHandler(siap).withFailureHandler(gagal).installRun();}' +
    (run ? 'jalan();' : '') +
    'var APP_URL=' + JSON.stringify(APP.APP_URL || '') + ';' +
    'var RE=' + WEBAPP_URL_PATTERN.toString() + ';' +
    'function link(u){return APP_URL?APP_URL.replace(/\\/+$/,"")+"/#/hubungkan?api="+encodeURIComponent(u)+"&auto=1":"";}' +
    'function tampil(u){var l=link(u);document.getElementById("paste").style.display="none";document.getElementById("done").style.display="block";' +
    'var o=document.getElementById("open");if(l){o.href=l;document.getElementById("link").value=l;}else{o.style.display="none";document.getElementById("link").value=u;}}' +
    'function cek(){document.getElementById("msg").textContent="Memeriksa…";google.script.run.withSuccessHandler(function(s){document.getElementById("msg").textContent="";' +
    'if(s.webAppUrl){tampil(s.webAppUrl);}else{document.getElementById("paste").style.display="block";}}).withFailureHandler(function(e){document.getElementById("msg").textContent=e.message;}).installerStatus();}' +
    'function tempel(){var u=document.getElementById("url").value.trim(),m=document.getElementById("pmsg"),b=document.getElementById("tpl");' +
    'if(!RE.test(u)){m.textContent="URL tidak valid. Gunakan URL Aplikasi web yang berakhiran /exec.";return;}' +
    'b.disabled=true;m.textContent="Memeriksa URL…";google.script.run.withSuccessHandler(function(s){b.disabled=false;m.textContent="";tampil(s.webAppUrl);})' +
    '.withFailureHandler(function(e){b.disabled=false;m.textContent=e.message;}).installerSaveUrl(u);}' +
    '</script></body></html>';
}
