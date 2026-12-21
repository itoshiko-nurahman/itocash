import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ItoCashDB } from '@/db/database'
import { seedDatabaseIfEmpty } from '@/db/seed'
import { simpanAnggaran } from '@/services/anggaranService'
import {
  eksporSemuaDataJson,
  eksporTransaksiCsv,
  hitungStatusPengingatCadangan,
  imporDataJson,
} from '@/services/eksporImporService'
import { catatSetoranTabungan, tambahTargetTabungan } from '@/services/tabunganService'
import { tambahTransaksi } from '@/services/transaksiService'

describe('Ekspor & Impor JSON/CSV (Langkah 6)', () => {
  let dbA: ItoCashDB
  let dbB: ItoCashDB

  beforeEach(async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    dbA = new ItoCashDB(`itocash-export-a-${suffix}`)
    dbB = new ItoCashDB(`itocash-export-b-${suffix}`)
    await seedDatabaseIfEmpty(dbA)
    await seedDatabaseIfEmpty(dbB)
  })

  afterEach(async () => {
    await dbA.delete()
    await dbB.delete()
  })

  it('ekspor lalu impor mode "ganti" mengembalikan data yang sama persis', async () => {
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 25_000,
        tanggal: '2026-12-10',
        waktu: '09:30',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-kafe',
        catatan: 'Kopi susu, ukuran besar',
      },
      dbA,
    )
    await simpanAnggaran({ kategoriId: 'kat-makan', bulan: '2026-12', batas: 600_000 }, dbA)
    const target = await tambahTargetTabungan(
      { nama: 'Dana Darurat', targetNominal: 3_000_000, tenggat: '2027-06-01' },
      dbA,
    )
    await catatSetoranTabungan(
      { targetId: target.id, nominal: 250_000, jenis: 'setor', tanggal: '2026-12-10' },
      dbA,
    )

    const { objek: sebelum, teks } = await eksporSemuaDataJson(dbA)
    await imporDataJson(teks, 'ganti', dbB)
    const { objek: sesudah } = await eksporSemuaDataJson(dbB, { catatWaktu: false })

    expect(sesudah.data).toEqual(sebelum.data)
  })

  it('impor mode "gabung" memenangkan updatedAt terbaru dan menambahkan catatan baru', async () => {
    const { transaksi: trxLama } = await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 15_000,
        tanggal: '2026-12-11',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Versi lama',
      },
      dbA,
    )
    // Salin ke dbB lalu ubah nominal & updatedAt lebih baru di dbA
    const { teks: awal } = await eksporSemuaDataJson(dbA)
    await imporDataJson(awal, 'ganti', dbB)

    await dbA.transaksi.update(trxLama.id, {
      nominal: 18_000,
      catatan: 'Versi terbaru',
      updatedAt: '2099-01-01T00:00:00.000Z',
    })
    const { transaksi: trxBaru } = await tambahTransaksi(
      {
        jenis: 'pemasukan',
        nominal: 500_000,
        tanggal: '2026-12-12',
        dompetId: 'dompet-jago',
        kategoriId: 'kat-pemasukan-honor',
        catatan: 'Honor desain',
      },
      dbA,
    )

    const { teks: baru } = await eksporSemuaDataJson(dbA)
    const ringkasan = await imporDataJson(baru, 'gabung', dbB)

    expect(ringkasan.ditambahkan).toBeGreaterThanOrEqual(1)
    expect(ringkasan.diperbarui).toBeGreaterThanOrEqual(1)

    const diDbB = await dbB.transaksi.get(trxLama.id)
    expect(diDbB?.nominal).toBe(18_000)
    expect(diDbB?.catatan).toBe('Versi terbaru')
    expect(await dbB.transaksi.get(trxBaru.id)).toBeDefined()
  })

  it('menolak berkas JSON rusak atau versi tidak dikenal tanpa mengubah database', async () => {
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 12_000,
        tanggal: '2026-12-15',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Tetap aman',
      },
      dbA,
    )
    const jumlahSebelum = await dbA.transaksi.count()

    await expect(imporDataJson('{bukan json', 'ganti', dbA)).rejects.toThrow(/rusak/i)
    await expect(
      imporDataJson(JSON.stringify({ aplikasi: 'ItoCash', versiSkema: 99, data: {} }), 'ganti', dbA),
    ).rejects.toThrow(/Versi skema/i)
    await expect(
      imporDataJson(JSON.stringify({ aplikasi: 'Lain', versiSkema: 1, data: {} }), 'gabung', dbA),
    ).rejects.toThrow(/bukan cadangan ItoCash/i)

    // Database tetap utuh
    expect(await dbA.transaksi.count()).toBe(jumlahSebelum)
  })

  it('menghasilkan CSV dengan kolom lengkap, escape koma, dan format Rupiah yang benar', async () => {
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 25_000,
        tanggal: '2026-12-14',
        waktu: '14:05',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-kafe',
        catatan: 'Kopi susu, es sedikit',
      },
      dbA,
    )

    const csv = await eksporTransaksiCsv(dbA)
    const lines = csv.replace(/^\uFEFF/, '').split('\r\n')

    expect(lines[0]).toBe(
      'Tanggal,Waktu,Jenis,Kategori Utama,Subkategori,Dompet,Dompet Tujuan,Nominal,Nominal Rupiah,Catatan,Sumber',
    )
    expect(lines).toHaveLength(2)
    expect(lines[1]).toContain('2026-12-14,14:05,pengeluaran,Makan & Minum,Kafe & Kopi,Tunai,,25000,Rp 25.000,"Kopi susu, es sedikit",manual')
  })

  it('memicu pengingat cadangan jika lebih dari 14 hari sejak ekspor terakhir', () => {
    const sekarang = new Date('2026-12-22T00:00:00.000Z')
    expect(
      hitungStatusPengingatCadangan('2026-12-15T00:00:00.000Z', 5, sekarang).perluPengingat,
    ).toBe(false)
    expect(
      hitungStatusPengingatCadangan('2026-12-01T00:00:00.000Z', 5, sekarang),
    ).toEqual({ hariSejakEkspor: 21, perluPengingat: true })
  })
})
