import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { ItoCashDB } from '@/db/database'
import { CAP_WAKTU_DATA_BAWAAN, seedDatabaseIfEmpty } from '@/db/seed'
import { gabungkanRekaman } from '@/services/sinkronService'
import type { Dompet } from '@/types/models'

describe('Data bawaan tidak boleh menimpa data asli saat sinkron', () => {
  it('seed memakai cap waktu paling lama', async () => {
    const db = new ItoCashDB(`SeedCap_${Math.random().toString(36).slice(2)}`)
    await db.open()
    await seedDatabaseIfEmpty(db)
    const semua = await db.dompet.toArray()
    expect(semua.length).toBeGreaterThan(0)
    for (const d of semua) expect(d.updatedAt).toBe(CAP_WAKTU_DATA_BAWAAN)
  })

  it('dompet jauh yang sudah diubah pengguna menang atas dompet bawaan di perangkat baru', async () => {
    const db = new ItoCashDB(`SeedMenang_${Math.random().toString(36).slice(2)}`)
    await db.open()
    await seedDatabaseIfEmpty(db)
    const lokal = await db.dompet.toArray()
    const tunaiLokal = lokal.find((d) => d.id === 'dompet-tunai')!

    const tunaiJauh: Dompet = {
      ...tunaiLokal,
      saldoAwal: 273000,
      updatedAt: '2026-12-22T01:00:00.000Z',
    }
    const gabung = gabungkanRekaman(lokal, [tunaiJauh], 'id')
    const hasil = gabung.hasil.find((d) => d.id === 'dompet-tunai')!
    expect(hasil.saldoAwal).toBe(273000)
  })

  it('perubahan lokal pengguna tetap menang atas data jauh yang lebih lama', async () => {
    const db = new ItoCashDB(`SeedLokal_${Math.random().toString(36).slice(2)}`)
    await db.open()
    await seedDatabaseIfEmpty(db)
    const tunai = (await db.dompet.get('dompet-tunai'))!
    const diubah: Dompet = { ...tunai, saldoAwal: 500000, updatedAt: '2026-12-22T02:00:00.000Z' }
    const jauhLama: Dompet = { ...tunai, saldoAwal: 100000, updatedAt: '2026-12-22T01:00:00.000Z' }
    const gabung = gabungkanRekaman([diubah], [jauhLama], 'id')
    expect(gabung.hasil[0]!.saldoAwal).toBe(500000)
  })
})
