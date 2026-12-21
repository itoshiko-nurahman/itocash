/**
 * ItoCash — Parser Email Transaksi Gmail (Tahap 3)
 *
 * Berkas murni tanpa dependensi eksternal, dipakai bersama oleh:
 * 1. Google Apps Script (Code.gs) saat membaca email masuk.
 * 2. Pengujian otomatis Vitest di repositori aplikasi.
 *
 * Hanya membaca dua pengirim:
 * - mbanking@bpddiy.co.id (BPD DIY Syariah)
 * - noreply@jago.com (Bank Jago)
 *
 * Aturan privasi: tidak pernah menyimpan nomor rekening, nomor kartu/PAN,
 * nama pemilik rekening, maupun isi email mentah.
 */

var PENGIRIM_BPD = 'mbanking@bpddiy.co.id';
var PENGIRIM_JAGO = 'noreply@jago.com';

var KATA_PROMO = [
  'promo',
  'cashback',
  'diskon',
  'voucher',
  'hadiah',
  'undian',
  'nikmati',
  'penawaran',
  'khusus untukmu',
  'jangan lewatkan',
  'bunga spesial',
];

/** Kata yang menandakan sebuah email kemungkinan transaksi (untuk menangkap pola subjek yang meleset) */
var KATA_TRANSAKSI = ['transaksi', 'pembayaran', 'membayar', 'transfer', 'top up', 'top-up', 'menerima', 'dana masuk'];

var BULAN_ID = {
  jan: 0,
  januari: 0,
  feb: 1,
  februari: 1,
  mar: 2,
  maret: 2,
  apr: 3,
  april: 3,
  mei: 4,
  may: 4,
  jun: 5,
  juni: 5,
  jul: 6,
  juli: 6,
  agu: 7,
  agustus: 7,
  aug: 7,
  sep: 8,
  september: 8,
  okt: 9,
  oktober: 9,
  oct: 9,
  nov: 10,
  november: 10,
  des: 11,
  desember: 11,
  dec: 11,
};

/**
 * Membersihkan teks merchant/keterangan dari data sensitif (nomor rekening,
 * nomor kartu/VA >= 8 digit, alamat email, dan label pemilik rekening).
 */
function bersihkanTeksPrivasi(teks) {
  if (!teks) return '';
  var hasil = String(teks);
  hasil = hasil.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '');
  hasil = hasil.replace(/(?:no\.?\s*rek(?:ening)?|rekening|account|kartu|pan)\s*[:#-]?\s*[\d\s*xX-]{4,}/gi, '');
  hasil = hasil.replace(/(?:a\/n|atas\s+nama|pemilik)\s*[:.-]?\s*[^\n,;]+/gi, '');
  hasil = hasil.replace(/(?:\d[\s.-]*){8,}/g, '');
  hasil = hasil.replace(/(?:\*{2,}[\d*]{2,}|x{2,}[\dxX]{2,})/gi, '');
  hasil = hasil.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  hasil = hasil.replace(/^[\s:,\-\/=+@]+|[\s:,\-\/]+$/g, '');
  if (hasil.length > 80) {
    hasil = hasil.slice(0, 80).trim();
  }
  return hasil;
}

/**
 * Mengurai nominal Rupiah menjadi bilangan bulat positif.
 * Mendukung format: "Rp 15.000", "Rp15.000,00", "IDR 1.500.000.00", "25,000".
 */
function parseNominalRupiah(teks) {
  if (teks === null || teks === undefined) return null;
  var raw = String(teks).trim();
  if (!raw) return null;

  var match = raw.match(/(?:rp\.?|idr)?\s*([\d.,]+)/i);
  if (!match) return null;
  var angka = match[1].trim();
  if (!angka) return null;

  if (/,\d{2}$/.test(angka)) {
    angka = angka.replace(/,\d{2}$/, '');
  } else if (/\.\d{2}$/.test(angka) && !/^\d{1,3}\.\d{3}$/.test(angka)) {
    angka = angka.replace(/\.\d{2}$/, '');
  }

  var bersih = angka.replace(/[.,]/g, '');
  if (!/^\d+$/.test(bersih)) return null;

  var nilai = parseInt(bersih, 10);
  if (isNaN(nilai) || nilai < 0) return null;
  return nilai;
}

/** Hash deterministik sederhana (FNV-1a 32-bit hex) untuk fallback refId */
function buatHashRef_(teks) {
  var hash = 2166136261;
  var str = String(teks || '');
  for (var i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return ('00000000' + (hash >>> 0).toString(16)).slice(-8);
}

/** Konversi waktu WIB (UTC+7) ke string ISO UTC. */
function parseWaktuKeUtc_(teks, fallbackIso) {
  if (teks) {
    var str = String(teks).trim();

    var m1 = str.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})[\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m1) {
      var d1 = parseInt(m1[1], 10);
      var mo1 = parseInt(m1[2], 10) - 1;
      var y1 = parseInt(m1[3], 10);
      var h1 = parseInt(m1[4], 10);
      var mi1 = parseInt(m1[5], 10);
      var s1 = m1[6] ? parseInt(m1[6], 10) : 0;
      var utcMs1 = Date.UTC(y1, mo1, d1, h1 - 7, mi1, s1);
      if (!isNaN(utcMs1)) return new Date(utcMs1).toISOString();
    }

    var m2 = str.match(/(\d{4})-(\d{1,2})-(\d{1,2})[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m2) {
      var y2 = parseInt(m2[1], 10);
      var mo2 = parseInt(m2[2], 10) - 1;
      var d2 = parseInt(m2[3], 10);
      var h2 = parseInt(m2[4], 10);
      var mi2 = parseInt(m2[5], 10);
      var s2 = m2[6] ? parseInt(m2[6], 10) : 0;
      var utcMs2 = Date.UTC(y2, mo2, d2, h2 - 7, mi2, s2);
      if (!isNaN(utcMs2)) return new Date(utcMs2).toISOString();
    }

    var m3 = str.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})[\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m3) {
      var bulanKey = m3[2].toLowerCase();
      if (BULAN_ID.hasOwnProperty(bulanKey)) {
        var d3 = parseInt(m3[1], 10);
        var mo3 = BULAN_ID[bulanKey];
        var y3 = parseInt(m3[3], 10);
        var h3 = parseInt(m3[4], 10);
        var mi3 = parseInt(m3[5], 10);
        var s3 = m3[6] ? parseInt(m3[6], 10) : 0;
        var utcMs3 = Date.UTC(y3, mo3, d3, h3 - 7, mi3, s3);
        if (!isNaN(utcMs3)) return new Date(utcMs3).toISOString();
      }
    }
  }

  if (fallbackIso) {
    var dFallback = new Date(fallbackIso);
    if (!isNaN(dFallback.getTime())) return dFallback.toISOString();
  }
  return new Date().toISOString();
}

function ekstrakEmailPengirim_(fromHeader) {
  var str = String(fromHeader || '').toLowerCase();
  var match = str.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/);
  return match ? match[0] : str.trim();
}

function mengandungKataPromo_(subjekKecil) {
  for (var i = 0; i < KATA_PROMO.length; i++) {
    var pola = new RegExp('(^|[^a-z0-9])' + KATA_PROMO[i] + '([^a-z0-9]|$)');
    if (pola.test(subjekKecil)) return true;
  }
  return false;
}

function mengandungKataTransaksi_(subjekKecil) {
  for (var i = 0; i < KATA_TRANSAKSI.length; i++) {
    if (subjekKecil.indexOf(KATA_TRANSAKSI[i]) !== -1) return true;
  }
  return false;
}

function cariBarisNilai_(body, polaDaftar) {
  for (var i = 0; i < polaDaftar.length; i++) {
    var match = body.match(polaDaftar[i]);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return '';
}

function deteksiEwalletTujuan_(teks) {
  var kecil = String(teks || '').toLowerCase();
  if (kecil.indexOf('go-pay') !== -1 || kecil.indexOf('gopay') !== -1) return 'dompet-gopay';
  if (kecil.indexOf('shopeepay') !== -1 || kecil.indexOf('shopee pay') !== -1) return 'dompet-shopeepay';
  if (/\bdana\b/.test(kecil)) return 'dompet-dana';
  return null;
}

function buatGagalParse_(sumber, subjek, waktuUtc) {
  var subjekBersih = bersihkanTeksPrivasi(subjek) || 'Email transaksi tidak dikenali';
  return {
    sumber: sumber,
    jenis: 'keluar',
    nominal: 0,
    biayaAdmin: 0,
    merchant: subjekBersih,
    waktu: waktuUtc,
    refId: sumber + '-gagal-' + buatHashRef_(sumber + '|' + subjekBersih + '|' + waktuUtc),
    petunjukDompetTujuan: null,
    status: 'gagal-parse',
  };
}

/** Parser khusus email dari mbanking@bpddiy.co.id */
function parseEmailBpd_(subjek, body, tanggalEmail) {
  var sKecil = subjek.toLowerCase();
  if (mengandungKataPromo_(sKecil)) return null;

  var isQrpay = sKecil.indexOf('qrpay') !== -1;
  var isTopup =
    sKecil.indexOf('pembelian dana') !== -1 ||
    sKecil.indexOf('pembelian go-pay') !== -1 ||
    sKecil.indexOf('pembelian gopay') !== -1 ||
    sKecil.indexOf('top up go-pay') !== -1 ||
    sKecil.indexOf('top up gopay') !== -1 ||
    sKecil.indexOf('top up dana') !== -1 ||
    sKecil.indexOf('top up shopeepay') !== -1;
  var isTransfer =
    sKecil.indexOf('transfer bpd diy') !== -1 ||
    sKecil.indexOf('transfer bi fast') !== -1 ||
    sKecil.indexOf('transfer bi-fast') !== -1 ||
    sKecil.indexOf('notifikasi transfer') !== -1;

  if (!isQrpay && !isTopup && !isTransfer) {
    if (mengandungKataTransaksi_(sKecil)) {
      return buatGagalParse_('bpd', subjek, parseWaktuKeUtc_('', tanggalEmail));
    }
    return null;
  }

  var teksWaktu = cariBarisNilai_(body, [
    /(?:waktu|tanggal(?:\s*&\s*waktu)?)\s*[:]\s*([^\r\n]+)/i,
  ]);
  var waktuUtc = parseWaktuKeUtc_(teksWaktu, tanggalEmail);

  var refMentah = cariBarisNilai_(body, [
    /(?:no\.?\s*resi|no\.?\s*referensi|nomor\s+referensi|no\.?\s*ref)\s*[:]\s*([A-Za-z0-9._-]+)/i,
  ]);

  if (isQrpay) {
    var merchantRaw = cariBarisNilai_(body, [
      /(?:nama\s+merchant|merchant)\s*[:]\s*([^\r\n]+)/i,
    ]);
    var nominalDasar = parseNominalRupiah(
      cariBarisNilai_(body, [/(?:^|\n)\s*nominal\s*[:]\s*([^\r\n]+)/i])
    );
    var tip = parseNominalRupiah(
      cariBarisNilai_(body, [/(?:^|\n)\s*tip\s*[:]\s*([^\r\n]+)/i])
    );
    var jumlahBayar = parseNominalRupiah(
      cariBarisNilai_(body, [/(?:jumlah\s+bayar|total\s+bayar|total)\s*[:]\s*([^\r\n]+)/i])
    );

    var nominalAkhir = 0;
    if (jumlahBayar && jumlahBayar > 0) {
      nominalAkhir = jumlahBayar;
      if (nominalDasar && tip && nominalDasar + tip > jumlahBayar) {
        nominalAkhir = nominalDasar + tip;
      }
    } else if (nominalDasar && nominalDasar > 0) {
      nominalAkhir = nominalDasar + (tip || 0);
    }

    if (!nominalAkhir || nominalAkhir <= 0) {
      return buatGagalParse_('bpd', subjek, waktuUtc);
    }

    var merchantQr = bersihkanTeksPrivasi(merchantRaw) || 'Pembayaran QRIS BPD DIY';
    var refQr = refMentah
      ? 'bpd-' + refMentah
      : 'bpd-' + buatHashRef_('bpd|keluar|' + nominalAkhir + '|' + waktuUtc);

    return {
      sumber: 'bpd',
      jenis: 'keluar',
      nominal: nominalAkhir,
      biayaAdmin: 0,
      merchant: merchantQr,
      waktu: waktuUtc,
      refId: refQr,
      petunjukDompetTujuan: null,
      status: 'baru',
    };
  }

  if (isTopup) {
    var ewalletTujuan = deteksiEwalletTujuan_(subjek + ' ' + body);
    var nominalTopup = parseNominalRupiah(
      cariBarisNilai_(body, [
        /(?:^|\n)\s*(?:nominal|jumlah(?:\s+top\s*up)?|harga)\s*[:]\s*([^\r\n]+)/i,
        /(?:^|\n)\s*(?:total(?:\s+bayar)?)\s*[:]\s*([^\r\n]+)/i,
      ])
    );
    var adminTopup =
      parseNominalRupiah(
        cariBarisNilai_(body, [/(?:^|\n)\s*(?:biaya\s+admin|admin)\s*[:]\s*([^\r\n]+)/i])
      ) || 0;

    if (!nominalTopup || nominalTopup <= 0) {
      return buatGagalParse_('bpd', subjek, waktuUtc);
    }

    var labelTujuan =
      ewalletTujuan === 'dompet-dana'
        ? 'Top Up DANA'
        : ewalletTujuan === 'dompet-gopay'
          ? 'Top Up GO-PAY'
          : ewalletTujuan === 'dompet-shopeepay'
            ? 'Top Up ShopeePay'
            : 'Top Up e-Wallet';

    var refTopup = refMentah
      ? 'bpd-' + refMentah
      : 'bpd-' + buatHashRef_('bpd|transfer|' + nominalTopup + '|' + waktuUtc);

    return {
      sumber: 'bpd',
      jenis: 'transfer',
      nominal: nominalTopup,
      biayaAdmin: adminTopup,
      merchant: labelTujuan,
      waktu: waktuUtc,
      refId: refTopup,
      petunjukDompetTujuan: ewalletTujuan,
      status: 'baru',
    };
  }

  // Transfer BPD DIY / Transfer BI Fast
  var nominalTrf = parseNominalRupiah(
    cariBarisNilai_(body, [
      /(?:^|\n)\s*(?:jumlah(?:\s+transfer)?|nominal)\s*[:]\s*([^\r\n]+)/i,
    ])
  );
  var adminTrf =
    parseNominalRupiah(
      cariBarisNilai_(body, [/(?:^|\n)\s*(?:biaya\s+admin|biaya\s+transfer|biaya)\s*[:]\s*([^\r\n]+)/i])
    ) || 0;
  var ketRaw = cariBarisNilai_(body, [
    /(?:^|\n)\s*(?:keterangan|berita|catatan)\s*[:]\s*([^\r\n]+)/i,
  ]);
  var bankTujuanRaw = cariBarisNilai_(body, [
    /(?:^|\n)\s*(?:bank\s+tujuan|tujuan)\s*[:]\s*([^\r\n]+)/i,
  ]);

  if (!nominalTrf || nominalTrf <= 0) {
    return buatGagalParse_('bpd', subjek, waktuUtc);
  }

  var petunjukTujuan = null;
  var jenisTrf = 'keluar';
  if (/bank\s+jago|\bjago\b/i.test(bankTujuanRaw + ' ' + ketRaw)) {
    petunjukTujuan = 'dompet-jago';
    jenisTrf = 'transfer';
  }

  var merchantTrf =
    bersihkanTeksPrivasi(ketRaw) ||
    (sKecil.indexOf('bi fast') !== -1 || sKecil.indexOf('bi-fast') !== -1
      ? 'Transfer BI Fast BPD DIY'
      : 'Transfer BPD DIY');

  var refTrf = refMentah
    ? 'bpd-' + refMentah
    : 'bpd-' + buatHashRef_('bpd|' + jenisTrf + '|' + nominalTrf + '|' + waktuUtc);

  return {
    sumber: 'bpd',
    jenis: jenisTrf,
    nominal: nominalTrf,
    biayaAdmin: adminTrf,
    merchant: merchantTrf,
    waktu: waktuUtc,
    refId: refTrf,
    petunjukDompetTujuan: petunjukTujuan,
    status: 'baru',
  };
}

/** Parser khusus email dari noreply@jago.com */
function parseEmailJago_(subjek, body, tanggalEmail) {
  var sKecil = subjek.toLowerCase();
  if (mengandungKataPromo_(sKecil)) return null;

  var isMasuk =
    sKecil.indexOf('menerima uang') !== -1 ||
    sKecil.indexOf('dana masuk') !== -1 ||
    sKecil.indexOf('uang masuk') !== -1;
  var isTopup =
    sKecil.indexOf('top up') !== -1 ||
    sKecil.indexOf('top-up') !== -1;
  var isBayar =
    sKecil.indexOf('transaksi melalui gopay') !== -1 ||
    sKecil.indexOf('kamu telah membayar') !== -1 ||
    sKecil.indexOf('pembayaran berhasil') !== -1;
  var isTransfer =
    sKecil.indexOf('transfer berhasil') !== -1 ||
    sKecil.indexOf('kamu telah mentransfer') !== -1 ||
    sKecil.indexOf('transfer ke') !== -1;

  if (!isMasuk && !isTopup && !isBayar && !isTransfer) {
    if (mengandungKataTransaksi_(sKecil)) {
      return buatGagalParse_('jago', subjek, parseWaktuKeUtc_('', tanggalEmail));
    }
    return null;
  }

  var refMentah = cariBarisNilai_(body, [
    /(?:id\s+transaksi|no\.?\s*referensi|nomor\s+referensi|ref(?:erensi)?\s*id)\s*[:]\s*([A-Za-z0-9._-]+)/i,
  ]);

  var teksWaktu = cariBarisNilai_(body, [
    /(?:tanggal(?:\s*&\s*waktu|\s+dan\s+waktu|\s+transaksi)?|waktu)\s*[:]\s*([^\r\n]+)/i,
  ]);
  var waktuUtc = parseWaktuKeUtc_(teksWaktu, tanggalEmail);

  if (isMasuk) {
    var nominalMasuk = parseNominalRupiah(
      cariBarisNilai_(body, [
        /(?:^|\n)\s*(?:jumlah|nominal)\s*[:]\s*([^\r\n]+)/i,
        /(?:sebesar|senilai)\s+(rp\.?\s*[\d.,]+)/i,
        /(rp\.?\s*[\d.,]+)/i,
      ])
    );

    if (!nominalMasuk || nominalMasuk <= 0) {
      return buatGagalParse_('jago', subjek, waktuUtc);
    }

    var merchantMasuk = 'Dana Masuk Jago';
    if (sKecil.indexOf('gopay') !== -1 || /dari\s+gopay/i.test(body)) {
      merchantMasuk = 'Dana Masuk dari GoPay';
    }

    var refMasuk = refMentah
      ? 'jago-' + refMentah
      : 'jago-' + buatHashRef_('jago|masuk|' + nominalMasuk + '|' + waktuUtc);

    return {
      sumber: 'jago',
      jenis: 'masuk',
      nominal: nominalMasuk,
      biayaAdmin: 0,
      merchant: merchantMasuk,
      waktu: waktuUtc,
      refId: refMasuk,
      petunjukDompetTujuan: null,
      status: 'baru',
    };
  }

  if (isTopup) {
    var ewalletTujuan = deteksiEwalletTujuan_(subjek + ' ' + body);
    var nominalTopup = parseNominalRupiah(
      cariBarisNilai_(body, [
        /(?:^|\n)\s*(?:jumlah|nominal)\s*[:]\s*([^\r\n]+)/i,
        /(?:sebesar|senilai)\s+(rp\.?\s*[\d.,]+)/i,
        /(rp\.?\s*[\d.,]+)/i,
      ])
    );
    var adminTopup =
      parseNominalRupiah(
        cariBarisNilai_(body, [/(?:^|\n)\s*(?:biaya\s+admin|biaya)\s*[:]\s*([^\r\n]+)/i])
      ) || 0;

    if (!nominalTopup || nominalTopup <= 0) {
      return buatGagalParse_('jago', subjek, waktuUtc);
    }

    var labelTopup =
      ewalletTujuan === 'dompet-gopay'
        ? 'Top Up GoPay'
        : ewalletTujuan === 'dompet-dana'
          ? 'Top Up DANA'
          : ewalletTujuan === 'dompet-shopeepay'
            ? 'Top Up ShopeePay'
            : 'Top Up e-Wallet';

    var refTopup = refMentah
      ? 'jago-' + refMentah
      : 'jago-' + buatHashRef_('jago|transfer|' + nominalTopup + '|' + waktuUtc);

    return {
      sumber: 'jago',
      jenis: 'transfer',
      nominal: nominalTopup,
      biayaAdmin: adminTopup,
      merchant: labelTopup,
      waktu: waktuUtc,
      refId: refTopup,
      petunjukDompetTujuan: ewalletTujuan,
      status: 'baru',
    };
  }

  if (isBayar) {
    var nominalBayar = parseNominalRupiah(
      cariBarisNilai_(body, [
        /(?:^|\n)\s*(?:jumlah(?:\s+pembayaran)?|nominal|total)\s*[:]\s*([^\r\n]+)/i,
        /(?:sebesar|senilai)\s+(rp\.?\s*[\d.,]+)/i,
        /(rp\.?\s*[\d.,]+)/i,
      ])
    );

    if (!nominalBayar || nominalBayar <= 0) {
      return buatGagalParse_('jago', subjek, waktuUtc);
    }

    var mitraRaw = cariBarisNilai_(body, [
      /(?:^|\n)\s*(?:mitra|merchant|ke|penerima)\s*[:]\s*([^\r\n]+)/i,
    ]);
    if (!mitraRaw) {
      var mSubjek = subjek.match(/membayar\s+ke\s+(.+)$/i);
      if (mSubjek && mSubjek[1]) mitraRaw = mSubjek[1];
    }

    var merchantBayar = bersihkanTeksPrivasi(mitraRaw) || 'Pembayaran Bank Jago';
    var refBayar = refMentah
      ? 'jago-' + refMentah
      : 'jago-' + buatHashRef_('jago|keluar|' + nominalBayar + '|' + waktuUtc);

    return {
      sumber: 'jago',
      jenis: 'keluar',
      nominal: nominalBayar,
      biayaAdmin: 0,
      merchant: merchantBayar,
      waktu: waktuUtc,
      refId: refBayar,
      petunjukDompetTujuan: null,
      status: 'baru',
    };
  }

  // Transfer keluar Jago
  var nominalTrf = parseNominalRupiah(
    cariBarisNilai_(body, [
      /(?:^|\n)\s*(?:jumlah(?:\s+transfer)?|nominal)\s*[:]\s*([^\r\n]+)/i,
      /(?:sebesar|senilai)\s+(rp\.?\s*[\d.,]+)/i,
      /(rp\.?\s*[\d.,]+)/i,
    ])
  );
  var adminTrf =
    parseNominalRupiah(
      cariBarisNilai_(body, [/(?:^|\n)\s*(?:biaya\s+admin|biaya\s+transfer|biaya)\s*[:]\s*([^\r\n]+)/i])
    ) || 0;
  var catatanRaw = cariBarisNilai_(body, [
    /(?:^|\n)\s*(?:catatan|keterangan)\s*[:]\s*([^\r\n]+)/i,
  ]);
  var tujuanRaw = cariBarisNilai_(body, [
    /(?:^|\n)\s*(?:bank\s+tujuan|tujuan)\s*[:]\s*([^\r\n]+)/i,
  ]);

  if (!nominalTrf || nominalTrf <= 0) {
    return buatGagalParse_('jago', subjek, waktuUtc);
  }

  var petunjukTujuan = null;
  var jenisTrf = 'keluar';
  if (/bpd\s*diy/i.test(tujuanRaw + ' ' + catatanRaw)) {
    petunjukTujuan = 'dompet-bpd-diy';
    jenisTrf = 'transfer';
  }

  var merchantTrf = bersihkanTeksPrivasi(catatanRaw) || 'Transfer Bank Jago';
  var refTrf = refMentah
    ? 'jago-' + refMentah
    : 'jago-' + buatHashRef_('jago|' + jenisTrf + '|' + nominalTrf + '|' + waktuUtc);

  return {
    sumber: 'jago',
    jenis: jenisTrf,
    nominal: nominalTrf,
    biayaAdmin: adminTrf,
    merchant: merchantTrf,
    waktu: waktuUtc,
    refId: refTrf,
    petunjukDompetTujuan: petunjukTujuan,
    status: 'baru',
  };
}

/**
 * Fungsi utama parser email.
 * @param {string} pengirim - Header From
 * @param {string} subjek - Subjek email
 * @param {string} isi - Isi teks polos email
 * @param {string|Date} tanggalEmail - Waktu kirim email
 * @returns {object|null}
 */
function parseEmailTransaksi(pengirim, subjek, isi, tanggalEmail) {
  var alamat = ekstrakEmailPengirim_(pengirim);
  var subj = String(subjek || '').trim();
  var body = String(isi || '');
  var tglIso = tanggalEmail instanceof Date ? tanggalEmail.toISOString() : tanggalEmail || '';

  if (alamat === PENGIRIM_BPD) {
    return parseEmailBpd_(subj, body, tglIso);
  }
  if (alamat === PENGIRIM_JAGO) {
    return parseEmailJago_(subj, body, tglIso);
  }
  return null;
}

/**
 * Memasangkan draf keluar + masuk antar dua bank berbeda (BPD <-> Jago)
 * dengan nominal sama dan selisih waktu maksimal 10 menit menjadi satu draf transfer.
 */
function pasangkanTransferInternal(daftarDraf) {
  if (!Array.isArray(daftarDraf) || daftarDraf.length <= 1) {
    return Array.isArray(daftarDraf) ? daftarDraf.slice() : [];
  }

  var BATAS_MS = 10 * 60 * 1000;
  var terpakai = {};
  var hasil = [];

  for (var i = 0; i < daftarDraf.length; i++) {
    if (terpakai[i]) continue;
    var item = daftarDraf[i];

    if (item && item.status === 'baru' && item.jenis === 'keluar') {
      var waktuKeluar = new Date(item.waktu).getTime();
      var pasanganIdx = -1;

      for (var j = 0; j < daftarDraf.length; j++) {
        if (i === j || terpakai[j]) continue;
        var kandidat = daftarDraf[j];
        if (!kandidat || kandidat.status !== 'baru' || kandidat.jenis !== 'masuk') continue;
        if (kandidat.sumber === item.sumber) continue;
        if (kandidat.nominal !== item.nominal) continue;

        var waktuMasuk = new Date(kandidat.waktu).getTime();
        if (!isNaN(waktuKeluar) && !isNaN(waktuMasuk) && Math.abs(waktuMasuk - waktuKeluar) <= BATAS_MS) {
          pasanganIdx = j;
          break;
        }
      }

      if (pasanganIdx !== -1) {
        var masuk = daftarDraf[pasanganIdx];
        terpakai[i] = true;
        terpakai[pasanganIdx] = true;

        var dompetTujuan = masuk.sumber === 'jago' ? 'dompet-jago' : 'dompet-bpd-diy';
        var labelAsal = item.sumber === 'bpd' ? 'BPD DIY' : 'Bank Jago';
        var labelTujuan = masuk.sumber === 'jago' ? 'Bank Jago' : 'BPD DIY';

        hasil.push({
          sumber: item.sumber,
          jenis: 'transfer',
          nominal: item.nominal,
          biayaAdmin: item.biayaAdmin || 0,
          merchant: 'Transfer ' + labelAsal + ' ke ' + labelTujuan,
          waktu: item.waktu,
          refId: item.refId,
          petunjukDompetTujuan: dompetTujuan,
          status: 'baru',
        });
        continue;
      }
    }

    terpakai[i] = true;
    hasil.push(item);
  }

  return hasil;
}


/**
 * Memasangkan draf baru dengan draf lama (hasil proses jam sebelumnya) yang masih berstatus "baru".
 * Draf bentuk sheet: {id, jenis('pengeluaran'|'pemasukan'|'transfer'), nominal, tanggal, waktu(WIB), sumberBank, status, refId}.
 * Kandidat baru bentuk parser: {sumber, jenis('keluar'|'masuk'|'transfer'), nominal, waktu(UTC ISO), refId, status}.
 * Mengembalikan {pembaruan:[{id, dompetTujuanId, merchant}], sisa:[kandidat yang tidak berpasangan]}.
 */
function pasangkanDenganDrafLama(drafLama, kandidatBaru) {
  var BATAS_MS = 10 * 60 * 1000;
  var dipakai = {};
  var pembaruan = [];
  var sisa = [];
  var lama = Array.isArray(drafLama) ? drafLama : [];
  var baru = Array.isArray(kandidatBaru) ? kandidatBaru : [];

  for (var i = 0; i < baru.length; i++) {
    var k = baru[i];
    var cocok = null;
    if (k && k.status === 'baru' && (k.jenis === 'keluar' || k.jenis === 'masuk')) {
      var jenisLawan = k.jenis === 'keluar' ? 'pemasukan' : 'pengeluaran';
      var waktuK = new Date(k.waktu).getTime();
      for (var j = 0; j < lama.length; j++) {
        var d = lama[j];
        if (dipakai[j] || !d || d.status !== 'baru' || d.deletedAt) continue;
        if (d.jenis !== jenisLawan || d.sumberBank === k.sumber || d.nominal !== k.nominal) continue;
        var waktuD = new Date(String(d.tanggal) + 'T' + String(d.waktu || '00:00') + ':00+07:00').getTime();
        if (!isNaN(waktuK) && !isNaN(waktuD) && Math.abs(waktuK - waktuD) <= BATAS_MS) {
          cocok = j;
          break;
        }
      }
    }
    if (cocok === null) {
      sisa.push(k);
      continue;
    }
    dipakai[cocok] = true;
    var asal = k.jenis === 'keluar' ? k.sumber : lama[cocok].sumberBank;
    var tujuan = k.jenis === 'keluar' ? lama[cocok].sumberBank : k.sumber;
    var labelBank = function (s) { return s === 'bpd' ? 'BPD DIY' : 'Bank Jago'; };
    pembaruan.push({
      id: lama[cocok].id,
      dompetId: asal === 'bpd' ? 'dompet-bpd-diy' : 'dompet-jago',
      dompetTujuanId: tujuan === 'bpd' ? 'dompet-bpd-diy' : 'dompet-jago',
      merchant: 'Transfer ' + labelBank(asal) + ' ke ' + labelBank(tujuan),
      biayaAdmin: k.jenis === 'keluar' ? k.biayaAdmin || 0 : lama[cocok].biayaAdmin || 0,
    });
  }
  return { pembaruan: pembaruan, sisa: sisa };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    parseEmailTransaksi: parseEmailTransaksi,
    pasangkanTransferInternal: pasangkanTransferInternal,
    pasangkanDenganDrafLama: pasangkanDenganDrafLama,
    bersihkanTeksPrivasi: bersihkanTeksPrivasi,
    parseNominalRupiah: parseNominalRupiah,
  };
}
