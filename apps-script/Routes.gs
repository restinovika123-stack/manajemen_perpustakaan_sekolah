/**
 * Daftar aksi API backend SEKOLAH.
 * Dibangun lewat fungsi (bukan variabel global) karena urutan pemuatan file .gs
 * tidak dijamin: handler di file lain mungkin belum terdefinisi saat file ini dimuat.
 */
function getRoutes_() {
  var routes = {
    'system.info': { handler: systemInfo_, public: true },
    'system.updateInfo': { handler: systemUpdateInfo_, roles: [ROLES.ADMIN] },

    'auth.login': { handler: authLogin_, public: true, lock: true },
    'auth.logout': { handler: authLogout_, lock: true, allowWhenPasswordChangeRequired: true },
    'auth.logoutAll': { handler: authLogoutAll_, lock: true },
    'auth.me': { handler: authMe_, allowWhenPasswordChangeRequired: true },
    'auth.changePassword': { handler: authChangePassword_, lock: true, allowWhenPasswordChangeRequired: true },

    'settings.get': { handler: settingsGet_ },
    'settings.update': { handler: settingsUpdate_, lock: true, idempotent: true },

    'users.list': { handler: usersList_, roles: [ROLES.ADMIN] },
    'users.create': { handler: usersCreate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'users.update': { handler: usersUpdate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'users.resetPassword': { handler: usersResetPassword_, roles: [ROLES.ADMIN], lock: true, idempotent: true },

    // ---- Tahap 1A: data master ----
    'dashboard.summary': { handler: dashboardSummary_ },
    'master.options': { handler: masterOptions_ },

    'kategori.list': { handler: kategoriList_ },
    'kategori.create': { handler: kategoriCreate_, lock: true, idempotent: true },
    'kategori.update': { handler: kategoriUpdate_, lock: true, idempotent: true },
    'jenisKoleksi.list': { handler: jenisList_ },
    'jenisKoleksi.create': { handler: jenisCreate_, lock: true, idempotent: true },
    'jenisKoleksi.update': { handler: jenisUpdate_, lock: true, idempotent: true },

    'tahun.list': { handler: tahunList_ },
    'tahun.create': { handler: tahunCreate_, lock: true, idempotent: true },
    'tahun.update': { handler: tahunUpdate_, lock: true, idempotent: true },
    'tahun.setActive': { handler: tahunSetActive_, lock: true, idempotent: true },
    'kelas.list': { handler: kelasList_ },
    'kelas.create': { handler: kelasCreate_, lock: true, idempotent: true },
    'kelas.update': { handler: kelasUpdate_, lock: true, idempotent: true },

    'books.list': { handler: booksList_ },
    'books.get': { handler: booksGet_ },
    'books.create': { handler: booksCreate_, lock: true, idempotent: true },
    'books.update': { handler: booksUpdate_, lock: true, idempotent: true },
    'books.setStatus': { handler: booksSetStatus_, lock: true, idempotent: true },
    'copies.list': { handler: copiesList_ },
    'copies.create': { handler: copiesCreate_, lock: true, idempotent: true },
    'copies.update': { handler: copiesUpdate_, lock: true, idempotent: true },

    'members.list': { handler: membersList_ },
    'members.create': { handler: membersCreate_, lock: true, idempotent: true },
    'members.update': { handler: membersUpdate_, lock: true, idempotent: true },

    // ---- Tahap 1B: sirkulasi ----
    'holidays.list': { handler: holidaysList_ },
    'holidays.create': { handler: holidaysCreate_, lock: true, idempotent: true },
    'holidays.delete': { handler: holidaysDelete_, lock: true, idempotent: true },
    'holidays.importFixed': { handler: holidaysImportFixed_, lock: true, idempotent: true },
    'loans.checkMember': { handler: loansCheckMember_ },
    'copies.lookup': { handler: copiesLookup_ },
    'loans.create': { handler: loansCreate_, lock: true, idempotent: true },
    'loans.list': { handler: loansList_ },
    'loans.get': { handler: loansGet_ },
    'loans.cancel': { handler: loansCancel_, lock: true, idempotent: true },
    'loans.renew': { handler: loansRenew_, lock: true, idempotent: true },
    'returns.lookup': { handler: returnsLookup_ },
    'returns.process': { handler: returnsProcess_, lock: true, idempotent: true },
    'overdue.list': { handler: overdueList_ },
    'fines.list': { handler: finesList_ },
    'fines.settle': { handler: finesSettle_, lock: true, idempotent: true },

    // ---- Tahap 1C: layanan ----
    'visits.create': { handler: visitsCreate_, lock: true, idempotent: true },
    'visits.createClass': { handler: visitsCreateClass_, lock: true, idempotent: true },
    'visits.today': { handler: visitsToday_ },
    'visits.delete': { handler: visitsDelete_, lock: true, idempotent: true },
    'visits.recap': { handler: withClosingNotice_(visitsRecap_) },
    'guests.create': { handler: guestsCreate_, lock: true, idempotent: true },
    'guests.list': { handler: guestsList_ },
    'inLibraryUse.create': { handler: inLibraryUseCreate_, lock: true, idempotent: true },
    'inLibraryUse.list': { handler: inLibraryUseList_ },

    // ---- Tahap 1D: pelengkap P1 ----
    'textbooks.prepare': { handler: textbooksPrepare_ },
    'textbooks.distribute': { handler: textbooksDistribute_, lock: true, idempotent: true },
    'textbooks.list': { handler: textbooksList_ },
    'textbooks.get': { handler: textbooksGet_ },
    'textbooks.collect': { handler: textbooksCollect_, lock: true, idempotent: true },
    'classLoans.create': { handler: classLoansCreate_, lock: true, idempotent: true },
    'classLoans.list': { handler: classLoansList_ },
    'classLoans.get': { handler: classLoansGet_ },
    'classLoans.return': { handler: classLoansReturn_, lock: true, idempotent: true },
    'clearance.check': { handler: clearanceCheck_ },
    'clearance.checkBulk': { handler: clearanceCheckBulk_ },
    'clearance.issue': { handler: clearanceIssue_, lock: true, idempotent: true },
    'clearance.list': { handler: clearanceList_ },
    'members.import': { handler: membersImport_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'labels.data': { handler: labelsData_ },

    // ---- Tahap 2A: usulan, pengadaan, penerimaan ----
    'proposals.list': { handler: proposalsList_ },
    'proposals.create': { handler: proposalsCreate_, lock: true, idempotent: true },
    'proposals.update': { handler: proposalsUpdate_, lock: true, idempotent: true },
    'proposals.setStatus': { handler: proposalsSetStatus_, lock: true, idempotent: true },
    'procurements.list': { handler: procurementsList_ },
    'procurements.get': { handler: procurementsGet_ },
    'procurements.create': { handler: procurementsCreate_, lock: true, idempotent: true },
    'procurements.cancel': { handler: procurementsCancel_, lock: true, idempotent: true },
    'receipts.create': { handler: receiptsCreate_, lock: true, idempotent: true },
    'receipts.list': { handler: receiptsList_ },

    // ---- Tahap 2B: inventaris ----
    'opname.create': { handler: opnameCreate_, lock: true, idempotent: true },
    'opname.list': { handler: opnameList_ },
    'opname.get': { handler: opnameGet_ },
    'opname.scan': { handler: opnameScan_, lock: true },
    'opname.mark': { handler: opnameMark_, lock: true, idempotent: true },
    'opname.finish': { handler: opnameFinish_, lock: true, idempotent: true },
    'opname.adjust': { handler: opnameAdjust_, lock: true, idempotent: true },
    'conditions.history': { handler: conditionsHistory_ },
    'maintenance.list': { handler: maintenanceList_ },
    'maintenance.create': { handler: maintenanceCreate_, lock: true, idempotent: true },
    'maintenance.complete': { handler: maintenanceComplete_, lock: true, idempotent: true },
    'losses.list': { handler: lossesList_ },
    'losses.create': { handler: lossesCreate_, lock: true, idempotent: true },
    'losses.settle': { handler: lossesSettle_, lock: true, idempotent: true },
    'deletions.candidates': { handler: deletionsCandidates_ },
    'deletions.list': { handler: deletionsList_ },
    'deletions.propose': { handler: deletionsPropose_, lock: true, idempotent: true },
    'deletions.decide': { handler: deletionsDecide_, roles: [ROLES.ADMIN], lock: true, idempotent: true },

    // ---- Tahap 2C: berseri & laporan ----
    'serials.list': { handler: serialsList_ },
    'serials.create': { handler: serialsCreate_, lock: true, idempotent: true },
    'serials.update': { handler: serialsUpdate_, lock: true, idempotent: true },
    'serials.issues': { handler: serialsIssues_ },
    'serials.receive': { handler: serialsReceive_, lock: true, idempotent: true },
    'serials.missing': { handler: serialsMissing_, lock: true, idempotent: true },
    'reports.inventory': { handler: reportsInventory_ },
    'reports.service': { handler: withClosingNotice_(reportsService_) },

    // ---- Tahap 3: administrasi (modul CRUD dibuat oleh adminRoutes_) ----
    'docs.list': { handler: docsList_ },
    'docs.upload': { handler: docsUpload_, lock: true, idempotent: true },
    'docs.file': { handler: docsFile_ },
    'docs.delete': { handler: docsDelete_, lock: true, idempotent: true },
    'journal.suggest': { handler: journalSuggest_ },
    'journal.recap': { handler: journalRecap_ },
    'rankings.get': { handler: withClosingNotice_(rankingsGet_) },

    // ---- Tahap 4: laporan, standar, akreditasi, arsip, backup ----
    'reports.activities': { handler: reportsActivities_ },
    'reports.management': { handler: reportsManagement_ },
    'reports.periodic': { handler: withClosingNotice_(reportsPeriodic_) },
    'reports.iplm': { handler: withClosingNotice_(reportsIplm_) },
    'standards.check': { handler: standardsCheck_ },
    'standards.seed': { handler: standardsSeed_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'accreditation.summary': { handler: accreditationSummary_ },
    'accreditation.seed': { handler: accreditationSeed_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'archive.next': { handler: archiveNext_ },
    'archive.list': { handler: archiveList_ },
    'archive.get': { handler: archiveGet_ },
    'archive.create': { handler: archiveCreate_, lock: true, idempotent: true },
    'archive.delete': { handler: archiveDelete_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'backup.list': { handler: backupList_, roles: [ROLES.ADMIN] },
    'backup.create': { handler: backupCreate_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'backup.verify': { handler: backupVerify_, roles: [ROLES.ADMIN], lock: true },
    'backup.restore': { handler: backupRestore_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'backup.delete': { handler: backupDelete_, roles: [ROLES.ADMIN], lock: true, idempotent: true },
    'backup.schedule': { handler: backupSchedule_, roles: [ROLES.ADMIN], lock: true },
    'closing.list': { handler: closingList_, roles: [ROLES.ADMIN] },
    'closing.preview': { handler: closingPreview_, roles: [ROLES.ADMIN] },
    'closing.run': { handler: closingRun_, roles: [ROLES.ADMIN], lock: true, idempotent: true }
  };
  var admin = adminRoutes_();
  Object.keys(admin).forEach(function (k) { routes[k] = admin[k]; });
  return routes;
}

/** Pemeriksaan sebelum setiap aksi: lisensi harus aktif (kecuali system.info). */
function beforeRoute_(action, route) {
  if (action === 'system.info') return;
  licenseGuard_();
}

/** Info publik untuk layar "Hubungkan Sekolah". Tidak memuat data pribadi. */
/** Data untuk halaman Pembaruan Aplikasi (khusus admin): versi server + tautan editor Apps Script sekolah. */
function systemUpdateInfo_() {
  var scriptId = '';
  var ssUrl = '';
  try { scriptId = ScriptApp.getScriptId(); } catch (e) { scriptId = ''; }
  try { ssUrl = SpreadsheetApp.getActiveSpreadsheet().getUrl(); } catch (e) { ssUrl = ''; }
  return {
    version: APP.VERSION, apiVersion: APP.API_VERSION, schemaVersion: APP.SCHEMA_VERSION,
    editorUrl: scriptId ? 'https://script.google.com/d/' + scriptId + '/edit' : '',
    spreadsheetUrl: ssUrl
  };
}

function systemInfo_() {
  var info = {
    app: APP.NAME,
    kind: 'sekolah',
    version: APP.VERSION,
    apiVersion: APP.API_VERSION,
    setupComplete: isSetupComplete_(),
    namaSekolah: '',
    namaPerpustakaan: '',
    jenjang: '',
    license: licensePublicInfo_()
  };
  if (info.setupComplete) {
    var s = readSettings_();
    info.namaSekolah = s.namaSekolah;
    info.namaPerpustakaan = s.namaPerpustakaan;
    info.jenjang = s.jenjang;
  }
  return info;
}
