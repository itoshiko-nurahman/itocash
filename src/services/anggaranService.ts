import { db, type ItoCashDB } from '@/db/database'
import { KATEGORI_BIAYA_ADMIN_ID } from '@/services/transaksiService'
import type { Anggaran, Kategori, Transaksi } from '@/types/models'
import { generateId, getTodayIso } from '@/utils/format'

/** ID khusus untuk menyimpan batas anggaran total bulanan di tabel anggaran */
export const KATEGORI_TOTAL_ANGGARAN_ID = '__TOTAL__'

export type StatusAnggaran = 'normal' | 'hati-hati' | 'melebihi'

export interface ProgresAnggaranKategori {
  kategori: Kategori
  anggaranId: string | null
  batas: number
  terpakai: number
  sisa: number
  persen: number
  status: StatusAnggaran
}

export interface RingkasanAnggaranBulan {
  bulan: string
  batasTotal: number
  batasTotalManual: boolean
  terpakaiTotal: number
  sisaTotal: number
  persenTotal: number
  statusTotal: StatusAnggaran
  sisaHari: number
  /** Null jika melebihi anggaran (jangan tampilkan angka negatif) */
  sisaAmanPerHari: number | null
  melebihiAnggaran: boolean
  daftarKategori: ProgresAnggaranKategori[]
}

export interface PeringatanAnggaran {
  kategoriId: string
  namaKategori: string
  persen: number
  status: 'hati-hati' | 'melebihi'
  pesan: string
}

/** Menentukan status ambang anggaran: Normal (<80%), Hati-hati (80%-100%), Melebihi (>100%) */
export function tentukanStatusAnggaran(terpakai: number, batas: number): StatusAnggaran {
  if (batas <= 0) return 'normal'
  if (terpakai > batas) return 'melebihi'
  const persen = (terpakai / batas) * 100
  if (persen >= 80) return 'hati-hati'
  return 'normal'
}

/** Menghitung jumlah hari dalam bulan YYYY-MM */
export function jumlahHariDiBulan(bulanIso: string): number {
  const [y, m] = bulanIso.split('-').map(Number)
  if (!y || !m) return 30
  return new Date(y, m, 0).getDate()
}

/**
 * Menghitung jumlah hari tersisa pada bulan tertentu (termasuk hari ini).
 * - Bulan berjalan: (jumlahHari - tanggalHariIni + 1), minimal 1 pada hari terakhir bulan.
 * - Bulan depan: seluruh hari di bulan tersebut.
 * - Bulan lalu: 0.
 */
export function hitungSisaHariBulan(bulanIso: string, hariIniIso = getTodayIso()): number {
  const bulanHariIni = hariIniIso.slice(0, 7)
  const totalHari = jumlahHariDiBulan(bulanIso)

  if (bulanIso > bulanHariIni) return totalHari
  if (bulanIso < bulanHariIni) return 0

  const tanggalHariIni = Number(hariIniIso.slice(8, 10)) || 1
  return Math.max(1, totalHari - tanggalHariIni + 1)
}

/** Menggeser bulan YYYY-MM sebanyak delta (-1 = bulan lalu, +1 = bulan depan) */
export function geserBulan(bulanIso: string, delta: number): string {
  const [y, m] = bulanIso.split('-').map(Number)
  if (!y || !m) return bulanIso
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Mengembalikan ID kategori induk dari suatu kategoriId (atau dirinya sendiri jika sudah induk) */
export function resolusiKategoriIndukId(
  kategoriId: string | null,
  kategoriMap: Map<string, Kategori>,
): string | null {
  if (!kategoriId) return null
  const kat = kategoriMap.get(kategoriId)
  if (!kat) return kategoriId
  return kat.indukId ?? kat.id
}

/**
 * Menghitung seluruh progres anggaran bulanan (per kategori utama & total) serta sisa aman per hari.
 * - Pengeluaran subkategori dijumlahkan ke kategori induknya.
 * - Transfer tidak dihitung.
 * - Biaya Admin tidak dihitung ke total anggaran kecuali punya anggaran sendiri di bulan tersebut.
 */
export function hitungRingkasanAnggaranBulan(params: {
  bulan: string
  anggaranAktif: Anggaran[]
  kategoriAktif: Kategori[]
  transaksiAktif: Transaksi[]
  hariIniIso?: string
}): RingkasanAnggaranBulan {
  const { bulan, anggaranAktif, kategoriAktif, transaksiAktif, hariIniIso = getTodayIso() } = params

  const kategoriMap = new Map(kategoriAktif.map((k) => [k.id, k]))
  const anggaranBulan = anggaranAktif.filter((a) => a.deletedAt === null && a.bulan === bulan)
  const anggaranPerKategori = new Map<string, Anggaran>()

  let anggaranTotalRow: Anggaran | undefined
  for (const ang of anggaranBulan) {
    if (ang.kategoriId === KATEGORI_TOTAL_ANGGARAN_ID) {
      anggaranTotalRow = ang
    } else {
      anggaranPerKategori.set(ang.kategoriId, ang)
    }
  }

  const biayaAdminPunyaAnggaran = anggaranPerKategori.has(KATEGORI_BIAYA_ADMIN_ID)

  // Hitung total pengeluaran per kategori induk khusus bulan ini
  const terpakaiPerInduk = new Map<string, number>()
  let terpakaiTotal = 0

  for (const trx of transaksiAktif) {
    if (trx.deletedAt !== null) continue
    if (trx.jenis !== 'pengeluaran') continue
    if (trx.tanggal.slice(0, 7) !== bulan) continue

    const indukId = resolusiKategoriIndukId(trx.kategoriId, kategoriMap)
    if (!indukId) continue

    terpakaiPerInduk.set(indukId, (terpakaiPerInduk.get(indukId) ?? 0) + trx.nominal)

    // Biaya Admin tidak dihitung ke total kecuali punya anggaran sendiri
    if (indukId === KATEGORI_BIAYA_ADMIN_ID && !biayaAdminPunyaAnggaran) {
      continue
    }
    terpakaiTotal += trx.nominal
  }

  // Kategori utama pengeluaran aktif
  const kategoriIndukPengeluaran = kategoriAktif
    .filter((k) => k.deletedAt === null && k.jenis === 'pengeluaran' && k.indukId === null)
    .sort((a, b) => a.urutan - b.urutan)

  let jumlahBatasKategori = 0
  const daftarKategori: ProgresAnggaranKategori[] = kategoriIndukPengeluaran.map((kat) => {
    const ang = anggaranPerKategori.get(kat.id)
    const batas = ang?.batas ?? 0
    if (batas > 0) jumlahBatasKategori += batas

    const terpakai = terpakaiPerInduk.get(kat.id) ?? 0
    const sisa = batas - terpakai
    const persen = batas > 0 ? Math.round((terpakai / batas) * 100) : 0
    const status = tentukanStatusAnggaran(terpakai, batas)

    return {
      kategori: kat,
      anggaranId: ang?.id ?? null,
      batas,
      terpakai,
      sisa,
      persen,
      status,
    }
  })

  const batasTotalManual = Boolean(anggaranTotalRow && anggaranTotalRow.batas > 0)
  const batasTotal = batasTotalManual ? anggaranTotalRow!.batas : jumlahBatasKategori
  const sisaTotal = batasTotal - terpakaiTotal
  const persenTotal = batasTotal > 0 ? Math.round((terpakaiTotal / batasTotal) * 100) : 0
  const statusTotal = tentukanStatusAnggaran(terpakaiTotal, batasTotal)
  const sisaHari = hitungSisaHariBulan(bulan, hariIniIso)
  const melebihiAnggaran = batasTotal > 0 && sisaTotal < 0

  let sisaAmanPerHari: number | null = null
  if (batasTotal > 0 && !melebihiAnggaran) {
    sisaAmanPerHari = sisaHari > 0 ? Math.floor(sisaTotal / sisaHari) : 0
  }

  return {
    bulan,
    batasTotal,
    batasTotalManual,
    terpakaiTotal,
    sisaTotal,
    persenTotal,
    statusTotal,
    sisaHari,
    sisaAmanPerHari,
    melebihiAnggaran,
    daftarKategori,
  }
}

/**
 * Menyimpan atau memperbarui batas anggaran untuk kategori induk (atau '__TOTAL__') pada bulan tertentu.
 * Jika batas <= 0, catatan anggaran yang ada akan di-soft-delete.
 */
export async function simpanAnggaran(
  params: { kategoriId: string; bulan: string; batas: number },
  dbInstance: ItoCashDB = db,
): Promise<void> {
  const batasBulat = Math.round(Number.isFinite(params.batas) ? params.batas : 0)
  const now = new Date().toISOString()

  await dbInstance.transaction('rw', dbInstance.anggaran, async () => {
    const existing = await dbInstance.anggaran
      .where('[kategoriId+bulan]')
      .equals([params.kategoriId, params.bulan])
      .first()

    if (batasBulat <= 0) {
      if (existing && existing.deletedAt === null) {
        await dbInstance.anggaran.update(existing.id, {
          deletedAt: now,
          updatedAt: now,
        })
      }
      return
    }

    if (existing) {
      await dbInstance.anggaran.update(existing.id, {
        batas: batasBulat,
        deletedAt: null,
        updatedAt: now,
      })
    } else {
      await dbInstance.anggaran.add({
        id: generateId(),
        kategoriId: params.kategoriId,
        bulan: params.bulan,
        batas: batasBulat,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      })
    }
  })
}

/**
 * Mengecek apakah transaksi pengeluaran yang baru disimpan membuat kategori induknya
 * melewati ambang 80% atau 100% pada bulan transaksi tersebut.
 */
export async function cekPeringatanAnggaran(
  bulan: string,
  kategoriIdsTerdampak: (string | null | undefined)[],
  dbInstance: ItoCashDB = db,
): Promise<PeringatanAnggaran | null> {
  const [anggaranAktif, kategoriAktif, transaksiAktif] = await Promise.all([
    dbInstance.anggaran.filter((a) => a.deletedAt === null && a.bulan === bulan).toArray(),
    dbInstance.kategori.filter((k) => k.deletedAt === null).toArray(),
    dbInstance.transaksi.filter((t) => t.deletedAt === null).toArray(),
  ])

  const kategoriMap = new Map(kategoriAktif.map((k) => [k.id, k]))
  const indukSet = new Set<string>()
  for (const kid of kategoriIdsTerdampak) {
    const induk = resolusiKategoriIndukId(kid ?? null, kategoriMap)
    if (induk) indukSet.add(induk)
  }

  if (indukSet.size === 0) return null

  const ringkasan = hitungRingkasanAnggaranBulan({
    bulan,
    anggaranAktif,
    kategoriAktif,
    transaksiAktif,
  })

  // Prioritaskan peringatan kategori yang melebihi 100%, lalu yang >= 80%
  let peringatanKuning: PeringatanAnggaran | null = null

  for (const item of ringkasan.daftarKategori) {
    if (!indukSet.has(item.kategori.id) || item.batas <= 0) continue

    if (item.terpakai > item.batas || item.persen >= 100) {
      return {
        kategoriId: item.kategori.id,
        namaKategori: item.kategori.nama,
        persen: item.persen,
        status: 'melebihi',
        pesan: `Anggaran ${item.kategori.nama} sudah mencapai ${item.persen}%!`,
      }
    }

    if (item.persen >= 80 && !peringatanKuning) {
      peringatanKuning = {
        kategoriId: item.kategori.id,
        namaKategori: item.kategori.nama,
        persen: item.persen,
        status: 'hati-hati',
        pesan: `Hati-hati, anggaran ${item.kategori.nama} sudah terpakai ${item.persen}%.`,
      }
    }
  }

  return peringatanKuning
}
