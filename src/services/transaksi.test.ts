import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { ItoCashDB } from '@/db/database'
import { seedDatabaseIfEmpty } from '@/db/seed'
import {
  arsipkanDompet,
  hitungRingkasanBulan,
  hitungSaldoDompet,
  hitungStreakHarian,
  ubahDompet,
} from '@/services/dompetService'
import {
  hapusTransaksi,
  KATEGORI_BIAYA_ADMIN_ID,
  tambahTransaksi,
  ubahTransaksi,
} from '@/services/transaksiService'

describe('Logika Dompet & Transaksi (Langkah 2)', () => {
  let testDb: ItoCashDB

  beforeEach(async () => {
    testDb = new ItoCashDB(`ItoCashTrxTest_${Math.random().toString(36).slice(2)}`)
    await testDb.open()
    await seedDatabaseIfEmpty(testDb)
  })

  it('menghitung saldo dompet dari saldo awal + pemasukan - pengeluaran', async () => {
    await ubahDompet(
      'dompet-tunai',
      { nama: 'Tunai', jenis: 'tunai', saldoAwal: 100000, warna: '#10C088' },
      testDb,
    )

    await tambahTransaksi(
      {
        jenis: 'pemasukan',
        nominal: 250000,
        tanggal: '2026-12-20',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-pemasukan-honor',
        catatan: 'Honor desain',
      },
      testDb,
    )

    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 35000,
        tanggal: '2026-12-21',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Makan siang',
      },
      testDb,
    )

    const tunai = (await testDb.dompet.get('dompet-tunai'))!
    const semuaTrx = await testDb.transaksi.toArray()

    expect(hitungSaldoDompet(tunai, semuaTrx)).toBe(315000)

    const ringkasan = hitungRingkasanBulan(semuaTrx, '2026-12')
    expect(ringkasan.pemasukan).toBe(250000)
    expect(ringkasan.pengeluaran).toBe(35000)
  })

  it('transfer tanpa biaya admin memindahkan saldo tanpa menambah pengeluaran', async () => {
    await ubahDompet(
      'dompet-jago',
      { nama: 'Bank Jago', jenis: 'bank', saldoAwal: 500000, warna: '#F59E0B' },
      testDb,
    )
    await ubahDompet(
      'dompet-gopay',
      { nama: 'GoPay', jenis: 'ewallet', saldoAwal: 50000, warna: '#00AED6' },
      testDb,
    )

    const { biayaAdminTransaksi } = await tambahTransaksi(
      {
        jenis: 'transfer',
        nominal: 150000,
        tanggal: '2026-12-21',
        dompetId: 'dompet-jago',
        dompetTujuanId: 'dompet-gopay',
        catatan: 'Top up GoPay',
      },
      testDb,
    )

    expect(biayaAdminTransaksi).toBeNull()

    const jago = (await testDb.dompet.get('dompet-jago'))!
    const gopay = (await testDb.dompet.get('dompet-gopay'))!
    const semuaTrx = await testDb.transaksi.toArray()

    expect(hitungSaldoDompet(jago, semuaTrx)).toBe(350000)
    expect(hitungSaldoDompet(gopay, semuaTrx)).toBe(200000)

    const ringkasan = hitungRingkasanBulan(semuaTrx, '2026-12')
    expect(ringkasan.pengeluaran).toBe(0)
    expect(ringkasan.pemasukan).toBe(0)
  })

  it('transfer dengan biaya admin mencatat pengeluaran Biaya Admin terpisah via transferGroupId', async () => {
    await ubahDompet(
      'dompet-bpd-diy',
      { nama: 'BPD DIY Syariah', jenis: 'bank', saldoAwal: 1000000, warna: '#1459D1' },
      testDb,
    )

    const { transaksi, biayaAdminTransaksi } = await tambahTransaksi(
      {
        jenis: 'transfer',
        nominal: 200000,
        biayaAdmin: 2500,
        tanggal: '2026-12-21',
        dompetId: 'dompet-bpd-diy',
        dompetTujuanId: 'dompet-jago',
        catatan: 'BI Fast ke Jago',
      },
      testDb,
    )

    expect(transaksi.transferGroupId).toBeTruthy()
    expect(biayaAdminTransaksi).not.toBeNull()
    expect(biayaAdminTransaksi?.kategoriId).toBe(KATEGORI_BIAYA_ADMIN_ID)
    expect(biayaAdminTransaksi?.transferGroupId).toBe(transaksi.transferGroupId)
    expect(biayaAdminTransaksi?.nominal).toBe(2500)

    const bpd = (await testDb.dompet.get('dompet-bpd-diy'))!
    const jago = (await testDb.dompet.get('dompet-jago'))!
    const semuaTrx = await testDb.transaksi.toArray()

    expect(hitungSaldoDompet(bpd, semuaTrx)).toBe(797500)
    expect(hitungSaldoDompet(jago, semuaTrx)).toBe(200000)

    const ringkasan = hitungRingkasanBulan(semuaTrx, '2026-12')
    expect(ringkasan.pengeluaran).toBe(2500)
  })

  it('menolak transfer jika dompet asal dan dompet tujuan sama', async () => {
    await expect(
      tambahTransaksi(
        {
          jenis: 'transfer',
          nominal: 50000,
          tanggal: '2026-12-21',
          dompetId: 'dompet-jago',
          dompetTujuanId: 'dompet-jago',
          catatan: 'Transfer invalid',
        },
        testDb,
      ),
    ).rejects.toThrow('Dompet asal dan dompet tujuan tidak boleh sama')
  })

  it('mengubah dan menghapus transfer ikut memperbarui pasangan Biaya Admin secara atomik', async () => {
    await ubahDompet(
      'dompet-bpd-diy',
      { nama: 'BPD DIY Syariah', jenis: 'bank', saldoAwal: 500000, warna: '#1459D1' },
      testDb,
    )

    const { transaksi, biayaAdminTransaksi } = await tambahTransaksi(
      {
        jenis: 'transfer',
        nominal: 100000,
        biayaAdmin: 2500,
        tanggal: '2026-12-20',
        dompetId: 'dompet-bpd-diy',
        dompetTujuanId: 'dompet-dana',
        catatan: 'Top up DANA',
      },
      testDb,
    )

    // 1. Ubah nominal transfer & biaya admin
    await ubahTransaksi(
      transaksi.id,
      {
        jenis: 'transfer',
        nominal: 120000,
        biayaAdmin: 1000,
        tanggal: '2026-12-21',
        dompetId: 'dompet-bpd-diy',
        dompetTujuanId: 'dompet-dana',
        catatan: 'Top up DANA revisi',
      },
      testDb,
    )

    let adminUpdated = await testDb.transaksi.get(biayaAdminTransaksi!.id)
    expect(adminUpdated?.nominal).toBe(1000)
    expect(adminUpdated?.tanggal).toBe('2026-12-21')
    expect(adminUpdated?.deletedAt).toBeNull()

    // 2. Ubah biaya admin jadi 0 -> pasangan Biaya Admin di-soft-delete
    await ubahTransaksi(
      transaksi.id,
      {
        jenis: 'transfer',
        nominal: 120000,
        biayaAdmin: 0,
        tanggal: '2026-12-21',
        dompetId: 'dompet-bpd-diy',
        dompetTujuanId: 'dompet-dana',
        catatan: 'Top up gratis',
      },
      testDb,
    )

    adminUpdated = await testDb.transaksi.get(biayaAdminTransaksi!.id)
    expect(adminUpdated?.deletedAt).not.toBeNull()

    // 3. Kembalikan biaya admin jadi 2500 lalu hapus transfer -> keduanya ikut ter-soft-delete
    await ubahTransaksi(
      transaksi.id,
      {
        jenis: 'transfer',
        nominal: 120000,
        biayaAdmin: 2500,
        tanggal: '2026-12-21',
        dompetId: 'dompet-bpd-diy',
        dompetTujuanId: 'dompet-dana',
        catatan: 'Top up DANA',
      },
      testDb,
    )

    await hapusTransaksi(transaksi.id, testDb)

    const transferDeleted = await testDb.transaksi.get(transaksi.id)
    const adminDeleted = await testDb.transaksi.get(biayaAdminTransaksi!.id)
    expect(transferDeleted?.deletedAt).not.toBeNull()
    expect(adminDeleted?.deletedAt).not.toBeNull()

    const bpd = (await testDb.dompet.get('dompet-bpd-diy'))!
    const dana = (await testDb.dompet.get('dompet-dana'))!
    const semuaTrx = await testDb.transaksi.toArray()
    expect(hitungSaldoDompet(bpd, semuaTrx)).toBe(500000)
    expect(hitungSaldoDompet(dana, semuaTrx)).toBe(0)
  })

  it('mencegah penghapusan atau pengarsipan dompet Tunai, tetapi mengizinkan dompet lain', async () => {
    await expect(arsipkanDompet('dompet-tunai', testDb)).rejects.toThrow(
      'Dompet Tunai tidak dapat dihapus atau diarsipkan',
    )

    await arsipkanDompet('dompet-shopeepay', testDb)
    const shopee = await testDb.dompet.get('dompet-shopeepay')
    expect(shopee?.deletedAt).not.toBeNull()
  })

  it('menghitung streak mencatat harian dengan benar', async () => {
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 10000,
        tanggal: '2026-12-20',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Hari 1',
      },
      testDb,
    )
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 12000,
        tanggal: '2026-12-21',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Hari 2',
      },
      testDb,
    )
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 15000,
        tanggal: '2026-12-22',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Hari 3',
      },
      testDb,
    )

    const semuaTrx = await testDb.transaksi.toArray()
    expect(hitungStreakHarian(semuaTrx, '2026-12-22')).toBe(3)
    expect(hitungStreakHarian(semuaTrx, '2026-12-23')).toBe(3)
    expect(hitungStreakHarian(semuaTrx, '2026-12-24')).toBe(0)
  })
})
