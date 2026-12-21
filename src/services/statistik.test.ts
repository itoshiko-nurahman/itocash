import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { ItoCashDB } from '@/db/database'
import { createDefaultKategori, seedDatabaseIfEmpty } from '@/db/seed'
import { KATEGORI_BIAYA_ADMIN_ID, tambahTransaksi } from '@/services/transaksiService'
import { catatSetoranTabungan, tambahTargetTabungan } from '@/services/tabunganService'
import {
  hitungAgregasiKategori,
  hitungPerbandinganBulanLalu,
  hitungRentangPeriode,
  hitungSeriBulanan,
  hitungSeriHarian,
  hitungTotalPeriode,
} from '@/services/statistikService'
import type { Transaksi } from '@/types/models'

const kategoriBawaan = createDefaultKategori('2026-12-01T00:00:00.000Z')

function buatTrx(
  partial: Partial<Transaksi> & Pick<Transaksi, 'id' | 'jenis' | 'nominal' | 'tanggal'>,
): Transaksi {
  return {
    dompetId: 'dompet-tunai',
    dompetTujuanId: null,
    kategoriId: null,
    catatan: '',
    sumber: 'manual',
    refId: null,
    transferGroupId: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    deletedAt: null,
    ...partial,
  }
}

describe('Statistik & Perbandingan Bulan Lalu (Langkah 5)', () => {
  it('mengagregasi pengeluaran subkategori ke kategori utama dan menyimpan rincian subkategori', () => {
    const trx: Transaksi[] = [
      buatTrx({ id: '1', jenis: 'pengeluaran', nominal: 25_000, tanggal: '2026-12-05', kategoriId: 'kat-makan-kafe' }),
      buatTrx({ id: '2', jenis: 'pengeluaran', nominal: 15_000, tanggal: '2026-12-06', kategoriId: 'kat-makan-harian' }),
      buatTrx({ id: '3', jenis: 'pengeluaran', nominal: 10_000, tanggal: '2026-12-07', kategoriId: 'kat-transportasi-parkir' }),
    ]

    const hasil = hitungAgregasiKategori({
      transaksi: trx,
      kategori: kategoriBawaan,
      mulai: '2026-12-01',
      selesai: '2026-12-31',
      jenis: 'pengeluaran',
    })

    expect(hasil.total).toBe(50_000)
    expect(hasil.items).toHaveLength(2)

    const makan = hasil.items[0]
    expect(makan.kategoriId).toBe('kat-makan')
    expect(makan.nominal).toBe(40_000)
    expect(makan.persen).toBe(80)
    expect(makan.subkategori).toHaveLength(2)
    expect(makan.subkategori[0].kategoriId).toBe('kat-makan-kafe')
    expect(makan.subkategori[0].nominal).toBe(25_000)

    const trans = hasil.items[1]
    expect(trans.kategoriId).toBe('kat-transportasi')
    expect(trans.nominal).toBe(10_000)
    expect(trans.persen).toBe(20)
  })

  it('menjamin total semua grafik sama dengan total Riwayat; transfer tidak dihitung, biaya admin dihitung', () => {
    const trx: Transaksi[] = [
      buatTrx({ id: '1', jenis: 'pengeluaran', nominal: 30_000, tanggal: '2026-12-02', kategoriId: 'kat-makan-harian' }),
      buatTrx({ id: '2', jenis: 'pengeluaran', nominal: 2_500, tanggal: '2026-12-02', kategoriId: KATEGORI_BIAYA_ADMIN_ID }),
      buatTrx({ id: '3', jenis: 'transfer', nominal: 200_000, tanggal: '2026-12-02', dompetTujuanId: 'dompet-jago' }),
      buatTrx({ id: '4', jenis: 'pemasukan', nominal: 500_000, tanggal: '2026-12-03', kategoriId: 'kat-pemasukan-honor' }),
      buatTrx({
        id: '5',
        jenis: 'pengeluaran',
        nominal: 99_000,
        tanggal: '2026-12-04',
        kategoriId: 'kat-hiburan-game',
        deletedAt: '2026-12-04T10:00:00.000Z',
      }),
    ]

    const rentang = hitungRentangPeriode('bulanan', '2026-12-15')
    const totalRiwayat = hitungTotalPeriode(trx, rentang.mulai, rentang.selesai)
    const donatKeluar = hitungAgregasiKategori({
      transaksi: trx,
      kategori: kategoriBawaan,
      mulai: rentang.mulai,
      selesai: rentang.selesai,
      jenis: 'pengeluaran',
    })
    const donatMasuk = hitungAgregasiKategori({
      transaksi: trx,
      kategori: kategoriBawaan,
      mulai: rentang.mulai,
      selesai: rentang.selesai,
      jenis: 'pemasukan',
    })
    const seriHarian = hitungSeriHarian(trx, '2026-12')
    const totalHarianKeluar = seriHarian.reduce((s, d) => s + d.pengeluaran, 0)
    const seriBulanan = hitungSeriBulanan(trx, '2026-12', 6)
    const titikDes = seriBulanan[seriBulanan.length - 1]

    expect(totalRiwayat.pengeluaran).toBe(32_500)
    expect(donatKeluar.total).toBe(totalRiwayat.pengeluaran)
    expect(totalHarianKeluar).toBe(totalRiwayat.pengeluaran)
    expect(titikDes.pengeluaran).toBe(totalRiwayat.pengeluaran)

    expect(totalRiwayat.pemasukan).toBe(500_000)
    expect(donatMasuk.total).toBe(totalRiwayat.pemasukan)
    expect(titikDes.pemasukan).toBe(totalRiwayat.pemasukan)
  })

  it('membagi seri bulanan dan harian dengan tepat sesuai jumlah bulan dan jumlah hari', () => {
    const trx: Transaksi[] = [
      buatTrx({ id: '1', jenis: 'pengeluaran', nominal: 40_000, tanggal: '2026-11-10', kategoriId: 'kat-transportasi-bensin' }),
      buatTrx({ id: '2', jenis: 'pemasukan', nominal: 100_000, tanggal: '2026-11-12', kategoriId: 'kat-pemasukan-kiriman' }),
      buatTrx({ id: '3', jenis: 'pengeluaran', nominal: 15_000, tanggal: '2026-12-01', kategoriId: 'kat-transportasi-parkir' }),
      buatTrx({ id: '4', jenis: 'pengeluaran', nominal: 20_000, tanggal: '2026-12-01', kategoriId: 'kat-transportasi-bensin' }),
      buatTrx({ id: '5', jenis: 'pengeluaran', nominal: 50_000, tanggal: '2026-12-31', kategoriId: 'kat-rumah-kos' }),
    ]

    const bulanan = hitungSeriBulanan(trx, '2026-12', 6)
    expect(bulanan).toHaveLength(6)
    expect(bulanan[4].bulan).toBe('2026-11')
    expect(bulanan[4].pengeluaran).toBe(40_000)
    expect(bulanan[4].pemasukan).toBe(100_000)
    expect(bulanan[5].bulan).toBe('2026-12')
    expect(bulanan[5].pengeluaran).toBe(85_000)

    const harian = hitungSeriHarian(trx, '2026-12')
    expect(harian).toHaveLength(31)
    expect(harian[0].pengeluaran).toBe(35_000)
    expect(harian[1].pengeluaran).toBe(0)
    expect(harian[30].pengeluaran).toBe(50_000)
  })

  it('menghitung selisih dengan bulan lalu dalam rupiah & persen, termasuk saat bulan lalu nol', () => {
    const trx: Transaksi[] = [
      buatTrx({ id: '1', jenis: 'pengeluaran', nominal: 100_000, tanggal: '2026-11-15', kategoriId: 'kat-makan-harian' }),
      buatTrx({ id: '2', jenis: 'pengeluaran', nominal: 125_000, tanggal: '2026-12-10', kategoriId: 'kat-makan-kafe' }),
      buatTrx({ id: '3', jenis: 'pengeluaran', nominal: 50_000, tanggal: '2026-12-11', kategoriId: 'kat-hiburan-game' }),
    ]

    const cmp = hitungPerbandinganBulanLalu({
      transaksi: trx,
      kategori: kategoriBawaan,
      bulanIni: '2026-12',
      jenis: 'pengeluaran',
    })

    expect(cmp.bulanLalu).toBe('2026-11')
    expect(cmp.total.bulanIni).toBe(175_000)
    expect(cmp.total.bulanLalu).toBe(100_000)
    expect(cmp.total.selisihRupiah).toBe(75_000)
    expect(cmp.total.selisihPersen).toBe(75)

    const makan = cmp.perKategori.find((k) => k.kategoriId === 'kat-makan')!
    expect(makan.selisih.selisihRupiah).toBe(25_000)
    expect(makan.selisih.selisihPersen).toBe(25)

    const hiburan = cmp.perKategori.find((k) => k.kategoriId === 'kat-hiburan')!
    expect(hiburan.selisih.bulanLalu).toBe(0)
    expect(hiburan.selisih.selisihRupiah).toBe(50_000)
    expect(hiburan.selisih.selisihPersen).toBeNull()

    const cmpKosongLalu = hitungPerbandinganBulanLalu({
      transaksi: [
        buatTrx({ id: '9', jenis: 'pengeluaran', nominal: 40_000, tanggal: '2026-12-12', kategoriId: 'kat-transportasi-bensin' }),
      ],
      kategori: kategoriBawaan,
      bulanIni: '2026-12',
      jenis: 'pengeluaran',
    })
    expect(cmpKosongLalu.total.selisihRupiah).toBe(40_000)
    expect(cmpKosongLalu.total.selisihPersen).toBeNull()
  })

  it('tidak menghitung transfer maupun setoran tabungan sebagai pengeluaran/pemasukan di database', async () => {
    const testDb = new ItoCashDB(`itocash-stat-test-${Date.now()}`)
    await seedDatabaseIfEmpty(testDb)

    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 20_000,
        tanggal: '2026-12-10',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Nasi padang',
      },
      testDb,
    )
    await tambahTransaksi(
      {
        jenis: 'transfer',
        nominal: 150_000,
        tanggal: '2026-12-10',
        dompetId: 'dompet-jago',
        dompetTujuanId: 'dompet-dana',
        catatan: 'Top up DANA',
        biayaAdmin: 0,
      },
      testDb,
    )
    const target = await tambahTargetTabungan(
      { nama: 'Laptop Baru', targetNominal: 5_000_000, tenggat: null },
      testDb,
    )
    await catatSetoranTabungan(
      { targetId: target.id, nominal: 500_000, jenis: 'setor', tanggal: '2026-12-10' },
      testDb,
    )

    const semuaTrx = await testDb.transaksi.filter((t) => t.deletedAt === null).toArray()
    const total = hitungTotalPeriode(semuaTrx, '2026-12-01', '2026-12-31')
    expect(total.pengeluaran).toBe(20_000)
    expect(total.pemasukan).toBe(0)

    await testDb.delete()
  })
})
