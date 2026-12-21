/**
 * ItoCash — Google Apps Script Web App (Tahap 2: Sinkron Google Sheets)
 *
 * Cara pasang singkat:
 * 1. Buat Google Spreadsheet baru, buka Extensions > Apps Script.
 * 2. Tempel seluruh isi berkas ini ke Code.gs.
 * 3. Di Project Settings > Script Properties, tambahkan properti TOKEN (string acak 32+ karakter).
 * 4. Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * 5. Salin URL Web App dan masukkan bersama TOKEN di menu Pengaturan ItoCash.
 *
 * Seluruh request dikirim via POST dengan Content-Type: text/plain (JSON string)
 * agar bebas preflight CORS dari GitHub Pages.
 */

var MAX_BATCH_SIZE = 500;
var MAX_PANJANG_TEKS = 500;

/** Skema kolom setiap tab Spreadsheet (satu sheet per tabel IndexedDB) */
var TABEL_KOLOM = {
  dompet: [
    'id',
    'nama',
    'jenis',
    'saldoAwal',
    'ikon',
    'warna',
    'permanen',
    'urutan',
    'createdAt',
    'updatedAt',
    'deletedAt',
  ],
  kategori: [
    'id',
    'nama',
    'jenis',
    'indukId',
    'ikon',
    'warna',
    'kataKunci',
    'urutan',
    'bawaan',
    'createdAt',
    'updatedAt',
    'deletedAt',
  ],
  transaksi: [
    'id',
    'jenis',
    'nominal',
    'tanggal',
    'waktu',
    'dompetId',
    'dompetTujuanId',
    'kategoriId',
    'catatan',
    'sumber',
    'refId',
    'transferGroupId',
    'createdAt',
    'updatedAt',
    'deletedAt',
  ],
  anggaran: ['id', 'kategoriId', 'bulan', 'batas', 'createdAt', 'updatedAt', 'deletedAt'],
  targetTabungan: [
    'id',
    'nama',
    'targetNominal',
    'terkumpul',
    'tenggat',
    'dompetId',
    'ikon',
    'warna',
    'selesai',
    'createdAt',
    'updatedAt',
    'deletedAt',
  ],
  setoranTabungan: [
    'id',
    'targetId',
    'nominal',
    'tanggal',
    'dompetId',
    'catatan',
    'createdAt',
    'updatedAt',
    'deletedAt',
  ],
  aturanInputCepat: [
    'id',
    'kataKunci',
    'nominalDefault',
    'kategoriId',
    'dompetId',
    'aktif',
    'createdAt',
    'updatedAt',
    'deletedAt',
  ],
  utang: [
    'id',
    'jenis',
    'nama',
    'nominal',
    'tanggal',
    'jatuhTempo',
    'catatan',
    'dompetId',
    'pengaruhiSaldo',
    'createdAt',
    'updatedAt',
    'deletedAt',
  ],
  pembayaranUtang: [
    'id',
    'utangId',
    'nominal',
    'tanggal',
    'catatan',
    'dompetId',
    'pengaruhiSaldo',
    'createdAt',
    'updatedAt',
    'deletedAt',
  ],
  draf: [
    'id',
    'jenis',
    'nominal',
    'biayaAdmin',
    'tanggal',
    'waktu',
    'dompetId',
    'dompetTujuanId',
    'kategoriId',
    'catatan',
    'sumber',
    'sumberBank',
    'refId',
    'mentah',
    'status',
    'createdAt',
    'updatedAt',
    'deletedAt',
  ],
  pengaturan: ['kunci', 'nilai', 'updatedAt'],
};

var KOLOM_ANGKA = {
  saldoAwal: true,
  urutan: true,
  nominal: true,
  biayaAdmin: true,
  batas: true,
  targetNominal: true,
  terkumpul: true,
  nominalDefault: true,
};

var KOLOM_BOOLEAN = {
  permanen: true,
  bawaan: true,
  selesai: true,
  aktif: true,
  pengaruhiSaldo: true,
};

var KOLOM_JSON = {
  kataKunci: true,
};

/** Kolom yang dipaksa berformat teks biasa (@) agar isi berawalan = + - @ tidak dibaca sebagai rumus */
function kolomTeks_(namaKolom) {
  return !KOLOM_ANGKA[namaKolom] && !KOLOM_BOOLEAN[namaKolom];
}

/** Menerapkan format teks pada kolom teks sebuah sheet (seluruh baris) */
function terapkanFormatTeks_(sheet, kolom) {
  for (var c = 0; c < kolom.length; c++) {
    if (kolomTeks_(kolom[c])) {
      sheet.getRange(1, c + 1, sheet.getMaxRows(), 1).setNumberFormat('@');
    }
  }
}

/** Pengaturan sensitif yang tidak boleh ikut disimpan ke Sheet */
var KUNCI_PENGATURAN_LOKAL = {
  sinkron_url: true,
  sinkron_token: true,
  sinkron_terakhir: true,
};

/** Perbandingan string waktu-konstan untuk mencegah timing attack sederhana */
function timingSafeEqual_(a, b) {
  var strA = typeof a === 'string' ? a : '';
  var strB = typeof b === 'string' ? b : '';
  var maxLen = Math.max(strA.length, strB.length);
  var diff = strA.length ^ strB.length;
  for (var i = 0; i < maxLen; i++) {
    var ca = i < strA.length ? strA.charCodeAt(i) : 0;
    var cb = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0 && strA.length > 0;
}

function responJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function cekToken_(tokenMasuk) {
  var tokenAsli = PropertiesService.getScriptProperties().getProperty('TOKEN') || '';
  return timingSafeEqual_(tokenMasuk, tokenAsli);
}

/** Memastikan sheet ada beserta header kolomnya */
function ambilAtauBuatSheet_(ss, namaTabel) {
  var kolom = TABEL_KOLOM[namaTabel];
  var sheet = ss.getSheetByName(namaTabel);
  if (!sheet) {
    sheet = ss.insertSheet(namaTabel);
    terapkanFormatTeks_(sheet, kolom);
    sheet.getRange(1, 1, 1, kolom.length).setValues([kolom]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (sheet.getLastRow() === 0) {
    terapkanFormatTeks_(sheet, kolom);
    sheet.getRange(1, 1, 1, kolom.length).setValues([kolom]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function serialisasiSel_(kolom, nilai) {
  if (nilai === null || nilai === undefined) return '';
  if (KOLOM_JSON[kolom]) return JSON.stringify(nilai);
  if (KOLOM_BOOLEAN[kolom]) return nilai ? 'true' : 'false';
  if (typeof nilai === 'string') {
    var teks = nilai.length > MAX_PANJANG_TEKS ? nilai.slice(0, MAX_PANJANG_TEKS) : nilai;
    // Lapisan kedua: kolom bukan-angka berawalan karakter rumus diberi petik pelindung
    if (!KOLOM_ANGKA[kolom] && /^[=+\-@]/.test(teks)) return "'" + teks;
    return teks;
  }
  return nilai;
}

function deserialisasiSel_(kolom, nilai) {
  if (nilai === '' || nilai === null || nilai === undefined) {
    if (kolom === 'kataKunci') return [];
    if (kolom === 'catatan' || kolom === 'mentah' || kolom === 'nilai') return '';
    return null;
  }
  if (KOLOM_JSON[kolom]) {
    try {
      return JSON.parse(String(nilai));
    } catch (err) {
      return [];
    }
  }
  if (KOLOM_BOOLEAN[kolom]) {
    return nilai === true || String(nilai).toLowerCase() === 'true';
  }
  if (KOLOM_ANGKA[kolom]) {
    var num = Number(nilai);
    return isNaN(num) ? null : Math.round(num);
  }
  if (nilai instanceof Date) {
    return nilai.toISOString();
  }
  var teksNilai = String(nilai);
  if (/^'[=+\-@]/.test(teksNilai)) return teksNilai.slice(1);
  return teksNilai;
}

function bacaSemuaBaris_(ss, namaTabel) {
  var sheet = ambilAtauBuatSheet_(ss, namaTabel);
  var kolom = TABEL_KOLOM[namaTabel];
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  var values = sheet.getRange(2, 1, lastRow - 1, kolom.length).getValues();
  var hasil = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[0]) continue;
    var obj = {};
    for (var c = 0; c < kolom.length; c++) {
      obj[kolom[c]] = deserialisasiSel_(kolom[c], row[c]);
    }
    hasil.push(obj);
  }
  return hasil;
}

/** Menggabungkan batch catatan ke satu sheet: updatedAt UTC terbaru menang */
function tulisGabungBaris_(ss, namaTabel, items) {
  if (!items || !items.length) return { ditambahkan: 0, diperbarui: 0 };

  var sheet = ambilAtauBuatSheet_(ss, namaTabel);
  var kolom = TABEL_KOLOM[namaTabel];
  var keyField = namaTabel === 'pengaturan' ? 'kunci' : 'id';

  var existingRows = bacaSemuaBaris_(ss, namaTabel);
  var indexByKey = {};
  for (var i = 0; i < existingRows.length; i++) {
    indexByKey[existingRows[i][keyField]] = i;
  }

  var ditambahkan = 0;
  var diperbarui = 0;
  var barisBaru = [];

  for (var j = 0; j < items.length; j++) {
    var item = items[j];
    if (!item || !item[keyField]) continue;
    if (namaTabel === 'pengaturan' && KUNCI_PENGATURAN_LOKAL[item.kunci]) continue;

    var key = String(item[keyField]);
    var rowArr = [];
    for (var c = 0; c < kolom.length; c++) {
      rowArr.push(serialisasiSel_(kolom[c], item[kolom[c]]));
    }

    if (indexByKey.hasOwnProperty(key)) {
      var idx = indexByKey[key];
      var lama = existingRows[idx];
      var tBaru = String(item.updatedAt || '');
      var tLama = String(lama.updatedAt || '');
      if (tBaru > tLama) {
        sheet.getRange(idx + 2, 1, 1, kolom.length).setValues([rowArr]);
        existingRows[idx] = item;
        diperbarui++;
      }
    } else {
      barisBaru.push(rowArr);
      indexByKey[key] = existingRows.length;
      existingRows.push(item);
      ditambahkan++;
    }
  }

  if (barisBaru.length > 0) {
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, barisBaru.length, kolom.length).setValues(barisBaru);
  }

  return { ditambahkan: ditambahkan, diperbarui: diperbarui };
}

/** Endpoint utama Web App (POST text/plain berisi JSON) */
function doPost(e) {
  var body;
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    body = JSON.parse(raw);
  } catch (err) {
    return responJson_({ ok: false, error: 'Permintaan tidak valid' });
  }

  if (!body || !cekToken_(body.token)) {
    return responJson_({ ok: false, error: 'Akses ditolak' });
  }

  var action = body.action;
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === 'ping') {
    return responJson_({
      ok: true,
      serverTime: new Date().toISOString(),
      versi: 1,
    });
  }

  if (action === 'pull') {
    var since = typeof body.since === 'string' ? body.since : '';
    var tabelList = Object.keys(TABEL_KOLOM);
    var data = {};

    for (var t = 0; t < tabelList.length; t++) {
      var nama = tabelList[t];
      var semua = bacaSemuaBaris_(ss, nama);
      if (since) {
        var tersaring = [];
        for (var r = 0; r < semua.length; r++) {
          if (String(semua[r].updatedAt || '') > since) {
            tersaring.push(semua[r]);
          }
        }
        data[nama] = tersaring;
      } else {
        data[nama] = semua;
      }
    }

    return responJson_({
      ok: true,
      serverTime: new Date().toISOString(),
      data: data,
    });
  }

  if (action === 'push') {
    var payload = body.data || {};
    var totalMasuk = 0;
    var namaTabelPush = Object.keys(TABEL_KOLOM);

    for (var k = 0; k < namaTabelPush.length; k++) {
      var arr = payload[namaTabelPush[k]];
      if (Array.isArray(arr)) totalMasuk += arr.length;
    }

    if (totalMasuk > MAX_BATCH_SIZE) {
      return responJson_({
        ok: false,
        error: 'Ukuran batch melebihi batas maksimal ' + MAX_BATCH_SIZE + ' catatan.',
      });
    }

    var lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) {
      return responJson_({
        ok: false,
        error: 'Server sedang sibuk memproses sinkron lain. Coba lagi sebentar.',
      });
    }

    try {
      var totalTambah = 0;
      var totalUbah = 0;
      for (var p = 0; p < namaTabelPush.length; p++) {
        var tbl = namaTabelPush[p];
        if (Array.isArray(payload[tbl]) && payload[tbl].length > 0) {
          var res = tulisGabungBaris_(ss, tbl, payload[tbl]);
          totalTambah += res.ditambahkan;
          totalUbah += res.diperbarui;
        }
      }

      return responJson_({
        ok: true,
        serverTime: new Date().toISOString(),
        ditambahkan: totalTambah,
        diperbarui: totalUbah,
      });
    } finally {
      lock.releaseLock();
    }
  }

  if (action === 'pullDraf') {
    var drafBaruDariEmail = 0;
    if (body.bacaEmailDulu === true) {
      try {
        var hasilBaca = bacaEmail();
        drafBaruDariEmail = hasilBaca && hasilBaca.ditambahkan ? hasilBaca.ditambahkan : 0;
      } catch (err) {
        return responJson_({
          ok: false,
          error:
            'Izin Gmail belum aktif atau gagal membaca email. Jalankan fungsi bacaEmail sekali di editor Apps Script.',
        });
      }
    }

    var semuaDraf = bacaSemuaBaris_(ss, 'draf');
    var filterStatus = typeof body.status === 'string' ? body.status : '';
    var daftar = [];
    for (var d = 0; d < semuaDraf.length; d++) {
      var itemDraf = semuaDraf[d];
      if (itemDraf.deletedAt) continue;
      if (filterStatus && itemDraf.status !== filterStatus) continue;
      daftar.push(itemDraf);
    }

    return responJson_({
      ok: true,
      serverTime: new Date().toISOString(),
      drafBaruDariEmail: drafBaruDariEmail,
      draf: daftar,
    });
  }

  if (action === 'tandaiDraf') {
    var targetId = body.id ? String(body.id) : '';
    var targetRefId = body.refId ? String(body.refId) : '';
    var statusBaru = body.status ? String(body.status) : '';

    if (
      statusBaru !== 'baru' &&
      statusBaru !== 'diterima' &&
      statusBaru !== 'ditolak' &&
      statusBaru !== 'gagal-parse'
    ) {
      return responJson_({ ok: false, error: 'Status draf tidak valid.' });
    }

    if (!targetId && !targetRefId) {
      return responJson_({ ok: false, error: 'ID atau refId draf wajib diisi.' });
    }

    var lockDraf = LockService.getScriptLock();
    if (!lockDraf.tryLock(25000)) {
      return responJson_({
        ok: false,
        error: 'Server sedang sibuk. Coba lagi sebentar.',
      });
    }

    try {
      var diubah = perbaruiStatusDraf_(ss, targetId, targetRefId, statusBaru);
      return responJson_({
        ok: true,
        serverTime: new Date().toISOString(),
        diperbarui: diubah,
      });
    } finally {
      lockDraf.releaseLock();
    }
  }

  return responJson_({ ok: false, error: 'Aksi tidak dikenal' });
}

/* ============================================================================
 * TAHAP 3: Pembaca Email Gmail (BPD DIY Syariah & Bank Jago)
 * Memerlukan berkas parser.js berada di proyek Apps Script yang sama.
 * ============================================================================ */

var LABEL_DIPROSES = 'ItoCash/diproses';
var QUERY_GMAIL_ITOCASH =
  'from:(mbanking@bpddiy.co.id OR noreply@jago.com) newer_than:3d -label:"ItoCash/diproses"';

/** Mengonversi ISO UTC ke tanggal (YYYY-MM-DD) dan jam (HH:mm) WIB (UTC+7) */
function utcIsoKeWib_(isoUtc) {
  var d = new Date(isoUtc);
  if (isNaN(d.getTime())) d = new Date();
  var wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  var y = wib.getUTCFullYear();
  var mo = ('0' + (wib.getUTCMonth() + 1)).slice(-2);
  var da = ('0' + wib.getUTCDate()).slice(-2);
  var hh = ('0' + wib.getUTCHours()).slice(-2);
  var mm = ('0' + wib.getUTCMinutes()).slice(-2);
  return {
    tanggal: y + '-' + mo + '-' + da,
    waktu: hh + ':' + mm,
  };
}

function petakanJenisParser_(jenisParser) {
  if (jenisParser === 'masuk') return 'pemasukan';
  if (jenisParser === 'transfer') return 'transfer';
  return 'pengeluaran';
}

function perbaruiStatusDraf_(ss, id, refId, statusBaru) {
  var sheet = ambilAtauBuatSheet_(ss, 'draf');
  var kolom = TABEL_KOLOM.draf;
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return 0;

  var idxId = kolom.indexOf('id');
  var idxRef = kolom.indexOf('refId');
  var idxStatus = kolom.indexOf('status');
  var idxUpdated = kolom.indexOf('updatedAt');

  var values = sheet.getRange(2, 1, lastRow - 1, kolom.length).getValues();
  var nowIso = new Date().toISOString();
  var jumlahDiubah = 0;

  for (var i = 0; i < values.length; i++) {
    var matchId = id && String(values[i][idxId]) === id;
    var matchRef = refId && String(values[i][idxRef]) === refId;
    if (matchId || matchRef) {
      sheet.getRange(i + 2, idxStatus + 1).setValue(statusBaru);
      sheet.getRange(i + 2, idxUpdated + 1).setValue(nowIso);
      jumlahDiubah++;
    }
  }

  return jumlahDiubah;
}

/**
 * Membaca email notifikasi transaksi dari BPD DIY Syariah & Bank Jago (maks 3 hari terakhir),
 * memparse dengan parser.js, memasangkan transfer internal, lalu menyimpan draf ke sheet "draf".
 * Email yang sudah diproses diberi label "ItoCash/diproses".
 */
function bacaEmail() {
  var label = GmailApp.getUserLabelByName(LABEL_DIPROSES);
  if (!label) {
    label = GmailApp.createLabel(LABEL_DIPROSES);
  }

  var threads = GmailApp.search(QUERY_GMAIL_ITOCASH, 0, 50);
  if (!threads || threads.length === 0) {
    return { diproses: 0, ditambahkan: 0 };
  }

  var kandidat = [];
  for (var t = 0; t < threads.length; t++) {
    var messages = threads[t].getMessages();
    for (var m = 0; m < messages.length; m++) {
      var msg = messages[m];
      var hasil = parseEmailTransaksi(
        msg.getFrom(),
        msg.getSubject(),
        msg.getPlainBody(),
        msg.getDate()
      );
      if (hasil) {
        kandidat.push(hasil);
      }
    }
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);

  var ditambahkan = 0;
  try {
    var drafLama = bacaSemuaBaris_(ss, 'draf');
    // Pasangkan dengan draf dari proses sebelumnya (keluar dan masuk bisa terbaca beda jam)
    var lintasProses = pasangkanDenganDrafLama(drafLama, kandidat);
    var nowIsoPasang = new Date().toISOString();
    var pembaruanLama = [];
    for (var u = 0; u < lintasProses.pembaruan.length; u++) {
      var pb = lintasProses.pembaruan[u];
      for (var q = 0; q < drafLama.length; q++) {
        if (drafLama[q].id === pb.id) {
          var salinan = {};
          for (var key in drafLama[q]) salinan[key] = drafLama[q][key];
          salinan.jenis = 'transfer';
          salinan.dompetId = pb.dompetId;
          salinan.dompetTujuanId = pb.dompetTujuanId;
          salinan.catatan = pb.merchant;
          salinan.mentah = pb.merchant;
          salinan.biayaAdmin = pb.biayaAdmin;
          salinan.updatedAt = nowIsoPasang;
          pembaruanLama.push(salinan);
        }
      }
    }
    if (pembaruanLama.length > 0) tulisGabungBaris_(ss, 'draf', pembaruanLama);
    var dipasangkan = pasangkanTransferInternal(lintasProses.sisa);
    var transaksiLama = bacaSemuaBaris_(ss, 'transaksi');
    var refSudahAda = {};

    for (var i = 0; i < drafLama.length; i++) {
      if (drafLama[i].refId) refSudahAda[String(drafLama[i].refId)] = true;
    }
    for (var j = 0; j < transaksiLama.length; j++) {
      if (transaksiLama[j].refId && !transaksiLama[j].deletedAt) {
        refSudahAda[String(transaksiLama[j].refId)] = true;
      }
    }

    var barisUntukSimpan = [];
    var nowIso = new Date().toISOString();

    for (var k = 0; k < dipasangkan.length; k++) {
      var item = dipasangkan[k];
      if (!item || !item.refId) continue;
      if (refSudahAda[String(item.refId)]) continue;

      var wib = utcIsoKeWib_(item.waktu);
      var dompetAsal = item.sumber === 'bpd' ? 'dompet-bpd-diy' : 'dompet-jago';

      barisUntukSimpan.push({
        id: 'draf-' + Utilities.getUuid(),
        jenis: petakanJenisParser_(item.jenis),
        nominal: item.nominal || 0,
        biayaAdmin: item.biayaAdmin || 0,
        tanggal: wib.tanggal,
        waktu: wib.waktu,
        dompetId: dompetAsal,
        dompetTujuanId: item.petunjukDompetTujuan || null,
        kategoriId: null,
        catatan: item.merchant || '',
        sumber: 'gmail',
        sumberBank: item.sumber,
        refId: item.refId,
        mentah: item.merchant || '',
        status: item.status || 'baru',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      });

      refSudahAda[String(item.refId)] = true;
    }

    if (barisUntukSimpan.length > 0) {
      var res = tulisGabungBaris_(ss, 'draf', barisUntukSimpan);
      ditambahkan = res.ditambahkan;
    }
  } finally {
    lock.releaseLock();
  }

  for (var x = 0; x < threads.length; x++) {
    threads[x].addLabel(label);
  }

  return { diproses: threads.length, ditambahkan: ditambahkan };
}

/**
 * Memasang pemicu otomatis tiap 1 jam untuk fungsi bacaEmail.
 * Aman dijalankan berulang kali (idempoten).
 */
function pasangTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'bacaEmail') {
      return { status: 'sudah-ada' };
    }
  }
  ScriptApp.newTrigger('bacaEmail').timeBased().everyHours(1).create();
  return { status: 'dipasang' };
}

/**
 * Uji cepat keamanan rumus (jalankan manual di editor Apps Script).
 * Menulis nilai berawalan = ke sheet sementara, membaca kembali, lalu menghapus sheet.
 * Hasil ada di Execution log: harus "AMAN".
 */
function ujiRumusAman() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var nama = '_uji_rumus';
  var lama = ss.getSheetByName(nama);
  if (lama) ss.deleteSheet(lama);
  var sheet = ss.insertSheet(nama);
  terapkanFormatTeks_(sheet, TABEL_KOLOM.transaksi);
  var kolomCatatan = TABEL_KOLOM.transaksi.indexOf('catatan') + 1;
  var contoh = ['=1+1', '@SUM(A1)', '-5', '+62812', '=IMPORTXML("http://x","//a")', 'biasa'];
  var hasil = [];
  for (var i = 0; i < contoh.length; i++) {
    sheet.getRange(i + 1, kolomCatatan).setValue(serialisasiSel_('catatan', contoh[i]));
  }
  var aman = true;
  for (var j = 0; j < contoh.length; j++) {
    var sel = sheet.getRange(j + 1, kolomCatatan);
    var kembali = deserialisasiSel_('catatan', sel.getValue());
    var adaRumus = sel.getFormula() !== '';
    if (kembali !== contoh[j] || adaRumus) aman = false;
    hasil.push(contoh[j] + ' => ' + kembali + (adaRumus ? ' [RUMUS!]' : ''));
  }
  ss.deleteSheet(sheet);
  Logger.log(hasil.join('\n'));
  Logger.log(aman ? 'AMAN' : 'TIDAK AMAN');
  return aman;
}
