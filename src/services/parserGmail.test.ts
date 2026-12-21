import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import parserSource from '../../apps-script/parser.js?raw'
import { ItoCashDB } from '@/db/database'
import { seedDatabaseIfEmpty } from '@/db/seed'
import { simpanKonfigurasiSinkron } from '@/services/sinkronService'
import { tarikDrafDariServer, terimaDraf } from '@/services/drafService'

// Muat langsung apps-script/parser.js (identik dengan berkas yang dipasang di Google Apps Script)
const mod: { exports: Record<string, unknown> } = { exports: {} }
const jalankanParser = new Function('module', 'exports', parserSource)
jalankanParser(mod, mod.exports)

const parser = mod.exports as {
  parseEmailTransaksi: (
    pengirim: string,
    subjek: string,
    isi: string,
    tanggalEmail?: string | Date,
  ) => {
    sumber: 'bpd' | 'jago'
    jenis: 'keluar' | 'masuk' | 'transfer'
    nominal: number
    biayaAdmin: number
    merchant: string
    waktu: string
    refId: string
    petunjukDompetTujuan: string | null
    status: 'baru' | 'gagal-parse'
  } | null
  pasangkanDenganDrafLama: (
    lama: unknown[],
    baru: unknown[],
  ) => { pembaruan: Array<Record<string, unknown>>; sisa: unknown[] }
  bersihkanTeksPrivasi: (t: string) => string
  pasangkanTransferInternal: <
    T extends {
      sumber: 'bpd' | 'jago'
      jenis: 'keluar' | 'masuk' | 'transfer'
      nominal: number
      biayaAdmin: number
      merchant: string
      waktu: string
      refId: string
      petunjukDompetTujuan: string | null
      status: 'baru' | 'gagal-parse'
    },
  >(
    daftar: T[],
  ) => T[]
}

describe('Parser Email Gmail (apps-script/parser.js)', () => {
  it('mengurai BPD DIY QRPAY beserta tip yang masuk ke nominal pengeluaran', () => {
    const isiSintetis = [
      'Notifikasi Transaksi QRPAY Berhasil',
      'No. Resi: QRP20260414001',
      'Waktu: 14/04/2026 12:30:00',
      'Nama Merchant: Warung Kopi Jogja',
      'Nominal: Rp 15.000,00',
      'Tip: Rp 2.000,00',
      'Jumlah Bayar: Rp 17.000,00',
    ].join('\n')

    const hasil = parser.parseEmailTransaksi(
      'BPD DIY <mbanking@bpddiy.co.id>',
      'Notifikasi Transaksi QRPAY',
      isiSintetis,
      '2026-04-14T05:31:00.000Z',
    )

    expect(hasil).not.toBeNull()
    expect(hasil?.sumber).toBe('bpd')
    expect(hasil?.jenis).toBe('keluar')
    expect(hasil?.nominal).toBe(17000)
    expect(hasil?.merchant).toBe('Warung Kopi Jogja')
    expect(hasil?.refId).toBe('bpd-QRP20260414001')
    expect(hasil?.waktu).toBe('2026-04-14T05:30:00.000Z')
    expect(hasil?.status).toBe('baru')
  })

  it('mengurai BPD DIY Transfer BI Fast dengan nominal bertitik dan biaya admin', () => {
    const isiSintetis = [
      'No. Referensi: BIF20260414099',
      'Waktu: 14-04-2026 14:15',
      'Keterangan: Bayar Kost April',
      'Jumlah: Rp 750.000',
      'Biaya Admin: Rp 2.500',
    ].join('\n')

    const hasil = parser.parseEmailTransaksi(
      'mbanking@bpddiy.co.id',
      'Notifikasi Transfer BI Fast',
      isiSintetis,
      '2026-04-14T07:16:00.000Z',
    )

    expect(hasil).not.toBeNull()
    expect(hasil?.sumber).toBe('bpd')
    expect(hasil?.jenis).toBe('keluar')
    expect(hasil?.nominal).toBe(750000)
    expect(hasil?.biayaAdmin).toBe(2500)
    expect(hasil?.merchant).toBe('Bayar Kost April')
    expect(hasil?.refId).toBe('bpd-BIF20260414099')
  })

  it('mengurai BPD DIY Top Up GO-PAY sebagai transfer ke dompet-gopay (bukan pengeluaran)', () => {
    const isiSintetis = [
      'No. Referensi: GOP20260414055',
      'Waktu: 14/04/2026 09:00:00',
      'Nominal: Rp 100.000',
      'Biaya Admin: Rp 1.000',
    ].join('\n')

    const hasil = parser.parseEmailTransaksi(
      'mbanking@bpddiy.co.id',
      'Notifikasi Pembelian GO-PAY',
      isiSintetis,
      '2026-04-14T02:01:00.000Z',
    )

    expect(hasil).not.toBeNull()
    expect(hasil?.jenis).toBe('transfer')
    expect(hasil?.nominal).toBe(100000)
    expect(hasil?.biayaAdmin).toBe(1000)
    expect(hasil?.petunjukDompetTujuan).toBe('dompet-gopay')
  })

  it('mengurai Bank Jago pembayaran melalui GoPay beserta konversi WIB ke UTC', () => {
    const isiSintetis = [
      'Kamu telah melakukan transaksi melalui GoPay.',
      'Mitra: Mie Ayam Mantap',
      'Jumlah: Rp 23.000',
      'Tanggal: 14 Apr 2026, 19:45 WIB',
      'ID Transaksi: JG88990011',
    ].join('\n')

    const hasil = parser.parseEmailTransaksi(
      'Bank Jago <noreply@jago.com>',
      'Transaksi melalui GoPay berhasil',
      isiSintetis,
      '2026-04-14T12:46:00.000Z',
    )

    expect(hasil).not.toBeNull()
    expect(hasil?.sumber).toBe('jago')
    expect(hasil?.jenis).toBe('keluar')
    expect(hasil?.nominal).toBe(23000)
    expect(hasil?.merchant).toBe('Mie Ayam Mantap')
    expect(hasil?.waktu).toBe('2026-04-14T12:45:00.000Z')
    expect(hasil?.refId).toBe('jago-JG88990011')
  })

  it('mengurai Bank Jago dana masuk dari GoPay tanpa jam di body memakai timestamp email', () => {
    const timestampEmail = '2026-04-14T10:20:00.000Z'
    const isiSintetis = 'Selamat! Kamu telah menerima uang sebesar Rp 50.000 di Kantong Utama dari GoPay.'

    const hasil = parser.parseEmailTransaksi(
      'noreply@jago.com',
      'Kamu telah menerima uang di Jago dari GoPay',
      isiSintetis,
      timestampEmail,
    )

    expect(hasil).not.toBeNull()
    expect(hasil?.sumber).toBe('jago')
    expect(hasil?.jenis).toBe('masuk')
    expect(hasil?.nominal).toBe(50000)
    expect(hasil?.waktu).toBe(timestampEmail)
  })

  it('mengabaikan email promo dari bank dan email dari pengirim lain (return null)', () => {
    const promoJago = parser.parseEmailTransaksi(
      'noreply@jago.com',
      'Promo Cashback 50% Khusus Untukmu!',
      'Nikmati cashback hingga Rp 50.000 bulan ini.',
      '2026-04-14T08:00:00.000Z',
    )
    const promoBpd = parser.parseEmailTransaksi(
      'mbanking@bpddiy.co.id',
      'Penawaran Spesial Diskon QRIS BPD DIY',
      'Dapatkan diskon belanja menarik.',
      '2026-04-14T08:00:00.000Z',
    )
    const pengirimLain = parser.parseEmailTransaksi(
      'noreply@dana.id',
      'Transaksi Berhasil Rp 20.000',
      'Nominal: Rp 20.000',
      '2026-04-14T08:00:00.000Z',
    )

    expect(promoJago).toBeNull()
    expect(promoBpd).toBeNull()
    expect(pengirimLain).toBeNull()
  })

  it('memasangkan email keluar BPD dan masuk Jago dengan nominal sama <= 10 menit menjadi satu transfer', () => {
    const keluarBpd = parser.parseEmailTransaksi(
      'mbanking@bpddiy.co.id',
      'Notifikasi Transfer BI Fast',
      'No. Referensi: PAIR001\nWaktu: 14/04/2026 10:00:00\nKeterangan: Pindah dana\nJumlah: Rp 250.000\nBiaya Admin: Rp 2.500',
      '2026-04-14T03:00:10.000Z',
    )!
    const masukJago = parser.parseEmailTransaksi(
      'noreply@jago.com',
      'Kamu telah menerima uang di Jago',
      'Jumlah: Rp 250.000',
      '2026-04-14T03:03:00.000Z',
    )!

    const hasil = parser.pasangkanTransferInternal([keluarBpd, masukJago])
    expect(hasil).toHaveLength(1)
    expect(hasil[0]!.jenis).toBe('transfer')
    expect(hasil[0]!.sumber).toBe('bpd')
    expect(hasil[0]!.petunjukDompetTujuan).toBe('dompet-jago')
    expect(hasil[0]!.nominal).toBe(250000)
    expect(hasil[0]!.biayaAdmin).toBe(2500)
  })

  it('tidak membocorkan nomor rekening, nomor kartu, atau nama pemilik ke hasil parser', () => {
    const isiSensitif = [
      'No. Referensi: PRIV001',
      'Waktu: 14/04/2026 11:00:00',
      'Keterangan: Belanja No. Rek: 123456789012 Atas Nama: Contoh Pemilik 4111-2222-3333-4444',
      'Jumlah: Rp 45.000',
    ].join('\n')

    const hasil = parser.parseEmailTransaksi(
      'mbanking@bpddiy.co.id',
      'Notifikasi Transfer BPD DIY',
      isiSensitif,
      '2026-04-14T04:00:00.000Z',
    )

    const serial = JSON.stringify(hasil)
    expect(serial).not.toContain('123456789012')
    expect(serial).not.toContain('4111-2222-3333-4444')
    expect(serial).not.toContain('Contoh Pemilik')
  })
})

describe('Perbaikan review: promo, gagal-parse, pasangan lintas proses, teks aman', () => {
  it('subjek transaksi tak dikenal dari bank menjadi gagal-parse, promo tetap diabaikan', () => {
    const asing = parser.parseEmailTransaksi('mbanking@bpddiy.co.id', 'Info Transaksi Baru', 'isi', '2026-04-14T05:00:00Z')
    expect(asing?.status).toBe('gagal-parse')
    const promo = parser.parseEmailTransaksi('noreply@jago.com', 'Promo cashback transfer gratis', 'isi', '2026-04-14T05:00:00Z')
    expect(promo).toBeNull()
    const biasa = parser.parseEmailTransaksi('noreply@jago.com', 'Selamat datang di Jago', 'isi', '2026-04-14T05:00:00Z')
    expect(biasa).toBeNull()
  })

  it('merchant bernama "Poin Kopi" tidak dibuang sebagai promo', () => {
    const r = parser.parseEmailTransaksi(
      'noreply@jago.com',
      'Kamu telah membayar ke Poin Kopi',
      'Jumlah: Rp 20.000\nTanggal: 14/04/2026 10:00:00',
      '2026-04-14T03:00:00Z',
    )
    expect(r?.status).toBe('baru')
    expect(r?.nominal).toBe(20000)
  })

  it('teks merchant berawalan karakter rumus dibersihkan', () => {
    expect(parser.bersihkanTeksPrivasi('=HYPERLINK("http://x")')).not.toMatch(/^[=+\-@]/)
    expect(parser.bersihkanTeksPrivasi('@SUM(A1)')).not.toMatch(/^[=+\-@]/)
    expect(parser.bersihkanTeksPrivasi('+62 kopi')).not.toMatch(/^[=+\-@]/)
  })

  it('memasangkan email masuk dengan draf keluar dari proses sebelumnya', () => {
    const lama = [
      { id: 'draf-1', jenis: 'pengeluaran', nominal: 50000, tanggal: '2026-04-14', waktu: '10:00', sumberBank: 'bpd', status: 'baru', deletedAt: null, biayaAdmin: 2500 },
    ]
    const masuk = { sumber: 'jago', jenis: 'masuk', nominal: 50000, biayaAdmin: 0, merchant: 'Dana Masuk Jago', waktu: '2026-04-14T03:04:00.000Z', refId: 'jago-1', petunjukDompetTujuan: null, status: 'baru' }
    const hasil = parser.pasangkanDenganDrafLama(lama, [masuk])
    expect(hasil.sisa).toHaveLength(0)
    expect(hasil.pembaruan[0]).toMatchObject({ id: 'draf-1', dompetId: 'dompet-bpd-diy', dompetTujuanId: 'dompet-jago', biayaAdmin: 2500 })
  })

  it('tidak memasangkan bila nominal beda atau selisih waktu lebih dari 10 menit', () => {
    const lama = [
      { id: 'draf-1', jenis: 'pengeluaran', nominal: 50000, tanggal: '2026-04-14', waktu: '10:00', sumberBank: 'bpd', status: 'baru', deletedAt: null },
    ]
    const jauh = { sumber: 'jago', jenis: 'masuk', nominal: 50000, biayaAdmin: 0, merchant: 'x', waktu: '2026-04-14T04:00:00.000Z', refId: 'jago-2', petunjukDompetTujuan: null, status: 'baru' }
    const beda = { ...jauh, nominal: 49000, waktu: '2026-04-14T03:02:00.000Z', refId: 'jago-3' }
    const hasil = parser.pasangkanDenganDrafLama(lama, [jauh, beda])
    expect(hasil.pembaruan).toHaveLength(0)
    expect(hasil.sisa).toHaveLength(2)
  })
})

describe('Layanan Draf Gmail & Migrasi Dexie v1 -> v2', () => {
  it('mencegah duplikasi transaksi dengan refId sama saat terimaDraf dan tarikDrafDariServer', async () => {
    const testDb = new ItoCashDB(`itocash-draf-test-${Date.now()}-${Math.random()}`)
    await seedDatabaseIfEmpty(testDb)
    await simpanKonfigurasiSinkron('http://localhost/mock-exec', 'token-uji-rahasia-123456', testDb)

    const now = new Date().toISOString()
    await testDb.draf.put({
      id: 'draf-uji-1',
      jenis: 'pengeluaran',
      nominal: 18000,
      biayaAdmin: 0,
      tanggal: '2026-04-14',
      waktu: '12:30',
      dompetId: 'dompet-bpd-diy',
      dompetTujuanId: null,
      kategoriId: 'kat-makan-kafe',
      catatan: 'Es Kopi Susu',
      sumber: 'gmail',
      sumberBank: 'bpd',
      refId: 'bpd-REF-UNIK-001',
      mentah: 'Es Kopi Susu',
      status: 'baru',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    })

    const mockFetch = async () =>
      new Response(
        JSON.stringify({
          ok: true,
          drafBaruDariEmail: 0,
          draf: [
            {
              id: 'draf-server-dup',
              jenis: 'pengeluaran',
              nominal: 18000,
              biayaAdmin: 0,
              tanggal: '2026-04-14',
              waktu: '12:30',
              dompetId: 'dompet-bpd-diy',
              dompetTujuanId: null,
              kategoriId: null,
              catatan: 'Es Kopi Susu',
              sumber: 'gmail',
              sumberBank: 'bpd',
              refId: 'bpd-REF-UNIK-001',
              mentah: 'Es Kopi Susu',
              status: 'baru',
              createdAt: now,
              updatedAt: new Date(Date.now() + 5000).toISOString(),
              deletedAt: null,
            },
          ],
        }),
        { status: 200 },
      )

    const res1 = await terimaDraf('draf-uji-1', undefined, testDb, mockFetch)
    expect(res1.duplikat).toBe(false)

    // Tarik ulang draf dengan refId yang sama dari server -> otomatis ditandai 'diterima'
    await tarikDrafDariServer({ bacaEmailDulu: false, fetchFn: mockFetch, dbInstance: testDb })
    const drafLokal = await testDb.draf.get('draf-uji-1')
    expect(drafLokal?.status).toBe('diterima')

    // Hanya ada 1 transaksi dengan refId tersebut
    const trxSemua = await testDb.transaksi.where('refId').equals('bpd-REF-UNIK-001').toArray()
    expect(trxSemua).toHaveLength(1)

    await testDb.delete()
  })

  it('migrasi skema Dexie v1 ke v2 tidak menghapus data lama dan memetakan status draf', async () => {
    const namaDb = `itocash-migrasi-${Date.now()}-${Math.random()}`

    // Buat database versi 1 dengan data pengguna lama
    const dbV1 = new Dexie(namaDb)
    dbV1.version(1).stores({
      dompet: 'id, jenis, permanen, urutan, updatedAt, deletedAt',
      kategori: 'id, jenis, indukId, urutan, updatedAt, deletedAt',
      transaksi:
        'id, jenis, tanggal, dompetId, dompetTujuanId, kategoriId, sumber, refId, transferGroupId, updatedAt, deletedAt',
      anggaran: 'id, [kategoriId+bulan], kategoriId, bulan, updatedAt, deletedAt',
      targetTabungan: 'id, tenggat, selesai, updatedAt, deletedAt',
      setoranTabungan: 'id, targetId, tanggal, updatedAt, deletedAt',
      aturanInputCepat: 'id, kataKunci, aktif, updatedAt, deletedAt',
      draf: 'id, status, sumber, refId, tanggal, updatedAt, deletedAt',
      pengaturan: 'kunci, updatedAt',
    })

    const now = '2026-04-01T00:00:00.000Z'
    await dbV1.table('transaksi').put({
      id: 'trx-lama-1',
      jenis: 'pengeluaran',
      nominal: 25000,
      tanggal: '2026-04-01',
      dompetId: 'dompet-tunai',
      dompetTujuanId: null,
      kategoriId: 'kat-makan-harian',
      catatan: 'Nasi Padang',
      sumber: 'manual',
      refId: null,
      transferGroupId: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    })
    await dbV1.table('draf').bulkPut([
      {
        id: 'draf-lama-menunggu',
        jenis: 'pengeluaran',
        nominal: 10000,
        tanggal: '2026-04-01',
        dompetId: 'dompet-tunai',
        dompetTujuanId: null,
        kategoriId: null,
        catatan: 'Es Teh',
        sumber: 'input-cepat',
        refId: null,
        mentah: 'es teh 10',
        status: 'menunggu',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: 'draf-lama-disetujui',
        jenis: 'pengeluaran',
        nominal: 5000,
        tanggal: '2026-04-01',
        dompetId: 'dompet-tunai',
        dompetTujuanId: null,
        kategoriId: null,
        catatan: 'Parkir',
        sumber: 'input-cepat',
        refId: null,
        mentah: 'parkir',
        status: 'disetujui',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ])
    dbV1.close()

    // Buka ulang dengan ItoCashDB (versi 2)
    const dbV2 = new ItoCashDB(namaDb)
    await dbV2.open()

    const trxLama = await dbV2.transaksi.get('trx-lama-1')
    expect(trxLama?.nominal).toBe(25000)
    expect(trxLama?.catatan).toBe('Nasi Padang')

    const draf1 = await dbV2.draf.get('draf-lama-menunggu')
    const draf2 = await dbV2.draf.get('draf-lama-disetujui')
    expect(draf1?.status).toBe('baru')
    expect(draf1?.biayaAdmin).toBe(0)
    expect(draf2?.status).toBe('diterima')

    await dbV2.delete()
  })
})
