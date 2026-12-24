import type { EntityTable } from 'dexie'
import { db, type ItoCashDB } from '@/db/database'
import type {
  Anggaran,
  AturanInputCepat,
  Dompet,
  DrafTransaksi,
  Kategori,
  PembayaranUtang,
  PengaturanAplikasi,
  SetoranTabungan,
  TargetTabungan,
  Transaksi,
  Utang,
} from '@/types/models'
import { formatRupiah } from '@/utils/format'

export const VERSI_SKEMA_EKSPOR = 1
export const KUNCI_EKSPOR_TERAKHIR = 'ekspor_terakhir'
export const BATAS_HARI_PENGINGAT_CADANGAN = 14

export type ModeImporJson = 'ganti' | 'gabung'

export interface DataCadanganTabel {
  dompet: Dompet[]
  kategori: Kategori[]
  transaksi: Transaksi[]
  anggaran: Anggaran[]
  targetTabungan: TargetTabungan[]
  setoranTabungan: SetoranTabungan[]
  aturanInputCepat: AturanInputCepat[]
  draf: DrafTransaksi[]
  utang: Utang[]
  pembayaranUtang: PembayaranUtang[]
  pengaturan: PengaturanAplikasi[]
}

export interface BerkasCadanganJson {
  aplikasi: 'ItoCash'
  versiSkema: number
  dieksporPada: string
  data: DataCadanganTabel
}

export interface RingkasanImpor {
  mode: ModeImporJson
  totalDiproses: number
  ditambahkan: number
  diperbarui: number
}

const NAMA_TABEL_ID = [
  'dompet',
  'kategori',
  'transaksi',
  'anggaran',
  'targetTabungan',
  'setoranTabungan',
  'aturanInputCepat',
  'draf',
] as const

/** Mencatat timestamp ekspor terakhir di tabel pengaturan */
export async function catatEksporTerakhir(
  waktuIso = new Date().toISOString(),
  dbInstance: ItoCashDB = db,
): Promise<void> {
  await dbInstance.pengaturan.put({
    kunci: KUNCI_EKSPOR_TERAKHIR,
    nilai: waktuIso,
    updatedAt: waktuIso,
  })
}

/**
 * Mengekspor seluruh tabel database ItoCash ke objek & string JSON lengkap
 * beserta nomor versi skema.
 */
export async function eksporSemuaDataJson(
  dbInstance: ItoCashDB = db,
  options: { catatWaktu?: boolean } = {},
): Promise<{ objek: BerkasCadanganJson; teks: string }> {
  const { catatWaktu = true } = options
  const now = new Date().toISOString()

  if (catatWaktu) {
    await catatEksporTerakhir(now, dbInstance)
  }

  const [
    dompet,
    kategori,
    transaksi,
    anggaran,
    targetTabungan,
    setoranTabungan,
    aturanInputCepat,
    draf,
    utang,
    pembayaranUtang,
    pengaturan,
  ] = await Promise.all([
    dbInstance.dompet.toArray(),
    dbInstance.kategori.toArray(),
    dbInstance.transaksi.toArray(),
    dbInstance.anggaran.toArray(),
    dbInstance.targetTabungan.toArray(),
    dbInstance.setoranTabungan.toArray(),
    dbInstance.aturanInputCepat.toArray(),
    dbInstance.draf.toArray(),
    dbInstance.utang.toArray(),
    dbInstance.pembayaranUtang.toArray(),
    dbInstance.pengaturan.toArray(),
  ])

  const objek: BerkasCadanganJson = {
    aplikasi: 'ItoCash',
    versiSkema: VERSI_SKEMA_EKSPOR,
    dieksporPada: now,
    data: {
      dompet,
      kategori,
      transaksi,
      anggaran,
      targetTabungan,
      setoranTabungan,
      aturanInputCepat,
      draf,
      utang,
      pembayaranUtang,
      pengaturan,
    },
  }

  return {
    objek,
    teks: JSON.stringify(objek, null, 2),
  }
}

/**
 * Memvalidasi isi berkas JSON cadangan secara ketat sebelum menyentuh database.
 * Melempar Error berbahasa Indonesia jika berkas rusak atau versinya tidak dikenal.
 */
export function validasiCadanganJson(rawText: string): BerkasCadanganJson {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error('Berkas JSON rusak atau tidak dapat dibaca.')
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Format berkas cadangan tidak valid.')
  }

  const obj = parsed as Record<string, unknown>

  if (obj.aplikasi !== 'ItoCash') {
    throw new Error('Berkas ini bukan cadangan ItoCash yang valid.')
  }

  if (typeof obj.versiSkema !== 'number' || obj.versiSkema !== VERSI_SKEMA_EKSPOR) {
    throw new Error(
      `Versi skema cadangan (${String(obj.versiSkema ?? 'tidak ada')}) tidak didukung oleh versi ItoCash ini.`,
    )
  }

  if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
    throw new Error('Bagian data pada berkas cadangan tidak ditemukan atau rusak.')
  }

  const dataObj = obj.data as Record<string, unknown>

  for (const namaTabel of NAMA_TABEL_ID) {
    const baris = dataObj[namaTabel]
    if (!Array.isArray(baris)) {
      throw new Error(`Tabel "${namaTabel}" tidak valid atau hilang di berkas cadangan.`)
    }
    for (const item of baris) {
      if (!item || typeof item !== 'object' || typeof (item as { id?: unknown }).id !== 'string') {
        throw new Error(`Ada baris rusak tanpa ID pada tabel "${namaTabel}".`)
      }
    }
  }

  if (!Array.isArray(dataObj.pengaturan)) {
    throw new Error('Tabel "pengaturan" tidak valid atau hilang di berkas cadangan.')
  }
  for (const item of dataObj.pengaturan) {
    if (!item || typeof item !== 'object' || typeof (item as { kunci?: unknown }).kunci !== 'string') {
      throw new Error('Ada baris rusak tanpa kunci pada tabel "pengaturan".')
    }
  }

  // Tabel hutang piutang ditambahkan di versi aplikasi yang lebih baru. Cadangan lama tidak memilikinya.
  for (const namaTabel of ['utang', 'pembayaranUtang'] as const) {
    const baris = dataObj[namaTabel]
    if (baris === undefined) {
      dataObj[namaTabel] = []
      continue
    }
    if (!Array.isArray(baris)) {
      throw new Error(`Tabel "${namaTabel}" tidak valid di berkas cadangan.`)
    }
    for (const item of baris) {
      if (!item || typeof item !== 'object' || typeof (item as { id?: unknown }).id !== 'string') {
        throw new Error(`Ada baris rusak tanpa ID pada tabel "${namaTabel}".`)
      }
    }
  }

  return parsed as BerkasCadanganJson
}

/**
 * Mengimpor cadangan JSON ke IndexedDB dengan mode:
 * - 'ganti': menghapus seluruh isi tabel lalu mengganti dengan isi cadangan secara atomik.
 * - 'gabung': menggabungkan per ID (updatedAt terbaru menang; item baru ditambahkan).
 */
export async function imporDataJson(
  rawText: string,
  mode: ModeImporJson,
  dbInstance: ItoCashDB = db,
): Promise<RingkasanImpor> {
  const cadangan = validasiCadanganJson(rawText)
  const { data } = cadangan

  let totalDiproses = 0
  let ditambahkan = 0
  let diperbarui = 0

  const semuaTabel = [
    dbInstance.dompet,
    dbInstance.kategori,
    dbInstance.transaksi,
    dbInstance.anggaran,
    dbInstance.targetTabungan,
    dbInstance.setoranTabungan,
    dbInstance.aturanInputCepat,
    dbInstance.draf,
    dbInstance.utang,
    dbInstance.pembayaranUtang,
    dbInstance.pengaturan,
  ]

  await dbInstance.transaction('rw', semuaTabel, async () => {
    if (mode === 'ganti') {
      await Promise.all(semuaTabel.map((t) => t.clear()))

      if (data.dompet.length) await dbInstance.dompet.bulkAdd(data.dompet)
      if (data.kategori.length) await dbInstance.kategori.bulkAdd(data.kategori)
      if (data.transaksi.length) await dbInstance.transaksi.bulkAdd(data.transaksi)
      if (data.anggaran.length) await dbInstance.anggaran.bulkAdd(data.anggaran)
      if (data.targetTabungan.length) await dbInstance.targetTabungan.bulkAdd(data.targetTabungan)
      if (data.setoranTabungan.length) await dbInstance.setoranTabungan.bulkAdd(data.setoranTabungan)
      if (data.aturanInputCepat.length) await dbInstance.aturanInputCepat.bulkAdd(data.aturanInputCepat)
      if (data.draf.length) await dbInstance.draf.bulkAdd(data.draf)
      if (data.utang.length) await dbInstance.utang.bulkAdd(data.utang)
      if (data.pembayaranUtang.length) await dbInstance.pembayaranUtang.bulkAdd(data.pembayaranUtang)
      if (data.pengaturan.length) await dbInstance.pengaturan.bulkAdd(data.pengaturan)

      totalDiproses =
        data.dompet.length +
        data.kategori.length +
        data.transaksi.length +
        data.anggaran.length +
        data.targetTabungan.length +
        data.setoranTabungan.length +
        data.aturanInputCepat.length +
        data.draf.length +
        data.utang.length +
        data.pembayaranUtang.length +
        data.pengaturan.length
      ditambahkan = totalDiproses
      return
    }

    async function mergeById<T extends { id: string; updatedAt?: string }>(
      table: EntityTable<T, 'id'>,
      incoming: T[],
    ) {
      const existing = await table.toArray()
      const existingMap = new Map(existing.map((e) => [e.id, e]))
      for (const item of incoming) {
        totalDiproses++
        const lama = existingMap.get(item.id)
        if (!lama) {
          await table.put(item as never)
          ditambahkan++
        } else if ((item.updatedAt ?? '') > (lama.updatedAt ?? '')) {
          await table.put(item as never)
          diperbarui++
        }
      }
    }

    await mergeById(dbInstance.dompet, data.dompet)
    await mergeById(dbInstance.kategori, data.kategori)
    await mergeById(dbInstance.transaksi, data.transaksi)
    await mergeById(dbInstance.anggaran, data.anggaran)
    await mergeById(dbInstance.targetTabungan, data.targetTabungan)
    await mergeById(dbInstance.setoranTabungan, data.setoranTabungan)
    await mergeById(dbInstance.aturanInputCepat, data.aturanInputCepat)
    await mergeById(dbInstance.draf, data.draf)
    await mergeById(dbInstance.utang, data.utang)
    await mergeById(dbInstance.pembayaranUtang, data.pembayaranUtang)

    const pengaturanLama = await dbInstance.pengaturan.toArray()
    const pengaturanMap = new Map(pengaturanLama.map((p) => [p.kunci, p]))
    for (const item of data.pengaturan) {
      totalDiproses++
      const lama = pengaturanMap.get(item.kunci)
      if (!lama) {
        await dbInstance.pengaturan.put(item)
        ditambahkan++
      } else if ((item.updatedAt ?? '') > (lama.updatedAt ?? '')) {
        await dbInstance.pengaturan.put(item)
        diperbarui++
      }
    }
  })

  return { mode, totalDiproses, ditambahkan, diperbarui }
}

function escapeCsv(nilai: string | number | null | undefined): string {
  const str = String(nilai ?? '')
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Mengekspor seluruh transaksi aktif ke format CSV (UTF-8 BOM)
 * lengkap dengan kategori utama, subkategori, dompet, nominal bulat, dan format Rupiah.
 */
export async function eksporTransaksiCsv(
  dbInstance: ItoCashDB = db,
  options: { catatWaktu?: boolean } = {},
): Promise<string> {
  const { catatWaktu = true } = options
  if (catatWaktu) {
    await catatEksporTerakhir(new Date().toISOString(), dbInstance)
  }

  const [transaksi, kategori, dompet] = await Promise.all([
    dbInstance.transaksi.filter((t) => t.deletedAt === null).toArray(),
    dbInstance.kategori.toArray(),
    dbInstance.dompet.toArray(),
  ])

  const katMap = new Map(kategori.map((k) => [k.id, k]))
  const dompetMap = new Map(dompet.map((d) => [d.id, d]))

  const urut = [...transaksi].sort((a, b) => {
    const cmpTgl = a.tanggal.localeCompare(b.tanggal)
    if (cmpTgl !== 0) return cmpTgl
    return (a.waktu || '').localeCompare(b.waktu || '') || a.createdAt.localeCompare(b.createdAt)
  })

  const header = [
    'Tanggal',
    'Waktu',
    'Jenis',
    'Kategori Utama',
    'Subkategori',
    'Dompet',
    'Dompet Tujuan',
    'Nominal',
    'Nominal Rupiah',
    'Catatan',
    'Sumber',
  ]

  const baris = [header.map(escapeCsv).join(',')]

  for (const trx of urut) {
    const kat = trx.kategoriId ? katMap.get(trx.kategoriId) : undefined
    const katInduk = kat?.indukId ? katMap.get(kat.indukId) : kat
    const namaInduk =
      trx.jenis === 'transfer'
        ? 'Transfer'
        : trx.jenis === 'penyesuaian'
          ? 'Penyesuaian Saldo'
          : (katInduk?.nama ?? '')
    const namaSub = kat?.indukId ? kat.nama : ''
    const namaDompet = dompetMap.get(trx.dompetId)?.nama ?? trx.dompetId
    const namaTujuan = trx.dompetTujuanId
      ? (dompetMap.get(trx.dompetTujuanId)?.nama ?? trx.dompetTujuanId)
      : ''

    baris.push(
      [
        trx.tanggal,
        trx.waktu ?? '',
        trx.jenis,
        namaInduk,
        namaSub,
        namaDompet,
        namaTujuan,
        trx.nominal,
        formatRupiah(trx.nominal),
        trx.catatan,
        trx.sumber,
      ]
        .map(escapeCsv)
        .join(','),
    )
  }

  return `\uFEFF${baris.join('\r\n')}`
}

/** Menghitung jumlah hari sejak ekspor terakhir dan apakah pengingat cadangan (> 14 hari) perlu tampil */
export function hitungStatusPengingatCadangan(
  eksporTerakhirIso: string | null,
  jumlahTransaksi: number,
  sekarang = new Date(),
): { hariSejakEkspor: number | null; perluPengingat: boolean } {
  if (!eksporTerakhirIso) {
    return {
      hariSejakEkspor: null,
      perluPengingat: jumlahTransaksi > 0,
    }
  }
  const tgl = new Date(eksporTerakhirIso)
  if (Number.isNaN(tgl.getTime())) {
    return { hariSejakEkspor: null, perluPengingat: jumlahTransaksi > 0 }
  }
  const selisihMs = Math.max(0, sekarang.getTime() - tgl.getTime())
  const hariSejakEkspor = Math.floor(selisihMs / (1000 * 60 * 60 * 24))
  return {
    hariSejakEkspor,
    perluPengingat: hariSejakEkspor > BATAS_HARI_PENGINGAT_CADANGAN,
  }
}

/** Memicu unduhan berkas di browser */
export function unduhBerkas(namaFile: string, isi: string, mimeType: string): void {
  const blob = new Blob([isi], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = namaFile
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
