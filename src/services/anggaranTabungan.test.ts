import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { ItoCashDB } from '@/db/database'
import { seedDatabaseIfEmpty } from '@/db/seed'
import {
  cekPeringatanAnggaran,
  hitungRingkasanAnggaranBulan,
  hitungSisaHariBulan,
  KATEGORI_TOTAL_ANGGARAN_ID,
  simpanAnggaran,
  tentukanStatusAnggaran,
} from '@/services/anggaranService'
import {
  catatSetoranTabungan,
  hitungProgresTarget,
  tambahTargetTabungan,
} from '@/services/tabunganService'
import { hitungRingkasanBulan } from '@/services/dompetService'
import { KATEGORI_BIAYA_ADMIN_ID, tambahTransaksi } from '@/services/transaksiService'

describe('Anggaran Bulanan & Sisa Aman Per Hari (Langkah 4)', () => {
  let testDb: ItoCashDB

  beforeEach(async () => {
    testDb = new ItoCashDB(`ItoCashAnggaranTest_${Math.random().toString(36).slice(2)}`)
    await testDb.open()
    await seedDatabaseIfEmpty(testDb)
  })

  it('menentukan status ambang anggaran (Normal, Hati-hati >=80%, Melebihi >100%)', () => {
    expect(tentukanStatusAnggaran(79000, 100000)).toBe('normal')
    expect(tentukanStatusAnggaran(80000, 100000)).toBe('hati-hati')
    expect(tentukanStatusAnggaran(100000, 100000)).toBe('hati-hati')
    expect(tentukanStatusAnggaran(100001, 100000)).toBe('melebihi')
  })

  it('menghitung pengeluaran subkategori ke kategori induk, mengecualikan transfer & Biaya Admin tanpa anggaran', async () => {
    await simpanAnggaran({ kategoriId: 'kat-makan', bulan: '2026-12', batas: 500000 }, testDb)

    // 2 transaksi subkategori di bawah Makan & Minum
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 200000,
        tanggal: '2026-12-10',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-kafe',
        catatan: 'Kopi',
      },
      testDb,
    )
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 200000,
        tanggal: '2026-12-12',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Nasi padang',
      },
      testDb,
    )

    // Transfer dengan Biaya Admin (tidak boleh masuk total anggaran karena Biaya Admin tidak punya anggaran)
    await tambahTransaksi(
      {
        jenis: 'transfer',
        nominal: 300000,
        biayaAdmin: 2500,
        tanggal: '2026-12-15',
        dompetId: 'dompet-bpd-diy',
        dompetTujuanId: 'dompet-jago',
        catatan: 'Transfer rutin',
      },
      testDb,
    )

    const [anggaranAktif, kategoriAktif, transaksiAktif] = await Promise.all([
      testDb.anggaran.toArray(),
      testDb.kategori.toArray(),
      testDb.transaksi.toArray(),
    ])

    const ringkasan = hitungRingkasanAnggaranBulan({
      bulan: '2026-12',
      anggaranAktif,
      kategoriAktif,
      transaksiAktif,
      hariIniIso: '2026-12-22', // 31 - 22 + 1 = 10 hari tersisa
    })

    const makan = ringkasan.daftarKategori.find((k) => k.kategori.id === 'kat-makan')!
    expect(makan.terpakai).toBe(400000)
    expect(makan.persen).toBe(80)
    expect(makan.status).toBe('hati-hati')

    expect(ringkasan.terpakaiTotal).toBe(400000)
    expect(ringkasan.batasTotal).toBe(500000)
    expect(ringkasan.sisaHari).toBe(10)
    expect(ringkasan.sisaAmanPerHari).toBe(10000)
    expect(ringkasan.melebihiAnggaran).toBe(false)

    // Jika Biaya Admin diberi anggaran sendiri, baru ikut terhitung di total
    await simpanAnggaran({ kategoriId: KATEGORI_BIAYA_ADMIN_ID, bulan: '2026-12', batas: 20000 }, testDb)
    const anggaranDenganAdmin = await testDb.anggaran.toArray()
    const ringkasanDenganAdmin = hitungRingkasanAnggaranBulan({
      bulan: '2026-12',
      anggaranAktif: anggaranDenganAdmin,
      kategoriAktif,
      transaksiAktif,
      hariIniIso: '2026-12-22',
    })
    expect(ringkasanDenganAdmin.terpakaiTotal).toBe(402500)
  })

  it('menghitung sisa aman per hari pada hari terakhir bulan dan saat anggaran sudah melebihi', async () => {
    expect(hitungSisaHariBulan('2026-12', '2026-12-31')).toBe(1)

    await simpanAnggaran(
      { kategoriId: KATEGORI_TOTAL_ANGGARAN_ID, bulan: '2026-12', batas: 300000 },
      testDb,
    )
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 250000,
        tanggal: '2026-12-31',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Belanja akhir tahun',
      },
      testDb,
    )

    const [anggaranAktif, kategoriAktif, transaksiAktif] = await Promise.all([
      testDb.anggaran.toArray(),
      testDb.kategori.toArray(),
      testDb.transaksi.toArray(),
    ])

    // Hari terakhir bulan -> sisa 50.000 / 1 hari = 50.000
    const hariTerakhir = hitungRingkasanAnggaranBulan({
      bulan: '2026-12',
      anggaranAktif,
      kategoriAktif,
      transaksiAktif,
      hariIniIso: '2026-12-31',
    })
    expect(hariTerakhir.sisaHari).toBe(1)
    expect(hariTerakhir.sisaAmanPerHari).toBe(50000)

    // Tambah pengeluaran agar melebihi anggaran -> sisaAmanPerHari harus null (bukan negatif)
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 100000,
        tanggal: '2026-12-31',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-belanja-bulanan',
        catatan: 'Tambahan',
      },
      testDb,
    )

    const trxTerbaru = await testDb.transaksi.toArray()
    const over = hitungRingkasanAnggaranBulan({
      bulan: '2026-12',
      anggaranAktif,
      kategoriAktif,
      transaksiAktif: trxTerbaru,
      hariIniIso: '2026-12-31',
    })
    expect(over.melebihiAnggaran).toBe(true)
    expect(over.sisaAmanPerHari).toBeNull()
    expect(over.statusTotal).toBe('melebihi')
  })

  it('memisahkan perhitungan antar bulan yang berbeda dan memicu peringatan 80% serta 100%', async () => {
    await simpanAnggaran({ kategoriId: 'kat-makan', bulan: '2026-11', batas: 100000 }, testDb)
    await simpanAnggaran({ kategoriId: 'kat-makan', bulan: '2026-12', batas: 100000 }, testDb)

    // Transaksi di November tidak boleh mempengaruhi Desember
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 90000,
        tanggal: '2026-11-20',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Makan Nov',
      },
      testDb,
    )

    const [anggaranAktif, kategoriAktif, transaksiAktif] = await Promise.all([
      testDb.anggaran.toArray(),
      testDb.kategori.toArray(),
      testDb.transaksi.toArray(),
    ])

    const desember = hitungRingkasanAnggaranBulan({
      bulan: '2026-12',
      anggaranAktif,
      kategoriAktif,
      transaksiAktif,
      hariIniIso: '2026-12-15',
    })
    expect(desember.terpakaiTotal).toBe(0)

    // Tambah pengeluaran 85.000 di Desember -> peringatan Hati-hati (85%)
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 85000,
        tanggal: '2026-12-15',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-kafe',
        catatan: 'Kafe Des',
      },
      testDb,
    )
    const warn80 = await cekPeringatanAnggaran('2026-12', ['kat-makan-kafe'], testDb)
    expect(warn80?.status).toBe('hati-hati')
    expect(warn80?.persen).toBe(85)

    // Tambah lagi 25.000 -> 110% (melebihi)
    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 25000,
        tanggal: '2026-12-16',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Makan Des',
      },
      testDb,
    )
    const warn100 = await cekPeringatanAnggaran('2026-12', ['kat-makan-harian'], testDb)
    expect(warn100?.status).toBe('melebihi')
    expect(warn100?.persen).toBe(110)
  })
})

describe('Target Tabungan & Setoran (Langkah 4)', () => {
  let testDb: ItoCashDB

  beforeEach(async () => {
    testDb = new ItoCashDB(`ItoCashTabunganTest_${Math.random().toString(36).slice(2)}`)
    await testDb.open()
    await seedDatabaseIfEmpty(testDb)
  })

  it('mencatat setor & tarik di setoranTabungan tanpa menambah pengeluaran bulanan', async () => {
    const target = await tambahTargetTabungan(
      {
        nama: 'Dana Darurat',
        targetNominal: 1000000,
        tenggat: '2027-06-01',
      },
      testDb,
    )

    await catatSetoranTabungan(
      {
        targetId: target.id,
        jenis: 'setor',
        nominal: 400000,
        tanggal: '2026-12-20',
        catatan: 'Sisihkan honor',
      },
      testDb,
    )

    await catatSetoranTabungan(
      {
        targetId: target.id,
        jenis: 'tarik',
        nominal: 100000,
        tanggal: '2026-12-22',
        catatan: 'Keperluan mendadak',
      },
      testDb,
    )

    const setoran = await testDb.setoranTabungan.toArray()
    expect(setoran).toHaveLength(2)

    const progres = hitungProgresTarget(target, setoran)
    expect(progres.terkumpul).toBe(300000)
    expect(progres.sisaKurang).toBe(700000)
    expect(progres.persen).toBe(30)
    expect(progres.tercapai).toBe(false)

    // Menarik melebihi dana terkumpul harus ditolak
    await expect(
      catatSetoranTabungan(
        { targetId: target.id, jenis: 'tarik', nominal: 350000, tanggal: '2026-12-22' },
        testDb,
      ),
    ).rejects.toThrow('Nominal penarikan melebihi dana yang sudah terkumpul')

    // Setoran tabungan tidak tercatat sebagai pengeluaran di tabel transaksi
    const transaksi = await testDb.transaksi.toArray()
    expect(transaksi).toHaveLength(0)
    expect(hitungRingkasanBulan(transaksi, '2026-12').pengeluaran).toBe(0)
  })
})
