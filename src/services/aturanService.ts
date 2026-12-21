import { db, type ItoCashDB } from '@/db/database'
import type { AturanInputCepat } from '@/types/models'
import { generateId } from '@/utils/format'

export interface AturanInput {
  kataKunci: string
  nominalDefault: number | null
  kategoriId: string | null
  dompetId?: string | null
  aktif?: boolean
}

export async function tambahAturan(
  input: AturanInput,
  dbInstance: ItoCashDB = db,
): Promise<AturanInputCepat> {
  const kataKunci = input.kataKunci.trim().toLowerCase()
  if (!kataKunci) {
    throw new Error('Kata kunci wajib diisi.')
  }

  const nominalDefault =
    input.nominalDefault !== null && Number.isFinite(input.nominalDefault) && input.nominalDefault > 0
      ? Math.round(input.nominalDefault)
      : null

  const now = new Date().toISOString()
  const baru: AturanInputCepat = {
    id: generateId(),
    kataKunci,
    nominalDefault,
    kategoriId: input.kategoriId,
    dompetId: input.dompetId ?? null,
    aktif: input.aktif ?? true,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }

  await dbInstance.aturanInputCepat.add(baru)
  return baru
}

export async function ubahAturan(
  id: string,
  input: AturanInput,
  dbInstance: ItoCashDB = db,
): Promise<void> {
  const lama = await dbInstance.aturanInputCepat.get(id)
  if (!lama || lama.deletedAt !== null) {
    throw new Error('Aturan tidak ditemukan.')
  }

  const kataKunci = input.kataKunci.trim().toLowerCase()
  if (!kataKunci) {
    throw new Error('Kata kunci wajib diisi.')
  }

  const nominalDefault =
    input.nominalDefault !== null && Number.isFinite(input.nominalDefault) && input.nominalDefault > 0
      ? Math.round(input.nominalDefault)
      : null

  await dbInstance.aturanInputCepat.update(id, {
    kataKunci,
    nominalDefault,
    kategoriId: input.kategoriId,
    dompetId: input.dompetId ?? null,
    aktif: input.aktif ?? lama.aktif,
    updatedAt: new Date().toISOString(),
  })
}

export async function toggleAktifAturan(
  id: string,
  aktif: boolean,
  dbInstance: ItoCashDB = db,
): Promise<void> {
  await dbInstance.aturanInputCepat.update(id, {
    aktif,
    updatedAt: new Date().toISOString(),
  })
}

export async function hapusAturan(id: string, dbInstance: ItoCashDB = db): Promise<void> {
  const now = new Date().toISOString()
  await dbInstance.aturanInputCepat.update(id, {
    deletedAt: now,
    updatedAt: now,
  })
}
