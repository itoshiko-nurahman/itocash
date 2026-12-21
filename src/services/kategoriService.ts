import { db, type ItoCashDB } from '@/db/database'
import { KATEGORI_BIAYA_ADMIN_ID } from '@/services/transaksiService'
import type { JenisKategori, Kategori } from '@/types/models'
import { generateId } from '@/utils/format'

export interface KategoriInput {
  nama: string
  jenis: JenisKategori
  indukId: string | null
  ikon: string
  warna: string
  kataKunci: string[]
}

function normalisasiKataKunci(list: string[]): string[] {
  const unik = new Set<string>()
  for (const item of list) {
    const bersih = item.trim().toLowerCase()
    if (bersih) unik.add(bersih)
  }
  return Array.from(unik)
}

export async function tambahKategori(
  input: KategoriInput,
  dbInstance: ItoCashDB = db,
): Promise<Kategori> {
  const nama = input.nama.trim()
  if (!nama) {
    throw new Error('Nama kategori wajib diisi.')
  }

  if (input.indukId) {
    const induk = await dbInstance.kategori.get(input.indukId)
    if (!induk || induk.deletedAt !== null || induk.indukId !== null) {
      throw new Error('Kategori utama tidak valid.')
    }
  }

  const now = new Date().toISOString()
  const jumlah = await dbInstance.kategori.count()

  const baru: Kategori = {
    id: generateId(),
    nama,
    jenis: input.jenis,
    indukId: input.indukId,
    ikon: input.ikon || 'tag',
    warna: input.warna || '#10C088',
    kataKunci: normalisasiKataKunci(input.kataKunci),
    urutan: jumlah + 1,
    bawaan: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }

  await dbInstance.kategori.add(baru)
  return baru
}

export async function ubahKategori(
  id: string,
  input: Partial<KategoriInput>,
  dbInstance: ItoCashDB = db,
): Promise<void> {
  const lama = await dbInstance.kategori.get(id)
  if (!lama || lama.deletedAt !== null) {
    throw new Error('Kategori tidak ditemukan.')
  }

  const namaBaru = input.nama !== undefined ? input.nama.trim() : lama.nama
  if (!namaBaru) {
    throw new Error('Nama kategori wajib diisi.')
  }

  await dbInstance.kategori.update(id, {
    nama: namaBaru,
    ikon: input.ikon ?? lama.ikon,
    warna: input.warna ?? lama.warna,
    kataKunci:
      input.kataKunci !== undefined ? normalisasiKataKunci(input.kataKunci) : (lama.kataKunci ?? []),
    updatedAt: new Date().toISOString(),
  })
}

/**
 * Mengarsipkan kategori (soft-delete via deletedAt).
 * Kategori bawaan tidak pernah dihapus permanen, dan Biaya Admin tidak dapat diarsipkan sama sekali.
 */
export async function arsipkanKategori(id: string, dbInstance: ItoCashDB = db): Promise<void> {
  const kat = await dbInstance.kategori.get(id)
  if (!kat) {
    throw new Error('Kategori tidak ditemukan.')
  }

  if (kat.id === KATEGORI_BIAYA_ADMIN_ID || kat.nama.toLowerCase() === 'biaya admin') {
    throw new Error('Kategori Biaya Admin tidak dapat diarsipkan.')
  }

  const now = new Date().toISOString()

  await dbInstance.transaction('rw', dbInstance.kategori, async () => {
    await dbInstance.kategori.update(id, {
      deletedAt: now,
      updatedAt: now,
    })

    // Jika kategori utama diarsipkan, arsipkan juga subkategori aktif di bawahnya
    if (kat.indukId === null) {
      const subList = await dbInstance.kategori
        .where('indukId')
        .equals(id)
        .filter((k) => k.deletedAt === null)
        .toArray()
      for (const sub of subList) {
        await dbInstance.kategori.update(sub.id, {
          deletedAt: now,
          updatedAt: now,
        })
      }
    }
  })
}
