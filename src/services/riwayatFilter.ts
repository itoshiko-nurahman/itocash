import { geserBulan } from '@/services/anggaranService'
import type { Dompet, Kategori, Transaksi } from '@/types/models'
import { getCurrentMonthIso } from '@/utils/format'

export type PeriodeFilterRiwayat =
  | 'semua'
  | 'hari-ini'
  | '7-hari'
  | 'bulan-ini'
  | 'bulan-lalu'
  | 'per-bulan'
  | 'pilih-tanggal'

export type JenisFilterRiwayat = 'semua' | Transaksi['jenis']

export interface FilterRiwayat {
  kueri: string
  periode: PeriodeFilterRiwayat
  /** Bulan pilihan (YYYY-MM) untuk periode 'per-bulan'; kosong berarti bulan berjalan */
  bulan: string
  tanggalDari: string
  tanggalSampai: string
  jenis: JenisFilterRiwayat
  kategoriId: string
  dompetId: string
}

export interface RentangTanggalRiwayat {
  mulai: string | null
  selesai: string | null
  terbalik: boolean
}

export interface RingkasanRiwayat {
  jumlah: number
  totalMasuk: number
  totalKeluar: number
}

export interface HasilFilterRiwayat {
  items: Transaksi[]
  ringkasan: RingkasanRiwayat
  rentang: RentangTanggalRiwayat
  rentangTerbalik: boolean
}

export function buatFilterRiwayatDefault(): FilterRiwayat {
  return {
    kueri: '',
    periode: 'semua',
    bulan: '',
    tanggalDari: '',
    tanggalSampai: '',
    jenis: 'semua',
    kategoriId: '',
    dompetId: '',
  }
}

export function adaFilterAktif(filter: FilterRiwayat): boolean {
  return (
    filter.kueri.trim() !== '' ||
    filter.periode !== 'semua' ||
    filter.jenis !== 'semua' ||
    filter.kategoriId !== '' ||
    filter.dompetId !== ''
  )
}

/** Mengonversi Date lokal atau string YYYY-MM-DD menjadi komponen tanggal lokal */
function keTanggalLokal(input: string | Date): { y: number; m: number; d: number } {
  if (input instanceof Date) {
    return {
      y: input.getFullYear(),
      m: input.getMonth() + 1,
      d: input.getDate(),
    }
  }
  const [y, m, d] = input.split('-').map(Number)
  return {
    y: y || 1970,
    m: m || 1,
    d: d || 1,
  }
}

function formatIsoLokal(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function bulanBerjalan(hariIni: string | Date): string {
  return hariIni instanceof Date ? getCurrentMonthIso(hariIni) : hariIni.slice(0, 7)
}

/** Bulan (YYYY-MM) yang sedang ditampilkan filter, atau null jika periodenya bukan satu bulan penuh */
export function bulanTerpilihRiwayat(
  filter: Pick<FilterRiwayat, 'periode' | 'bulan'>,
  hariIni: string | Date,
): string | null {
  const berjalan = bulanBerjalan(hariIni)
  if (filter.periode === 'per-bulan') return filter.bulan || berjalan
  if (filter.periode === 'bulan-ini') return berjalan
  if (filter.periode === 'bulan-lalu') return geserBulan(berjalan, -1)
  return null
}

/**
 * Daftar bulan (YYYY-MM, terbaru dulu) dari transaksi aktif tertua sampai terbaru.
 * Bulan berjalan selalu masuk, dan bulan tanpa transaksi di tengah tidak dilewati.
 */
export function daftarBulanRiwayat(transaksi: Transaksi[], hariIni: string | Date): string[] {
  let awal = bulanBerjalan(hariIni)
  let akhir = awal
  for (const trx of transaksi) {
    if (trx.deletedAt !== null) continue
    const bulan = trx.tanggal.slice(0, 7)
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)) continue
    if (bulan < awal) awal = bulan
    if (bulan > akhir) akhir = bulan
  }

  const hasil: string[] = []
  for (let bulan = akhir; bulan >= awal; bulan = geserBulan(bulan, -1)) {
    hasil.push(bulan)
  }
  return hasil
}

/**
 * Menghitung batas tanggal lokal (YYYY-MM-DD, inklusif) untuk periode filter Riwayat.
 * Tidak menggunakan konversi UTC agar pergantian hari, bulan, dan tahun sesuai jam lokal.
 */
export function hitungRentangPeriodeRiwayat(
  periode: PeriodeFilterRiwayat,
  hariIni: string | Date,
  tanggalDari = '',
  tanggalSampai = '',
  bulan = '',
): RentangTanggalRiwayat {
  if (periode === 'semua') {
    return { mulai: null, selesai: null, terbalik: false }
  }

  if (periode === 'pilih-tanggal') {
    const dari = tanggalDari.trim() || null
    const sampai = tanggalSampai.trim() || null
    if (dari && sampai && dari > sampai) {
      return { mulai: dari, selesai: sampai, terbalik: true }
    }
    return { mulai: dari, selesai: sampai, terbalik: false }
  }

  if (periode === 'per-bulan') {
    const { y, m } = keTanggalLokal(`${bulan || bulanBerjalan(hariIni)}-01`)
    return {
      mulai: formatIsoLokal(new Date(y, m - 1, 1)),
      selesai: formatIsoLokal(new Date(y, m, 0)),
      terbalik: false,
    }
  }

  const { y, m, d } = keTanggalLokal(hariIni)
  const ref = new Date(y, m - 1, d)
  const hariIniIso = formatIsoLokal(ref)

  if (periode === 'hari-ini') {
    return { mulai: hariIniIso, selesai: hariIniIso, terbalik: false }
  }

  if (periode === '7-hari') {
    const mulaiDate = new Date(y, m - 1, d - 6)
    return {
      mulai: formatIsoLokal(mulaiDate),
      selesai: hariIniIso,
      terbalik: false,
    }
  }

  if (periode === 'bulan-ini') {
    const awal = new Date(y, m - 1, 1)
    const akhir = new Date(y, m, 0)
    return {
      mulai: formatIsoLokal(awal),
      selesai: formatIsoLokal(akhir),
      terbalik: false,
    }
  }

  // periode === 'bulan-lalu'
  const awalBulanLalu = new Date(y, m - 2, 1)
  const akhirBulanLalu = new Date(y, m - 1, 0)
  return {
    mulai: formatIsoLokal(awalBulanLalu),
    selesai: formatIsoLokal(akhirBulanLalu),
    terbalik: false,
  }
}

/**
 * Mengurai kata menjadi bilangan nominal utuh jika berbentuk angka murni
 * (mis. "2500", "25000") atau angka dengan pemisah ribuan yang valid
 * (mis. "2.500", "25.000", "25,000"). Mengembalikan null jika bukan nominal utuh.
 */
function parseNominalUtuh(kata: string): number | null {
  if (/^\d+$/.test(kata)) {
    return Number(kata)
  }
  if (/^\d{1,3}(?:\.\d{3})+$/.test(kata) || /^\d{1,3}(?:,\d{3})+$/.test(kata)) {
    return Number(kata.replace(/[.,]/g, ''))
  }
  return null
}

function cocokPencarian(
  trx: Transaksi,
  kataDaftar: string[],
  kategoriMap: Map<string, Kategori>,
  dompetMap: Map<string, Dompet>,
): boolean {
  if (kataDaftar.length === 0) return true

  const kat = trx.kategoriId ? kategoriMap.get(trx.kategoriId) : undefined
  const induk = kat?.indukId ? kategoriMap.get(kat.indukId) : undefined
  const dompetAsal = dompetMap.get(trx.dompetId)?.nama ?? ''
  const dompetTujuan = trx.dompetTujuanId ? (dompetMap.get(trx.dompetTujuanId)?.nama ?? '') : ''

  const labelJenis = trx.jenis === 'penyesuaian' ? 'penyesuaian saldo' : ''

  const gabunganTeks = [trx.catatan ?? '', kat?.nama ?? '', induk?.nama ?? '', dompetAsal, dompetTujuan, labelJenis]
    .join(' ')
    .toLowerCase()

  const nominalTrx = Math.abs(Math.round(trx.nominal))

  for (const kata of kataDaftar) {
    if (gabunganTeks.includes(kata)) continue

    const nominalKata = parseNominalUtuh(kata)
    if (nominalKata !== null && nominalKata === nominalTrx) continue

    return false
  }

  return true
}

/**
 * Menghitung ringkasan jumlah transaksi, total pemasukan, dan total pengeluaran.
 * Transfer dan penyesuaian saldo masuk hitungan jumlah, tetapi tidak dihitung masuk ataupun keluar.
 */
export function hitungRingkasanRiwayat(items: Transaksi[]): RingkasanRiwayat {
  let totalMasuk = 0
  let totalKeluar = 0
  for (const trx of items) {
    if (trx.jenis === 'pemasukan') totalMasuk += trx.nominal
    else if (trx.jenis === 'pengeluaran') totalKeluar += trx.nominal
  }
  return {
    jumlah: items.length,
    totalMasuk,
    totalKeluar,
  }
}

/**
 * Fungsi murni untuk menyaring daftar transaksi Riwayat berdasarkan teks pencarian dan filter.
 * Semua filter digabung dengan logika DAN.
 */
export function filterTransaksiRiwayat(params: {
  transaksi: Transaksi[]
  kategori: Kategori[]
  dompet: Dompet[]
  filter: FilterRiwayat
  hariIni: string | Date
}): HasilFilterRiwayat {
  const { transaksi, kategori, dompet, filter, hariIni } = params

  const rentang = hitungRentangPeriodeRiwayat(
    filter.periode,
    hariIni,
    filter.tanggalDari,
    filter.tanggalSampai,
    filter.bulan,
  )

  if (rentang.terbalik) {
    return {
      items: [],
      ringkasan: { jumlah: 0, totalMasuk: 0, totalKeluar: 0 },
      rentang,
      rentangTerbalik: true,
    }
  }

  const kategoriMap = new Map(kategori.map((k) => [k.id, k]))
  const dompetMap = new Map(dompet.map((d) => [d.id, d]))
  const kataDaftar = filter.kueri
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)

  const hasil: Transaksi[] = []

  for (const trx of transaksi) {
    if (trx.deletedAt !== null) continue

    if (rentang.mulai && trx.tanggal < rentang.mulai) continue
    if (rentang.selesai && trx.tanggal > rentang.selesai) continue

    if (filter.jenis !== 'semua' && trx.jenis !== filter.jenis) continue

    if (filter.kategoriId) {
      if (!trx.kategoriId) continue
      const kat = kategoriMap.get(trx.kategoriId)
      const cocokLangsung = trx.kategoriId === filter.kategoriId
      const cocokInduk = kat?.indukId === filter.kategoriId
      if (!cocokLangsung && !cocokInduk) continue
    }

    if (filter.dompetId) {
      const cocokAsal = trx.dompetId === filter.dompetId
      const cocokTujuan = trx.jenis === 'transfer' && trx.dompetTujuanId === filter.dompetId
      if (!cocokAsal && !cocokTujuan) continue
    }

    if (!cocokPencarian(trx, kataDaftar, kategoriMap, dompetMap)) continue

    hasil.push(trx)
  }

  return {
    items: hasil,
    ringkasan: hitungRingkasanRiwayat(hasil),
    rentang,
    rentangTerbalik: false,
  }
}
