import { db, type ItoCashDB } from '@/db/database'
import type { SetoranTabungan, TargetTabungan } from '@/types/models'
import { generateId, getTodayIso } from '@/utils/format'

export interface TargetTabunganInput {
  nama: string
  targetNominal: number
  tenggat: string | null
  warna?: string
  ikon?: string
  /** Uang yang langsung disisihkan saat target dibuat */
  setoranAwal?: number
}

export interface ProgresTargetTabungan {
  target: TargetTabungan
  terkumpul: number
  sisaKurang: number
  persen: number
  tercapai: boolean
  riwayat: SetoranTabungan[]
}

/**
 * Menghitung progres target tabungan dari catatan setoran aktif di tabel setoranTabungan.
 * Setoran positif menambah terkumpul, penarikan (negatif) mengurangi terkumpul.
 */
export function hitungProgresTarget(
  target: TargetTabungan,
  setoranAktif: SetoranTabungan[],
): ProgresTargetTabungan {
  const riwayat = setoranAktif
    .filter((s) => s.deletedAt === null && s.targetId === target.id)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt.localeCompare(a.createdAt))

  const terkumpul = Math.max(
    0,
    riwayat.reduce((acc, s) => acc + s.nominal, 0),
  )
  const sisaKurang = Math.max(0, target.targetNominal - terkumpul)
  const persen =
    target.targetNominal > 0 ? Math.min(100, Math.round((terkumpul / target.targetNominal) * 100)) : 0

  return {
    target,
    terkumpul,
    sisaKurang,
    persen,
    tercapai: target.targetNominal > 0 && terkumpul >= target.targetNominal,
    riwayat,
  }
}

/** Total uang yang disisihkan di semua target. Uangnya tetap ada di dompet, hanya tidak untuk dipakai. */
export function hitungTotalDisisihkan(
  targetAktif: TargetTabungan[],
  setoranAktif: SetoranTabungan[],
): number {
  return targetAktif.reduce((acc, t) => acc + hitungProgresTarget(t, setoranAktif).terkumpul, 0)
}

export async function tambahTargetTabungan(
  input: TargetTabunganInput,
  dbInstance: ItoCashDB = db,
): Promise<TargetTabungan> {
  const nama = input.nama.trim()
  if (!nama) {
    throw new Error('Nama target tabungan wajib diisi.')
  }

  const targetNominal = Math.round(Number(input.targetNominal) || 0)
  if (targetNominal <= 0) {
    throw new Error('Nominal target harus lebih dari 0.')
  }

  const now = new Date().toISOString()
  const baru: TargetTabungan = {
    id: generateId(),
    nama,
    targetNominal,
    terkumpul: 0,
    tenggat: input.tenggat?.trim() || null,
    dompetId: null,
    ikon: input.ikon || 'piggy-bank',
    warna: input.warna || '#10C088',
    selesai: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }

  await dbInstance.transaction(
    'rw',
    [dbInstance.targetTabungan, dbInstance.setoranTabungan],
    async () => {
      await dbInstance.targetTabungan.add(baru)
      if (input.setoranAwal) {
        await catatSetoranTabungan(
          { targetId: baru.id, jenis: 'setor', nominal: input.setoranAwal, catatan: 'Setoran awal' },
          dbInstance,
        )
      }
    },
  )
  return baru
}

export async function ubahTargetTabungan(
  id: string,
  input: TargetTabunganInput,
  dbInstance: ItoCashDB = db,
): Promise<void> {
  const lama = await dbInstance.targetTabungan.get(id)
  if (!lama || lama.deletedAt !== null) {
    throw new Error('Target tabungan tidak ditemukan.')
  }

  const nama = input.nama.trim()
  if (!nama) {
    throw new Error('Nama target tabungan wajib diisi.')
  }

  const targetNominal = Math.round(Number(input.targetNominal) || 0)
  if (targetNominal <= 0) {
    throw new Error('Nominal target harus lebih dari 0.')
  }

  await dbInstance.targetTabungan.update(id, {
    nama,
    targetNominal,
    tenggat: input.tenggat?.trim() || null,
    warna: input.warna ?? lama.warna,
    ikon: input.ikon ?? lama.ikon,
    selesai: lama.terkumpul >= targetNominal,
    updatedAt: new Date().toISOString(),
  })
}

export async function arsipkanTargetTabungan(id: string, dbInstance: ItoCashDB = db): Promise<void> {
  const now = new Date().toISOString()
  await dbInstance.targetTabungan.update(id, {
    deletedAt: now,
    updatedAt: now,
  })
}

/**
 * Mencatat setoran (jenis === 'setor') atau penarikan (jenis === 'tarik') di tabel setoranTabungan.
 * Tidak menulis ke tabel transaksi sehingga setoran tabungan tidak dihitung sebagai pengeluaran.
 */
export async function catatSetoranTabungan(
  params: {
    targetId: string
    jenis: 'setor' | 'tarik'
    nominal: number
    tanggal?: string
    catatan?: string
  },
  dbInstance: ItoCashDB = db,
): Promise<SetoranTabungan> {
  const nominalAbs = Math.round(Number(params.nominal) || 0)
  if (nominalAbs <= 0) {
    throw new Error('Nominal harus lebih dari 0.')
  }

  const now = new Date().toISOString()
  const tanggal = params.tanggal || getTodayIso()
  let hasilSetoran!: SetoranTabungan

  await dbInstance.transaction(
    'rw',
    [dbInstance.targetTabungan, dbInstance.setoranTabungan],
    async () => {
      const target = await dbInstance.targetTabungan.get(params.targetId)
      if (!target || target.deletedAt !== null) {
        throw new Error('Target tabungan tidak ditemukan.')
      }

      const setoranAktif = await dbInstance.setoranTabungan
        .where('targetId')
        .equals(params.targetId)
        .filter((s) => s.deletedAt === null)
        .toArray()

      const terkumpulSaatIni = setoranAktif.reduce((acc, s) => acc + s.nominal, 0)

      if (params.jenis === 'tarik' && nominalAbs > terkumpulSaatIni) {
        throw new Error('Nominal penarikan melebihi dana yang sudah terkumpul.')
      }

      const nominalBertanda = params.jenis === 'tarik' ? -nominalAbs : nominalAbs

      hasilSetoran = {
        id: generateId(),
        targetId: params.targetId,
        nominal: nominalBertanda,
        tanggal,
        dompetId: null,
        catatan: (params.catatan ?? '').trim(),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }

      await dbInstance.setoranTabungan.add(hasilSetoran)

      const terkumpulBaru = Math.max(0, terkumpulSaatIni + nominalBertanda)
      await dbInstance.targetTabungan.update(params.targetId, {
        terkumpul: terkumpulBaru,
        selesai: terkumpulBaru >= target.targetNominal,
        updatedAt: now,
      })
    },
  )

  return hasilSetoran
}
