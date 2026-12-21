import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { ItoCashDB } from '@/db/database'
import { seedDatabaseIfEmpty } from '@/db/seed'
import { formatRupiah } from '@/utils/format'

describe('Skema IndexedDB & Seed Bawaan ItoCash', () => {
  let testDb: ItoCashDB

  beforeEach(async () => {
    testDb = new ItoCashDB(`ItoCashTest_${Math.random().toString(36).slice(2)}`)
    await testDb.open()
  })

  it('mengisi 6 dompet bawaan termasuk Tunai yang bersifat permanen', async () => {
    await seedDatabaseIfEmpty(testDb)

    const dompet = await testDb.dompet.orderBy('urutan').toArray()
    expect(dompet).toHaveLength(6)
    expect(dompet.map((d) => d.nama)).toEqual([
      'Tunai',
      'BPD DIY Syariah',
      'Bank Jago',
      'DANA',
      'GoPay',
      'ShopeePay',
    ])

    const tunai = dompet.find((d) => d.id === 'dompet-tunai')
    expect(tunai?.permanen).toBe(true)
    expect(tunai?.deletedAt).toBeNull()
  })

  it('mengisi kategori 2 tingkat bawaan lengkap termasuk Biaya Admin', async () => {
    await seedDatabaseIfEmpty(testDb)

    const kategori = await testDb.kategori.toArray()
    const indukPengeluaran = kategori.filter((k) => k.jenis === 'pengeluaran' && k.indukId === null)
    const subPengeluaran = kategori.filter((k) => k.jenis === 'pengeluaran' && k.indukId !== null)
    const pemasukan = kategori.filter((k) => k.jenis === 'pemasukan')

    expect(indukPengeluaran.length).toBe(10)
    expect(subPengeluaran.length).toBe(20)
    expect(pemasukan.length).toBe(4)

    const biayaAdmin = kategori.find((k) => k.id === 'kat-biaya-admin')
    expect(biayaAdmin?.nama).toBe('Biaya Admin')
    expect(biayaAdmin?.indukId).toBeNull()
  })

  it('bersifat idempoten saat dipanggil berulang kali', async () => {
    await seedDatabaseIfEmpty(testDb)
    await seedDatabaseIfEmpty(testDb)

    expect(await testDb.dompet.count()).toBe(6)
    expect(await testDb.kategori.count()).toBe(34)
    expect(await testDb.aturanInputCepat.count()).toBe(7)
  })
})

describe('formatRupiah', () => {
  it('memformat angka dengan spasi standar dan pemisah titik', () => {
    expect(formatRupiah(1264000)).toBe('Rp 1.264.000')
    expect(formatRupiah(0)).toBe('Rp 0')
    expect(formatRupiah(-50000)).toBe('-Rp 50.000')
    expect(formatRupiah(25000, { tampilkanTanda: true })).toBe('+Rp 25.000')
  })
})
