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
};

var KOLOM_JSON = {
  kataKunci: true,
};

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
    sheet.getRange(1, 1, 1, kolom.length).setValues([kolom]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, kolom.length).setValues([kolom]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function serialisasiSel_(kolom, nilai) {
  if (nilai === null || nilai === undefined) return '';
  if (KOLOM_JSON[kolom]) return JSON.stringify(nilai);
  if (KOLOM_BOOLEAN[kolom]) return nilai ? 'true' : 'false';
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
  return String(nilai);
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

  return responJson_({ ok: false, error: 'Aksi tidak dikenal' });
}
