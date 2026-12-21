import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { ItoCashDB } from '@/db/database'
import { createDefaultAturanInputCepat, createDefaultKategori, seedDatabaseIfEmpty } from '@/db/seed'
import { parseInputCepat } from '@/services/inputCepat'
import { arsipkanKategori, tambahKategori, ubahKategori } from '@/services/kategoriService'
import { KATEGORI_BIAYA_ADMIN_ID } from '@/services/transaksiService'

const defaultAturan = createDefaultAturanInputCepat('2026-12-22T00:00:00.000Z')
const defaultKategori = createDefaultKategori('2026-12-22T00:00:00.000Z')

const opts = {
  aturan: defaultAturan,
  kategori: defaultKategori,
  dompetDefaultId: 'dompet-tunai',
  tanggal: '2026-12-22',
}

describe('Parser Input Cepat (src/services/inputCepat.ts)', () => {
  it('mengurai contoh wajib: "ke cafe beli es teh 5k, nasi goreng 10, ada parkir"', () => {
    const hasil = parseInputCepat('ke cafe beli es teh 5k, nasi goreng 10, ada parkir', opts)

    expect(hasil).toHaveLength(3)

    expect(hasil[0].catatan).toBe('es teh')
    expect(hasil[0].nominal).toBe(5000)
    expect(hasil[0].kategoriId).toBe('kat-makan-kafe')

    expect(hasil[1].catatan).toBe('nasi goreng')
    expect(hasil[1].nominal).toBe(10000)
    expect(hasil[1].kategoriId).toBe('kat-makan-kafe')

    expect(hasil[2].catatan).toBe('parkir')
    expect(hasil[2].nominal).toBe(2000)
    expect(hasil[2].kategoriId).toBe('kat-transportasi-parkir')
  })

  it('menganggap angka kosong di bawah 1.000 sebagai ribuan ("10" -> Rp 10.000)', () => {
    const hasil = parseInputCepat('mie ayam 10', opts)
    expect(hasil).toHaveLength(1)
    expect(hasil[0].nominal).toBe(10000)
    expect(hasil[0].kategoriId).toBe('kat-makan-harian')
  })

  it('mengenali satuan "1,5jt", "2rb", dan "25 ribu"', () => {
    const hasil = parseInputCepat('laptop 1,5jt, gorengan 2rb, bensin 25 ribu', opts)
    expect(hasil).toHaveLength(3)
    expect(hasil[0].nominal).toBe(1500000)
    expect(hasil[1].nominal).toBe(2000)
    expect(hasil[2].nominal).toBe(25000)
    expect(hasil[2].kategoriId).toBe('kat-transportasi-bensin')
  })

  it('mengenali angka dengan titik pemisah ribuan ("15.000")', () => {
    const hasil = parseInputCepat('beli galon 15.000', opts)
    expect(hasil).toHaveLength(1)
    expect(hasil[0].nominal).toBe(15000)
    expect(hasil[0].kategoriId).toBe('kat-rumah-galon')
  })

  it('menghasilkan array kosong untuk kalimat tanpa nominal dan kalimat kosong', () => {
    expect(parseInputCepat('', opts)).toEqual([])
    expect(parseInputCepat('   ', opts)).toEqual([])
    expect(parseInputCepat('jalan jalan sore ke alun alun', opts)).toEqual([])
  })

  it('menggunakan nominal bawaan aturan untuk parkir tanpa nominal, namun menghormati nominal eksplisit', () => {
    const tanpaNominal = parseInputCepat('ada parkir', opts)
    expect(tanpaNominal).toHaveLength(1)
    expect(tanpaNominal[0].nominal).toBe(2000)
    expect(tanpaNominal[0].kategoriId).toBe('kat-transportasi-parkir')

    const denganNominal = parseInputCepat('parkir 5k', opts)
    expect(denganNominal).toHaveLength(1)
    expect(denganNominal[0].nominal).toBe(5000)
    expect(denganNominal[0].kategoriId).toBe('kat-transportasi-parkir')
  })

  it('menebak kategori berdasarkan kata kunci subkategori', () => {
    const hasil = parseInputCepat('paketan 50k, jas hujan 45k, dongle 75k', opts)
    expect(hasil.map((h) => h.kategoriId)).toEqual([
      'kat-rumah-paket',
      'kat-belanja-perlengkapan',
      'kat-belanja-gadget',
    ])
  })
})

describe('Manajemen Kategori 2 Tingkat', () => {
  let testDb: ItoCashDB

  beforeEach(async () => {
    testDb = new ItoCashDB(`ItoCashKatTest_${Math.random().toString(36).slice(2)}`)
    await testDb.open()
    await seedDatabaseIfEmpty(testDb)
  })

  it('melarang pengarsipan kategori Biaya Admin', async () => {
    await expect(arsipkanKategori(KATEGORI_BIAYA_ADMIN_ID, testDb)).rejects.toThrow(
      'Kategori Biaya Admin tidak dapat diarsipkan',
    )
  })

  it('dapat menambah, mengubah kata kunci, dan mengarsipkan kategori kustom', async () => {
    const subBaru = await tambahKategori(
      {
        nama: 'Laundry',
        jenis: 'pengeluaran',
        indukId: 'kat-rumah',
        ikon: 'sparkles',
        warna: '#6366F1',
        kataKunci: ['laundry', 'cuci baju'],
      },
      testDb,
    )

    await ubahKategori(subBaru.id, { kataKunci: ['laundry', 'setrika'] }, testDb)
    const updated = await testDb.kategori.get(subBaru.id)
    expect(updated?.kataKunci).toEqual(['laundry', 'setrika'])

    await arsipkanKategori(subBaru.id, testDb)
    const archived = await testDb.kategori.get(subBaru.id)
    expect(archived?.deletedAt).not.toBeNull()
  })
})
