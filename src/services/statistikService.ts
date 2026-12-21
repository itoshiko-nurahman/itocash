import { jumlahHariDiBulan, resolusiKategoriIndukId, geserBulan } from '@/services/anggaranService'
import type { JenisTransaksi, Kategori, Transaksi } from '@/types/models'
import { getTodayIso } from '@/utils/format'

export type JenisPeriode = 'mingguan' | 'bulanan' | 'tahunan' | 'kustom'

export interface RentangPeriode {
  mulai: string // YYYY-MM-DD (inklusif)
  selesai: string // YYYY-MM-DD (inklusif)
  label: string
}

export interface RincianSubkategori {
  kategoriId: string
  nama: string
  warna: string
  nominal: number
  persenDariInduk: number
}

export interface ItemKategoriStatistik {
  kategoriId: string
  nama: string
  warna: string
  nominal: number
  persen: number
  subkategori: RincianSubkategori[]
}

export interface TitikBulanan {
  bulan: string // YYYY-MM
  label: string // mis. "Des"
  pemasukan: number
  pengeluaran: number
}

export interface TitikHarian {
  tanggal: string // YYYY-MM-DD
  hari: number // 1..31
  pemasukan: number
  pengeluaran: number
}

export interface SelisihNilai {
  bulanIni: number
  bulanLalu: number
  selisihRupiah: number
  /** Null jika bulanLalu === 0 dan bulanIni > 0 (persen tidak terdefinisi / "Baru") */
  selisihPersen: number | null
}

export interface PerbandinganKategori {
  kategoriId: string
  nama: string
  warna: string
  selisih: SelisihNilai
}

export interface PerbandinganBulanLalu {
  bulanIni: string
  bulanLalu: string
  total: SelisihNilai
  perKategori: PerbandinganKategori[]
}

const NAMA_BULAN_SINGKAT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
]

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y || 2026, (m || 1) - 1, d || 1)
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatTanggalRingkas(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return `${d} ${NAMA_BULAN_SINGKAT[m - 1]}`
}

export function formatLabelBulanSingkat(bulanIso: string): string {
  const [, m] = bulanIso.split('-').map(Number)
  if (!m || m < 1 || m > 12) return bulanIso
  return NAMA_BULAN_SINGKAT[m - 1]
}

/**
 * Menghitung rentang tanggal (mulai..selesai) dan label ramah pengguna
 * berdasarkan jenis periode dan tanggal jangkar.
 */
export function hitungRentangPeriode(
  jenis: JenisPeriode,
  jangkarIso = getTodayIso(),
  kustomMulai?: string,
  kustomSelesai?: string,
): RentangPeriode {
  if (jenis === 'kustom') {
    const a = kustomMulai || jangkarIso
    const b = kustomSelesai || jangkarIso
    const mulai = a <= b ? a : b
    const selesai = a <= b ? b : a
    return {
      mulai,
      selesai,
      label: `${formatTanggalRingkas(mulai)} – ${formatTanggalRingkas(selesai)}`,
    }
  }

  const ref = parseIsoDate(jangkarIso)

  if (jenis === 'mingguan') {
    // Minggu dimulai hari Senin (1) hingga Minggu (7)
    const dayOfWeek = ref.getDay() // 0=Min, 1=Sen, ..., 6=Sab
    const offsetKeSenin = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
    const senin = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + offsetKeSenin)
    const minggu = new Date(senin.getFullYear(), senin.getMonth(), senin.getDate() + 6)
    const mulai = toIsoDate(senin)
    const selesai = toIsoDate(minggu)
    return {
      mulai,
      selesai,
      label: `${formatTanggalRingkas(mulai)} – ${formatTanggalRingkas(selesai)}`,
    }
  }

  if (jenis === 'tahunan') {
    const y = ref.getFullYear()
    return {
      mulai: `${y}-01-01`,
      selesai: `${y}-12-31`,
      label: `Tahun ${y}`,
    }
  }

  // Default: bulanan
  const bulan = jangkarIso.slice(0, 7)
  const akhirHari = jumlahHariDiBulan(bulan)
  const [y, m] = bulan.split('-').map(Number)
  const namaBulan = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, (m || 1) - 1, 1))

  return {
    mulai: `${bulan}-01`,
    selesai: `${bulan}-${String(akhirHari).padStart(2, '0')}`,
    label: namaBulan,
  }
}

/** Menggeser tanggal jangkar sebanyak delta (-1 sebelum, +1 sesudah) sesuai jenis periode */
export function geserJangkarPeriode(
  jenis: JenisPeriode,
  jangkarIso: string,
  delta: number,
): string {
  const ref = parseIsoDate(jangkarIso)
  if (jenis === 'mingguan') {
    const next = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + delta * 7)
    return toIsoDate(next)
  }
  if (jenis === 'tahunan') {
    const next = new Date(ref.getFullYear() + delta, ref.getMonth(), 1)
    return toIsoDate(next)
  }
  if (jenis === 'bulanan') {
    const bulanBaru = geserBulan(jangkarIso.slice(0, 7), delta)
    return `${bulanBaru}-01`
  }
  return jangkarIso
}

/** Menyaring transaksi aktif (tidak dihapus) pada rentang tanggal inklusif */
export function filterTransaksiPeriode(
  transaksi: Transaksi[],
  mulai: string,
  selesai: string,
): Transaksi[] {
  return transaksi.filter(
    (t) => t.deletedAt === null && t.tanggal >= mulai && t.tanggal <= selesai,
  )
}

/**
 * Menghitung total pemasukan dan pengeluaran yang identik dengan Riwayat pada periode yang sama.
 * Transfer tidak dihitung sebagai pemasukan/pengeluaran; Biaya Admin (jenis='pengeluaran') ikut dihitung.
 */
export function hitungTotalPeriode(
  transaksi: Transaksi[],
  mulai: string,
  selesai: string,
): { pemasukan: number; pengeluaran: number } {
  let pemasukan = 0
  let pengeluaran = 0
  for (const t of filterTransaksiPeriode(transaksi, mulai, selesai)) {
    if (t.jenis === 'pemasukan') pemasukan += t.nominal
    else if (t.jenis === 'pengeluaran') pengeluaran += t.nominal
  }
  return { pemasukan, pengeluaran }
}

/**
 * Mengagregasi transaksi (pengeluaran atau pemasukan) ke kategori utama
 * beserta rincian subkategorinya untuk grafik donat.
 */
export function hitungAgregasiKategori(params: {
  transaksi: Transaksi[]
  kategori: Kategori[]
  mulai: string
  selesai: string
  jenis: Exclude<JenisTransaksi, 'transfer'>
}): { total: number; items: ItemKategoriStatistik[] } {
  const { transaksi, kategori, mulai, selesai, jenis } = params
  const kategoriMap = new Map(kategori.map((k) => [k.id, k]))

  const filtered = filterTransaksiPeriode(transaksi, mulai, selesai).filter(
    (t) => t.jenis === jenis,
  )

  const total = filtered.reduce((sum, t) => sum + t.nominal, 0)
  if (total <= 0) return { total: 0, items: [] }

  // Map indukId -> Map subId -> nominal
  const indukTotalMap = new Map<string, number>()
  const subMapPerInduk = new Map<string, Map<string, number>>()

  for (const trx of filtered) {
    const indukId = resolusiKategoriIndukId(trx.kategoriId, kategoriMap) ?? 'tanpa-kategori'
    indukTotalMap.set(indukId, (indukTotalMap.get(indukId) ?? 0) + trx.nominal)

    const subKey = trx.kategoriId ?? indukId
    let subMap = subMapPerInduk.get(indukId)
    if (!subMap) {
      subMap = new Map<string, number>()
      subMapPerInduk.set(indukId, subMap)
    }
    subMap.set(subKey, (subMap.get(subKey) ?? 0) + trx.nominal)
  }

  const items: ItemKategoriStatistik[] = Array.from(indukTotalMap.entries())
    .map(([indukId, nominal]) => {
      const katInduk = kategoriMap.get(indukId)
      const subEntries = subMapPerInduk.get(indukId) ?? new Map<string, number>()
      const subkategori: RincianSubkategori[] = Array.from(subEntries.entries())
        .map(([subId, subNom]) => {
          const katSub = kategoriMap.get(subId)
          return {
            kategoriId: subId,
            nama:
              subId === indukId
                ? `${katInduk?.nama ?? 'Lainnya'} (Umum)`
                : (katSub?.nama ?? 'Lainnya'),
            warna: katSub?.warna ?? katInduk?.warna ?? '#94A3B8',
            nominal: subNom,
            persenDariInduk: Math.round((subNom / nominal) * 100),
          }
        })
        .sort((a, b) => b.nominal - a.nominal)

      return {
        kategoriId: indukId,
        nama: katInduk?.nama ?? 'Lainnya',
        warna: katInduk?.warna ?? '#94A3B8',
        nominal,
        persen: Math.round((nominal / total) * 100),
        subkategori,
      }
    })
    .sort((a, b) => b.nominal - a.nominal)

  return { total, items }
}

/**
 * Menghasilkan deret pemasukan & pengeluaran bulanan selama N bulan terakhir
 * yang berakhir pada `bulanAkhir` (YYYY-MM).
 */
export function hitungSeriBulanan(
  transaksi: Transaksi[],
  bulanAkhir: string,
  jumlahBulan = 6,
): TitikBulanan[] {
  const n = Math.max(1, jumlahBulan)
  const daftarBulan: string[] = []
  for (let i = n - 1; i >= 0; i--) {
    daftarBulan.push(geserBulan(bulanAkhir, -i))
  }

  const map = new Map<string, { pemasukan: number; pengeluaran: number }>()
  for (const bln of daftarBulan) {
    map.set(bln, { pemasukan: 0, pengeluaran: 0 })
  }

  for (const trx of transaksi) {
    if (trx.deletedAt !== null || trx.jenis === 'transfer') continue
    const bln = trx.tanggal.slice(0, 7)
    const entry = map.get(bln)
    if (!entry) continue
    if (trx.jenis === 'pemasukan') entry.pemasukan += trx.nominal
    else if (trx.jenis === 'pengeluaran') entry.pengeluaran += trx.nominal
  }

  return daftarBulan.map((bulan) => {
    const val = map.get(bulan)!
    return {
      bulan,
      label: formatLabelBulanSingkat(bulan),
      pemasukan: val.pemasukan,
      pengeluaran: val.pengeluaran,
    }
  })
}

/**
 * Menghasilkan deret pengeluaran & pemasukan per hari (1 s.d. akhir bulan)
 * untuk bulan tertentu (YYYY-MM), dipakai oleh grafik batang Harian dan Heatmap.
 */
export function hitungSeriHarian(transaksi: Transaksi[], bulanIso: string): TitikHarian[] {
  const totalHari = jumlahHariDiBulan(bulanIso)
  const hasil: TitikHarian[] = []
  const indeksHari = new Map<number, TitikHarian>()

  for (let h = 1; h <= totalHari; h++) {
    const titik: TitikHarian = {
      tanggal: `${bulanIso}-${String(h).padStart(2, '0')}`,
      hari: h,
      pemasukan: 0,
      pengeluaran: 0,
    }
    hasil.push(titik)
    indeksHari.set(h, titik)
  }

  for (const trx of transaksi) {
    if (trx.deletedAt !== null || trx.jenis === 'transfer') continue
    if (trx.tanggal.slice(0, 7) !== bulanIso) continue
    const hari = Number(trx.tanggal.slice(8, 10))
    const titik = indeksHari.get(hari)
    if (!titik) continue
    if (trx.jenis === 'pemasukan') titik.pemasukan += trx.nominal
    else if (trx.jenis === 'pengeluaran') titik.pengeluaran += trx.nominal
  }

  return hasil
}

/** Menghitung selisih rupiah dan persen antara bulan ini dan bulan lalu */
export function hitungSelisihNilai(bulanIni: number, bulanLalu: number): SelisihNilai {
  const selisihRupiah = bulanIni - bulanLalu
  let selisihPersen: number | null
  if (bulanLalu === 0) {
    selisihPersen = bulanIni === 0 ? 0 : null
  } else {
    selisihPersen = Math.round((selisihRupiah / bulanLalu) * 100)
  }

  return {
    bulanIni,
    bulanLalu,
    selisihRupiah,
    selisihPersen,
  }
}

/**
 * Menghitung perbandingan bulan terpilih terhadap bulan sebelumnya
 * untuk total dan setiap kategori utama (pengeluaran atau pemasukan).
 */
export function hitungPerbandinganBulanLalu(params: {
  transaksi: Transaksi[]
  kategori: Kategori[]
  bulanIni: string
  jenis: Exclude<JenisTransaksi, 'transfer'>
}): PerbandinganBulanLalu {
  const { transaksi, kategori, bulanIni, jenis } = params
  const bulanLalu = geserBulan(bulanIni, -1)

  const rentangIni = hitungRentangPeriode('bulanan', `${bulanIni}-01`)
  const rentangLalu = hitungRentangPeriode('bulanan', `${bulanLalu}-01`)

  const aggIni = hitungAgregasiKategori({
    transaksi,
    kategori,
    mulai: rentangIni.mulai,
    selesai: rentangIni.selesai,
    jenis,
  })
  const aggLalu = hitungAgregasiKategori({
    transaksi,
    kategori,
    mulai: rentangLalu.mulai,
    selesai: rentangLalu.selesai,
    jenis,
  })

  const mapIni = new Map(aggIni.items.map((i) => [i.kategoriId, i]))
  const mapLalu = new Map(aggLalu.items.map((i) => [i.kategoriId, i]))
  const semuaId = new Set<string>([...mapIni.keys(), ...mapLalu.keys()])

  const perKategori: PerbandinganKategori[] = Array.from(semuaId)
    .map((kategoriId) => {
      const itemIni = mapIni.get(kategoriId)
      const itemLalu = mapLalu.get(kategoriId)
      const nomIni = itemIni?.nominal ?? 0
      const nomLalu = itemLalu?.nominal ?? 0
      return {
        kategoriId,
        nama: itemIni?.nama ?? itemLalu?.nama ?? 'Lainnya',
        warna: itemIni?.warna ?? itemLalu?.warna ?? '#94A3B8',
        selisih: hitungSelisihNilai(nomIni, nomLalu),
      }
    })
    .sort((a, b) => Math.abs(b.selisih.selisihRupiah) - Math.abs(a.selisih.selisihRupiah))

  return {
    bulanIni,
    bulanLalu,
    total: hitungSelisihNilai(aggIni.total, aggLalu.total),
    perKategori,
  }
}
