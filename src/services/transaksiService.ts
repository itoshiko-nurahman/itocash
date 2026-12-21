import { db, type ItoCashDB } from '@/db/database'
import type { JenisTransaksi, SumberTransaksi, Transaksi } from '@/types/models'
import { generateId } from '@/utils/format'

export const KATEGORI_BIAYA_ADMIN_ID = 'kat-biaya-admin'

export interface TransaksiInput {
  jenis: JenisTransaksi
  nominal: number
  tanggal: string
  waktu?: string
  dompetId: string
  dompetTujuanId?: string | null
  kategoriId?: string | null
  catatan: string
  /** Opsional dan selalu diisi manual untuk transaksi bertipe transfer */
  biayaAdmin?: number
  sumber?: SumberTransaksi
  /** Referensi eksternal (mis. nomor resi/referensi email Gmail untuk cegah duplikat) */
  refId?: string | null
}

function validasiInputTransaksi(input: TransaksiInput): {
  nominal: number
  biayaAdmin: number
} {
  const nominal = Math.round(input.nominal)
  if (!Number.isFinite(nominal) || nominal <= 0) {
    throw new Error('Nominal transaksi harus lebih dari 0.')
  }

  if (!input.dompetId) {
    throw new Error('Dompet wajib dipilih.')
  }

  if (!input.tanggal) {
    throw new Error('Tanggal transaksi wajib diisi.')
  }

  if (input.jenis === 'transfer') {
    if (!input.dompetTujuanId) {
      throw new Error('Dompet tujuan wajib dipilih untuk transfer.')
    }
    if (input.dompetId === input.dompetTujuanId) {
      throw new Error('Dompet asal dan dompet tujuan tidak boleh sama.')
    }
  } else if (!input.kategoriId) {
    throw new Error('Kategori wajib dipilih.')
  }

  const biayaAdmin =
    input.jenis === 'transfer' && input.biayaAdmin && Number.isFinite(input.biayaAdmin)
      ? Math.max(0, Math.round(input.biayaAdmin))
      : 0

  return { nominal, biayaAdmin }
}

/** Mencari transaksi pengeluaran Biaya Admin yang berpasangan dengan transaksi transfer */
export function cariPasanganBiayaAdmin(
  transfer: Transaksi,
  daftarTransaksi: Transaksi[],
): Transaksi | undefined {
  if (transfer.jenis !== 'transfer' || !transfer.transferGroupId) return undefined
  return daftarTransaksi.find(
    (t) =>
      t.deletedAt === null &&
      t.id !== transfer.id &&
      t.transferGroupId === transfer.transferGroupId &&
      t.kategoriId === KATEGORI_BIAYA_ADMIN_ID,
  )
}

/**
 * Menambahkan transaksi baru.
 * Jika jenis === 'transfer' dan biayaAdmin > 0, otomatis membuat transaksi pengeluaran terpisah
 * berkategori "Biaya Admin" yang terhubung lewat transferGroupId dalam satu transaksi DB.
 */
export async function tambahTransaksi(
  input: TransaksiInput,
  dbInstance: ItoCashDB = db,
): Promise<{ transaksi: Transaksi; biayaAdminTransaksi: Transaksi | null }> {
  const { nominal, biayaAdmin } = validasiInputTransaksi(input)
  const now = new Date().toISOString()
  const transferGroupId = input.jenis === 'transfer' ? generateId() : null

  const transaksiUtama: Transaksi = {
    id: generateId(),
    jenis: input.jenis,
    nominal,
    tanggal: input.tanggal,
    waktu: input.waktu || undefined,
    dompetId: input.dompetId,
    dompetTujuanId: input.jenis === 'transfer' ? (input.dompetTujuanId ?? null) : null,
    kategoriId: input.jenis === 'transfer' ? null : (input.kategoriId ?? null),
    catatan: input.catatan.trim(),
    sumber: input.sumber ?? 'manual',
    refId: input.refId ?? null,
    transferGroupId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }

  let biayaAdminTransaksi: Transaksi | null = null

  if (input.jenis === 'transfer' && biayaAdmin > 0 && transferGroupId) {
    biayaAdminTransaksi = {
      id: generateId(),
      jenis: 'pengeluaran',
      nominal: biayaAdmin,
      tanggal: input.tanggal,
      waktu: input.waktu || undefined,
      dompetId: input.dompetId,
      dompetTujuanId: null,
      kategoriId: KATEGORI_BIAYA_ADMIN_ID,
      catatan: input.catatan.trim()
        ? `Biaya admin: ${input.catatan.trim()}`
        : 'Biaya admin transfer',
      sumber: input.sumber ?? 'manual',
      refId: null,
      transferGroupId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }
  }

  await dbInstance.transaction('rw', dbInstance.transaksi, async () => {
    await dbInstance.transaksi.add(transaksiUtama)
    if (biayaAdminTransaksi) {
      await dbInstance.transaksi.add(biayaAdminTransaksi)
    }
  })

  return { transaksi: transaksiUtama, biayaAdminTransaksi }
}

/**
 * Mengubah transaksi yang sudah ada.
 * Jika transaksi adalah transfer, pasangan Biaya Admin ikut dibuat/diperbarui/dihapus secara atomik.
 */
export async function ubahTransaksi(
  id: string,
  input: TransaksiInput,
  dbInstance: ItoCashDB = db,
): Promise<void> {
  const { nominal, biayaAdmin } = validasiInputTransaksi(input)
  const now = new Date().toISOString()

  await dbInstance.transaction('rw', dbInstance.transaksi, async () => {
    const lama = await dbInstance.transaksi.get(id)
    if (!lama || lama.deletedAt !== null) {
      throw new Error('Transaksi tidak ditemukan.')
    }

    const groupId =
      input.jenis === 'transfer' ? lama.transferGroupId || generateId() : lama.transferGroupId

    await dbInstance.transaksi.update(id, {
      jenis: input.jenis,
      nominal,
      tanggal: input.tanggal,
      waktu: input.waktu || undefined,
      dompetId: input.dompetId,
      dompetTujuanId: input.jenis === 'transfer' ? (input.dompetTujuanId ?? null) : null,
      kategoriId: input.jenis === 'transfer' ? null : (input.kategoriId ?? null),
      catatan: input.catatan.trim(),
      transferGroupId: input.jenis === 'transfer' ? groupId : null,
      updatedAt: now,
    })

    // Sinkronkan pasangan Biaya Admin jika transaksi lama atau baru merupakan transfer
    if (lama.transferGroupId || groupId) {
      const targetGroupId = lama.transferGroupId || groupId
      const pasangan = targetGroupId
        ? await dbInstance.transaksi
            .where('transferGroupId')
            .equals(targetGroupId)
            .filter((t) => t.id !== id && t.kategoriId === KATEGORI_BIAYA_ADMIN_ID)
            .first()
        : undefined

      if (input.jenis === 'transfer' && biayaAdmin > 0 && groupId) {
        const catatanAdmin = input.catatan.trim()
          ? `Biaya admin: ${input.catatan.trim()}`
          : 'Biaya admin transfer'

        if (pasangan) {
          await dbInstance.transaksi.update(pasangan.id, {
            nominal: biayaAdmin,
            tanggal: input.tanggal,
            waktu: input.waktu || undefined,
            dompetId: input.dompetId,
            catatan: catatanAdmin,
            deletedAt: null,
            updatedAt: now,
          })
        } else {
          await dbInstance.transaksi.add({
            id: generateId(),
            jenis: 'pengeluaran',
            nominal: biayaAdmin,
            tanggal: input.tanggal,
            waktu: input.waktu || undefined,
            dompetId: input.dompetId,
            dompetTujuanId: null,
            kategoriId: KATEGORI_BIAYA_ADMIN_ID,
            catatan: catatanAdmin,
            sumber: lama.sumber,
            refId: null,
            transferGroupId: groupId,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          })
        }
      } else if (pasangan && pasangan.deletedAt === null) {
        await dbInstance.transaksi.update(pasangan.id, {
          deletedAt: now,
          updatedAt: now,
        })
      }
    }
  })
}

/**
 * Menghapus transaksi (soft-delete via deletedAt).
 * Menghapus transaksi transfer otomatis ikut menandai deletedAt pada pasangan Biaya Admin-nya.
 */
export async function hapusTransaksi(id: string, dbInstance: ItoCashDB = db): Promise<void> {
  const now = new Date().toISOString()

  await dbInstance.transaction('rw', dbInstance.transaksi, async () => {
    const lama = await dbInstance.transaksi.get(id)
    if (!lama || lama.deletedAt !== null) return

    await dbInstance.transaksi.update(id, {
      deletedAt: now,
      updatedAt: now,
    })

    if (lama.jenis === 'transfer' && lama.transferGroupId) {
      const pasangan = await dbInstance.transaksi
        .where('transferGroupId')
        .equals(lama.transferGroupId)
        .filter((t) => t.id !== id && t.deletedAt === null && t.kategoriId === KATEGORI_BIAYA_ADMIN_ID)
        .toArray()

      for (const item of pasangan) {
        await dbInstance.transaksi.update(item.id, {
          deletedAt: now,
          updatedAt: now,
        })
      }
    }
  })
}

/**
 * Menyimpan beberapa draf transaksi (mis. dari Input Cepat satu baris) sekaligus dalam satu transaksi DB.
 */
export async function simpanBanyakTransaksi(
  daftar: TransaksiInput[],
  dbInstance: ItoCashDB = db,
): Promise<Transaksi[]> {
  if (daftar.length === 0) return []

  const now = new Date().toISOString()
  const entitas: Transaksi[] = daftar.map((item) => {
    const { nominal } = validasiInputTransaksi(item)
    return {
      id: generateId(),
      jenis: item.jenis,
      nominal,
      tanggal: item.tanggal,
      waktu: item.waktu || undefined,
      dompetId: item.dompetId,
      dompetTujuanId: null,
      kategoriId: item.kategoriId ?? null,
      catatan: item.catatan.trim(),
      sumber: item.sumber ?? 'input-cepat',
      refId: null,
      transferGroupId: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }
  })

  await dbInstance.transaction('rw', dbInstance.transaksi, async () => {
    await dbInstance.transaksi.bulkAdd(entitas)
  })

  return entitas
}
