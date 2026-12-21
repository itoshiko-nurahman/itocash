import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ItoCashDB } from '@/db/database'
import { seedDatabaseIfEmpty } from '@/db/seed'
import {
  buatDataSinkronKosong,
  gabungkanRekaman,
  jalankanSinkron,
  pecahDataKeBatch,
  tesKoneksiSinkron,
  type DataSinkron,
  type FetchLike,
} from '@/services/sinkronService'
import { tambahTransaksi } from '@/services/transaksiService'
import type { Transaksi } from '@/types/models'

function buatMockServer(tokenValid: string) {
  const store: DataSinkron = buatDataSinkronKosong()
  const jumlahPushDipanggil = { count: 0, ukuranBatch: [] as number[] }

  const fetchMock: FetchLike = async (_url, init) => {
    const body = JSON.parse(String(init?.body || '{}')) as {
      action: string
      token?: string
      data?: Partial<DataSinkron>
    }

    if (body.token !== tokenValid) {
      return new Response(JSON.stringify({ ok: false, error: 'Akses ditolak' }), { status: 200 })
    }

    const now = new Date().toISOString()

    if (body.action === 'ping') {
      return new Response(JSON.stringify({ ok: true, serverTime: now, versi: 1 }), { status: 200 })
    }

    if (body.action === 'pull') {
      return new Response(JSON.stringify({ ok: true, serverTime: now, data: store }), {
        status: 200,
      })
    }

    if (body.action === 'push') {
      jumlahPushDipanggil.count++
      const incoming = body.data ?? {}
      let batchCount = 0
      for (const key of Object.keys(store) as (keyof DataSinkron)[]) {
        const arr = (incoming[key] ?? []) as { id?: string; kunci?: string; updatedAt?: string }[]
        batchCount += arr.length
        const keyField = key === 'pengaturan' ? 'kunci' : 'id'
        const current = store[key] as { id?: string; kunci?: string; updatedAt?: string }[]
        const map = new Map(current.map((x) => [x[keyField], x]))
        for (const item of arr) {
          const k = item[keyField]
          const lama = map.get(k)
          if (!lama || (item.updatedAt ?? '') > (lama.updatedAt ?? '')) {
            map.set(k, item)
          }
        }
        ;(store[key] as unknown[]) = Array.from(map.values())
      }
      jumlahPushDipanggil.ukuranBatch.push(batchCount)
      return new Response(JSON.stringify({ ok: true, serverTime: now }), { status: 200 })
    }

    return new Response(JSON.stringify({ ok: false, error: 'Aksi tidak dikenal' }), { status: 200 })
  }

  return { store, fetchMock, jumlahPushDipanggil }
}

function buatTrx(id: string, nominal: number, updatedAt: string, deletedAt: string | null = null): Transaksi {
  return {
    id,
    jenis: 'pengeluaran',
    nominal,
    tanggal: '2026-12-10',
    dompetId: 'dompet-tunai',
    dompetTujuanId: null,
    kategoriId: 'kat-makan-harian',
    catatan: `Trx ${id}`,
    sumber: 'manual',
    refId: null,
    transferGroupId: null,
    createdAt: '2026-12-10T01:00:00.000Z',
    updatedAt,
    deletedAt,
  }
}

describe('Sinkron Google Sheets (Tahap 2)', () => {
  let testDb: ItoCashDB

  beforeEach(async () => {
    testDb = new ItoCashDB(`itocash-sync-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
    await seedDatabaseIfEmpty(testDb)
  })

  afterEach(async () => {
    await testDb.delete()
  })

  it('menggabungkan rekaman: lokal lebih baru, jauh lebih baru, dan soft-delete vs ubah', () => {
    const lokal: Transaksi[] = [
      // Lokal lebih baru
      buatTrx('t1', 20_000, '2026-12-10T10:00:00.000Z'),
      // Jauh lebih baru
      buatTrx('t2', 15_000, '2026-12-10T08:00:00.000Z'),
      // Hapus (soft-delete) lebih baru di jauh vs ubah lama di lokal
      buatTrx('t3', 30_000, '2026-12-10T07:00:00.000Z', null),
      // Hanya ada di lokal
      buatTrx('t4', 10_000, '2026-12-10T09:00:00.000Z'),
    ]

    const jauh: Transaksi[] = [
      buatTrx('t1', 18_000, '2026-12-10T09:00:00.000Z'),
      buatTrx('t2', 25_000, '2026-12-10T11:00:00.000Z'),
      buatTrx('t3', 30_000, '2026-12-10T12:00:00.000Z', '2026-12-10T12:00:00.000Z'),
      buatTrx('t5', 50_000, '2026-12-10T09:30:00.000Z'),
    ]

    const res = gabungkanRekaman(lokal, jauh, 'id')
    const byId = new Map(res.hasil.map((x) => [x.id, x]))

    expect(byId.get('t1')?.nominal).toBe(20_000) // lokal menang
    expect(byId.get('t2')?.nominal).toBe(25_000) // jauh menang
    expect(byId.get('t3')?.deletedAt).toBe('2026-12-10T12:00:00.000Z') // soft-delete terbaru menang
    expect(byId.get('t4')?.nominal).toBe(10_000) // lokal baru
    expect(byId.get('t5')?.nominal).toBe(50_000) // jauh baru

    expect(res.perluDorongKeJauh.map((x) => x.id).sort()).toEqual(['t1', 't4'])
    expect(res.dariJauhDitambah.map((x) => x.id)).toEqual(['t5'])
    expect(res.dariJauhDiperbarui.map((x) => x.id).sort()).toEqual(['t2', 't3'])
  })

  it('bersifat idempoten: sinkron dua kali berturut-turut tidak mengubah hasil dan push kedua 0', async () => {
    const tokenUji = 'TOKEN-SINTETIS-UJI-1234567890-ABCDE'
    const { fetchMock, jumlahPushDipanggil } = buatMockServer(tokenUji)

    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 22_000,
        tanggal: '2026-12-10',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Bakso',
      },
      testDb,
    )

    const s1 = await jalankanSinkron({
      url: 'https://mock.local/exec',
      token: tokenUji,
      dbInstance: testDb,
      fetchFn: fetchMock,
    })
    expect(s1.status).toBe('selesai')
    expect(jumlahPushDipanggil.count).toBeGreaterThan(0)

    const pushSetelahPertama = jumlahPushDipanggil.count
    const s2 = await jalankanSinkron({
      url: 'https://mock.local/exec',
      token: tokenUji,
      dbInstance: testDb,
      fetchFn: fetchMock,
    })
    expect(s2.status).toBe('selesai')
    expect(s2.ringkasan.akanTarikBaru).toBe(0)
    expect(s2.ringkasan.akanPerbaruiLokal).toBe(0)
    expect(s2.ringkasan.akanDorongKeJauh).toBe(0)
    expect(jumlahPushDipanggil.count).toBe(pushSetelahPertama)
  })

  it('memecah batch besar sesuai batas ukuran batch per permintaan push', async () => {
    const data = buatDataSinkronKosong()
    for (let i = 0; i < 450; i++) {
      data.transaksi.push(buatTrx(`batch-${i}`, 1000 + i, '2026-12-10T10:00:00.000Z'))
    }

    const batches = pecahDataKeBatch(data, 200)
    expect(batches).toHaveLength(3)
    expect(batches[0].transaksi).toHaveLength(200)
    expect(batches[1].transaksi).toHaveLength(200)
    expect(batches[2].transaksi).toHaveLength(50)
  })

  it('menolak token salah tanpa merusak data lokal dan tanpa membocorkan token ke log atau galat', async () => {
    const tokenAsli = 'TOKEN-ASLI-RAHASIA-999999999999'
    const tokenSalah = 'TOKEN-SALAH-RAHASIA-000000000000'
    const { fetchMock } = buatMockServer(tokenAsli)

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await tambahTransaksi(
      {
        jenis: 'pengeluaran',
        nominal: 15_000,
        tanggal: '2026-12-10',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-harian',
        catatan: 'Aman',
      },
      testDb,
    )
    const countSebelum = await testDb.transaksi.count()

    let pesanGalat = ''
    try {
      await tesKoneksiSinkron('https://mock.local/exec', tokenSalah, fetchMock)
    } catch (err) {
      pesanGalat = err instanceof Error ? err.message : String(err)
    }

    expect(pesanGalat).toContain('Akses ditolak')
    expect(pesanGalat).not.toContain(tokenSalah)
    expect(pesanGalat).not.toContain(tokenAsli)
    expect(await testDb.transaksi.count()).toBe(countSebelum)

    const semuaLog = [
      ...logSpy.mock.calls.flat(),
      ...errSpy.mock.calls.flat(),
      ...warnSpy.mock.calls.flat(),
    ].join(' ')
    expect(semuaLog).not.toContain(tokenSalah)
    expect(semuaLog).not.toContain(tokenAsli)

    logSpy.mockRestore()
    errSpy.mockRestore()
    warnSpy.mockRestore()
  })
})
