import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { ItoCashDB } from '@/db/database'
import { seedDatabaseIfEmpty } from '@/db/seed'
import { hitungSaldoDompet } from '@/services/dompetService'
import { eksporSemuaDataJson, imporDataJson } from '@/services/eksporImporService'
import { buatDataSinkronKosong, gabungkanRekaman } from '@/services/sinkronService'
import {
  hapusPembayaran,
  hapusUtang,
  hitungRingkasanUtang,
  hitungStatusUtang,
  kelompokkanPerOrang,
  tambahPembayaran,
  tambahUtang,
  ubahUtang,
} from '@/services/utangService'
import type { PembayaranUtang, Utang } from '@/types/models'

const HARI_INI = '2026-12-22'

async function aktif(db: ItoCashDB): Promise<{ utang: Utang[]; bayar: PembayaranUtang[] }> {
  return {
    utang: await db.utang.filter((u) => u.deletedAt === null).toArray(),
    bayar: await db.pembayaranUtang.filter((p) => p.deletedAt === null).toArray(),
  }
}

describe('Hutang Piutang', () => {
  let testDb: ItoCashDB

  beforeEach(async () => {
    testDb = new ItoCashDB(`ItoCashUtangTest_${Math.random().toString(36).slice(2)}`)
    await testDb.open()
    await seedDatabaseIfEmpty(testDb)
  })

  it('menghitung terbayar, sisa, dan lunas dari pembayaran bertahap', async () => {
    const u = await tambahUtang(
      { jenis: 'hutang', nama: 'Budi', nominal: 100000, tanggal: '2026-12-01' },
      testDb,
    )
    await tambahPembayaran({ utangId: u.id, nominal: 30000, tanggal: '2026-12-05' }, testDb)

    let data = await aktif(testDb)
    let status = hitungStatusUtang(data.utang[0]!, data.bayar, HARI_INI)
    expect(status.terbayar).toBe(30000)
    expect(status.sisa).toBe(70000)
    expect(status.persen).toBe(30)
    expect(status.lunas).toBe(false)

    await tambahPembayaran({ utangId: u.id, nominal: 70000, tanggal: '2026-12-10' }, testDb)
    data = await aktif(testDb)
    status = hitungStatusUtang(data.utang[0]!, data.bayar, HARI_INI)
    expect(status.sisa).toBe(0)
    expect(status.lunas).toBe(true)
    expect(status.selisihHariJatuhTempo).toBeNull()
  })

  it('menolak pembayaran melebihi sisa, nominal nol, dan nama kosong', async () => {
    const u = await tambahUtang(
      { jenis: 'piutang', nama: 'Sari', nominal: 50000, tanggal: '2026-12-01' },
      testDb,
    )
    await expect(
      tambahPembayaran({ utangId: u.id, nominal: 60000, tanggal: '2026-12-02' }, testDb),
    ).rejects.toThrow(/melebihi sisa/i)
    await expect(
      tambahPembayaran({ utangId: u.id, nominal: 0, tanggal: '2026-12-02' }, testDb),
    ).rejects.toThrow(/lebih dari 0/i)
    await expect(
      tambahUtang({ jenis: 'hutang', nama: '   ', nominal: 1000, tanggal: '2026-12-01' }, testDb),
    ).rejects.toThrow(/nama/i)
    await expect(
      tambahUtang(
        {
          jenis: 'hutang',
          nama: 'A',
          nominal: 1000,
          tanggal: '2026-12-10',
          jatuhTempo: '2026-12-01',
        },
        testDb,
      ),
    ).rejects.toThrow(/jatuh tempo/i)
  })

  it('menandai jatuh tempo: terlambat, hari ini, dan masih lama', async () => {
    const telat = await tambahUtang(
      {
        jenis: 'hutang',
        nama: 'A',
        nominal: 1000,
        tanggal: '2026-12-01',
        jatuhTempo: '2026-12-20',
      },
      testDb,
    )
    const hariIni = await tambahUtang(
      {
        jenis: 'hutang',
        nama: 'B',
        nominal: 1000,
        tanggal: '2026-12-01',
        jatuhTempo: HARI_INI,
      },
      testDb,
    )
    const nanti = await tambahUtang(
      {
        jenis: 'hutang',
        nama: 'C',
        nominal: 1000,
        tanggal: '2026-12-01',
        jatuhTempo: '2026-12-25',
      },
      testDb,
    )
    const { bayar } = await aktif(testDb)
    expect(hitungStatusUtang(telat, bayar, HARI_INI).selisihHariJatuhTempo).toBe(2)
    expect(hitungStatusUtang(hariIni, bayar, HARI_INI).selisihHariJatuhTempo).toBe(0)
    expect(hitungStatusUtang(nanti, bayar, HARI_INI).selisihHariJatuhTempo).toBe(-3)
  })

  it('mengelompokkan per orang tanpa membedakan huruf besar/kecil dan menghitung nilai bersih', async () => {
    await tambahUtang({ jenis: 'hutang', nama: 'Budi', nominal: 100000, tanggal: '2026-12-01' }, testDb)
    await tambahUtang({ jenis: 'piutang', nama: ' budi ', nominal: 40000, tanggal: '2026-12-02' }, testDb)
    await tambahUtang({ jenis: 'piutang', nama: 'Sari', nominal: 25000, tanggal: '2026-12-03' }, testDb)

    const { utang, bayar } = await aktif(testDb)
    const ringkasan = hitungRingkasanUtang(utang, bayar, HARI_INI)
    expect(ringkasan.totalHutang).toBe(100000)
    expect(ringkasan.totalPiutang).toBe(65000)

    const kelompok = kelompokkanPerOrang(utang, bayar, HARI_INI)
    expect(kelompok).toHaveLength(2)
    const budi = kelompok.find((k) => k.kunci === 'budi')!
    expect(budi.daftar).toHaveLength(2)
    expect(budi.hutangSisa).toBe(100000)
    expect(budi.piutangSisa).toBe(40000)
    expect(budi.bersih).toBe(-60000)
    const sari = kelompok.find((k) => k.kunci === 'sari')!
    expect(sari.bersih).toBe(25000)
    // Urut dari nilai bersih terbesar (mutlak)
    expect(kelompok[0]!.kunci).toBe('budi')
  })

  it('tidak mengubah saldo dompet jika opsi "ikut ubah saldo" mati', async () => {
    await tambahUtang({ jenis: 'hutang', nama: 'Budi', nominal: 100000, tanggal: '2026-12-01' }, testDb)
    const dompet = (await testDb.dompet.get('dompet-tunai'))!
    const { utang, bayar } = await aktif(testDb)
    expect(hitungSaldoDompet(dompet, [], utang, bayar)).toBe(dompet.saldoAwal)
  })

  it('hutang yang mengubah saldo: pinjaman menambah, cicilan mengurangi', async () => {
    const u = await tambahUtang(
      {
        jenis: 'hutang',
        nama: 'Budi',
        nominal: 100000,
        tanggal: '2026-12-01',
        pengaruhiSaldo: true,
        dompetId: 'dompet-tunai',
      },
      testDb,
    )
    const dompet = (await testDb.dompet.get('dompet-tunai'))!
    let data = await aktif(testDb)
    expect(hitungSaldoDompet(dompet, [], data.utang, data.bayar)).toBe(dompet.saldoAwal + 100000)

    await tambahPembayaran(
      {
        utangId: u.id,
        nominal: 40000,
        tanggal: '2026-12-05',
        pengaruhiSaldo: true,
        dompetId: 'dompet-tunai',
      },
      testDb,
    )
    data = await aktif(testDb)
    expect(hitungSaldoDompet(dompet, [], data.utang, data.bayar)).toBe(dompet.saldoAwal + 60000)
  })

  it('piutang yang mengubah saldo: pinjaman mengurangi, penerimaan menambah; dompet lain tidak terpengaruh', async () => {
    const u = await tambahUtang(
      {
        jenis: 'piutang',
        nama: 'Sari',
        nominal: 50000,
        tanggal: '2026-12-01',
        pengaruhiSaldo: true,
        dompetId: 'dompet-tunai',
      },
      testDb,
    )
    const tunai = (await testDb.dompet.get('dompet-tunai'))!
    const jago = (await testDb.dompet.get('dompet-jago'))!
    let data = await aktif(testDb)
    expect(hitungSaldoDompet(tunai, [], data.utang, data.bayar)).toBe(tunai.saldoAwal - 50000)
    expect(hitungSaldoDompet(jago, [], data.utang, data.bayar)).toBe(jago.saldoAwal)

    // Pembayaran masuk ke dompet lain
    await tambahPembayaran(
      {
        utangId: u.id,
        nominal: 20000,
        tanggal: '2026-12-06',
        pengaruhiSaldo: true,
        dompetId: 'dompet-jago',
      },
      testDb,
    )
    data = await aktif(testDb)
    expect(hitungSaldoDompet(tunai, [], data.utang, data.bayar)).toBe(tunai.saldoAwal - 50000)
    expect(hitungSaldoDompet(jago, [], data.utang, data.bayar)).toBe(jago.saldoAwal + 20000)
  })

  it('mewajibkan dompet valid saat opsi saldo dinyalakan', async () => {
    await expect(
      tambahUtang(
        {
          jenis: 'hutang',
          nama: 'Budi',
          nominal: 1000,
          tanggal: '2026-12-01',
          pengaruhiSaldo: true,
          dompetId: null,
        },
        testDb,
      ),
    ).rejects.toThrow(/pilih dompet/i)
    await expect(
      tambahUtang(
        {
          jenis: 'hutang',
          nama: 'Budi',
          nominal: 1000,
          tanggal: '2026-12-01',
          pengaruhiSaldo: true,
          dompetId: 'tidak-ada',
        },
        testDb,
      ),
    ).rejects.toThrow(/dompet/i)
  })

  it('hapus catatan ikut menghapus (soft delete) pembayarannya dan memulihkan saldo', async () => {
    const u = await tambahUtang(
      {
        jenis: 'hutang',
        nama: 'Budi',
        nominal: 100000,
        tanggal: '2026-12-01',
        pengaruhiSaldo: true,
        dompetId: 'dompet-tunai',
      },
      testDb,
    )
    await tambahPembayaran(
      {
        utangId: u.id,
        nominal: 10000,
        tanggal: '2026-12-02',
        pengaruhiSaldo: true,
        dompetId: 'dompet-tunai',
      },
      testDb,
    )
    await hapusUtang(u.id, testDb)

    const semuaUtang = await testDb.utang.toArray()
    const semuaBayar = await testDb.pembayaranUtang.toArray()
    expect(semuaUtang[0]!.deletedAt).not.toBeNull()
    expect(semuaBayar[0]!.deletedAt).not.toBeNull()

    const data = await aktif(testDb)
    const dompet = (await testDb.dompet.get('dompet-tunai'))!
    expect(data.utang).toHaveLength(0)
    expect(hitungSaldoDompet(dompet, [], data.utang, data.bayar)).toBe(dompet.saldoAwal)
  })

  it('menghapus satu pembayaran mengembalikan sisa; tidak bisa menurunkan nominal di bawah terbayar', async () => {
    const u = await tambahUtang(
      { jenis: 'hutang', nama: 'Budi', nominal: 100000, tanggal: '2026-12-01' },
      testDb,
    )
    const p = await tambahPembayaran({ utangId: u.id, nominal: 60000, tanggal: '2026-12-02' }, testDb)

    await expect(
      ubahUtang(
        u.id,
        { jenis: 'hutang', nama: 'Budi', nominal: 50000, tanggal: '2026-12-01' },
        testDb,
      ),
    ).rejects.toThrow(/lebih kecil/i)

    await hapusPembayaran(p.id, testDb)
    const data = await aktif(testDb)
    expect(hitungStatusUtang(data.utang[0]!, data.bayar, HARI_INI).sisa).toBe(100000)
  })

  it('menggabungkan data hutang piutang dari perangkat lain (updatedAt terbaru menang)', () => {
    const lama: Utang = {
      id: 'u1',
      jenis: 'hutang',
      nama: 'Budi',
      nominal: 1000,
      tanggal: '2026-12-01',
      jatuhTempo: null,
      catatan: '',
      dompetId: null,
      pengaruhiSaldo: false,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      deletedAt: null,
    }
    const baru: Utang = { ...lama, nominal: 2000, updatedAt: '2026-12-02T00:00:00.000Z' }
    const gabung = gabungkanRekaman([lama], [baru], 'id')
    expect(gabung.hasil[0]!.nominal).toBe(2000)
    expect(gabung.dariJauhDiperbarui).toHaveLength(1)
    expect(buatDataSinkronKosong().utang).toEqual([])
    expect(buatDataSinkronKosong().pembayaranUtang).toEqual([])
  })

  it('ekspor lalu impor (mode ganti) mempertahankan hutang piutang', async () => {
    const u = await tambahUtang(
      { jenis: 'piutang', nama: 'Sari', nominal: 50000, tanggal: '2026-12-01' },
      testDb,
    )
    await tambahPembayaran({ utangId: u.id, nominal: 10000, tanggal: '2026-12-03' }, testDb)
    const { teks } = await eksporSemuaDataJson(testDb, { catatWaktu: false })

    const dbBaru = new ItoCashDB(`ItoCashUtangImpor_${Math.random().toString(36).slice(2)}`)
    await dbBaru.open()
    await imporDataJson(teks, 'ganti', dbBaru)
    expect(await dbBaru.utang.count()).toBe(1)
    expect(await dbBaru.pembayaranUtang.count()).toBe(1)
  })

  it('cadangan lama tanpa tabel hutang piutang tetap bisa diimpor', async () => {
    const { objek } = await eksporSemuaDataJson(testDb, { catatWaktu: false })
    const data = { ...objek.data } as Record<string, unknown>
    delete data.utang
    delete data.pembayaranUtang
    const teksLama = JSON.stringify({ ...objek, data })

    const dbBaru = new ItoCashDB(`ItoCashUtangLama_${Math.random().toString(36).slice(2)}`)
    await dbBaru.open()
    const ringkasan = await imporDataJson(teksLama, 'ganti', dbBaru)
    expect(ringkasan.totalDiproses).toBeGreaterThan(0)
    expect(await dbBaru.utang.count()).toBe(0)
  })
})
