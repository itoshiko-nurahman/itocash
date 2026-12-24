import { beforeEach, describe, expect, it } from 'vitest'
import 'fake-indexeddb/auto'
import { ItoCashDB } from '@/db/database'
import { seedDatabaseIfEmpty } from '@/db/seed'
import { hitungRingkasanBulan, hitungSaldoDompet, sesuaikanSaldoDompet } from '@/services/dompetService'
import { buatFilterRiwayatDefault, filterTransaksiRiwayat } from '@/services/riwayatFilter'
import { hitungTotalDisisihkan, tambahTargetTabungan } from '@/services/tabunganService'
import { hapusTransaksi, tambahTransaksi } from '@/services/transaksiService'
import { getCurrentMonthIso, getTodayIso } from '@/utils/format'

let testDb: ItoCashDB

beforeEach(async () => {
  testDb = new ItoCashDB(`ItoCashSesuaiTest_${Math.random().toString(36).slice(2)}`)
  await seedDatabaseIfEmpty(testDb)
})

async function saldoTunai() {
  const trx = await testDb.transaksi.filter((t) => t.deletedAt === null).toArray()
  return hitungSaldoDompet((await testDb.dompet.get('dompet-tunai'))!, trx)
}

describe('penyesuaian saldo dompet', () => {
  it('mencatat tiap perubahan tanpa mengubah saldo awal, pemasukan, atau pengeluaran', async () => {
    await sesuaikanSaldoDompet('dompet-tunai', 100_000, testDb)
    await tambahTransaksi(
      { jenis: 'pengeluaran', nominal: 20_000, tanggal: getTodayIso(), dompetId: 'dompet-tunai', kategoriId: 'kat-makan-kafe', catatan: '' },
      testDb,
    )
    await sesuaikanSaldoDompet('dompet-tunai', 65_000, testDb)
    await sesuaikanSaldoDompet('dompet-tunai', 65_000, testDb)

    const semua = await testDb.transaksi.toArray()
    const catatan = semua.filter((t) => t.jenis === 'penyesuaian')
    expect(catatan.map((t) => t.nominal).sort((a, b) => a - b)).toEqual([-15_000, 100_000])
    expect(await saldoTunai()).toBe(65_000)
    expect((await testDb.dompet.get('dompet-tunai'))!.saldoAwal).toBe(0)
    expect(hitungRingkasanBulan(semua, getCurrentMonthIso())).toMatchObject({ pemasukan: 0, pengeluaran: 20_000 })

    await hapusTransaksi(catatan.find((t) => t.nominal === -15_000)!.id, testDb)
    expect(await saldoTunai()).toBe(80_000)
  })

  it('bisa dicari di Riwayat lewat nama dan nominal saat saldo turun', async () => {
    await sesuaikanSaldoDompet('dompet-tunai', -15_000, testDb)
    const cari = async (kueri: string) =>
      filterTransaksiRiwayat({
        transaksi: await testDb.transaksi.toArray(),
        kategori: [],
        dompet: [],
        filter: { ...buatFilterRiwayatDefault(), kueri },
        hariIni: getTodayIso(),
      }).items.length
    expect(await cari('penyesuaian')).toBe(1)
    expect(await cari('15.000')).toBe(1)
  })
})

describe('uang yang disisihkan', () => {
  it('menjumlahkan setoran target aktif tanpa mengubah saldo dompet', async () => {
    await sesuaikanSaldoDompet('dompet-tunai', 2_000_000, testDb)
    await tambahTargetTabungan({ nama: 'Skripsi', targetNominal: 500_000, tenggat: null, setoranAwal: 500_000 }, testDb)
    await tambahTargetTabungan({ nama: 'Darurat', targetNominal: 1_000_000, tenggat: null, setoranAwal: 300_000 }, testDb)
    await tambahTargetTabungan({ nama: 'Laptop', targetNominal: 5_000_000, tenggat: null }, testDb)

    const target = await testDb.targetTabungan.toArray()
    const setoran = await testDb.setoranTabungan.toArray()
    expect(hitungTotalDisisihkan(target, setoran)).toBe(800_000)
    expect(target.find((t) => t.nama === 'Skripsi')!.selesai).toBe(true)
    expect(await saldoTunai()).toBe(2_000_000)
  })
})
