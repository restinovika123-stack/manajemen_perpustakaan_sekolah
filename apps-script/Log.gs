/** Jejak aktivitas (LOG_AKTIVITAS). Jangan pernah mencatat password atau token mentah. */

function logActivity_(ctx, aksi, entitas, entitasId, ringkasan, data) {
  try {
    var user = ctx && ctx.user ? ctx.user : null;
    Table_('LOG_AKTIVITAS').insert({
      logId: newId_('LOG'),
      waktu: nowIso_(),
      userId: user ? user.userId : (ctx && ctx.systemActor) || 'sistem',
      username: user ? user.username : (ctx && ctx.systemActor) || 'sistem',
      aksi: aksi,
      entitas: entitas || '',
      entitasId: entitasId || '',
      ringkasan: ringkasan || '',
      data: data ? sanitizeForLog_(data) : ''
    });
  } catch (e) {
    // Kegagalan log tidak boleh menggagalkan transaksi utama, tetapi harus terlihat di log eksekusi.
    console.error('Gagal menulis LOG_AKTIVITAS: ' + e.message);
  }
}
