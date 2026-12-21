import type { AturanInputCepat, Kategori } from '@/types/models'
import { generateId, getTodayIso } from '@/utils/format'

export interface DrafInputCepat {
  id: string
  jenis: 'pengeluaran' | 'pemasukan'
  nominal: number
  kategoriId: string
  dompetId: string
  tanggal: string
  catatan: string
  mentah: string
}

export interface ParseInputCepatOptions {
  aturan: AturanInputCepat[]
  kategori: Kategori[]
  dompetDefaultId: string
  tanggal?: string
}

const DEFAULT_KATEGORI_KELUAR_ID = 'kat-pengeluaran-lainnya'
const KATEGORI_KAFE_ID = 'kat-makan-kafe'
const KATEGORI_MAKAN_INDUK_ID = 'kat-makan'

/**
 * Pola angka nominal:
 * - Satuan: 1,5jt, 1.5 juta, 2rb, 2 ribu, 5k, 2,5k
 * - Pemisah ribuan titik: 15.000, 1.250.000
 * - Angka polos: 10 (dianggap 10.000 jika < 1000), 15000 (tetap 15.000)
 */
const NOMINAL_REGEX =
  /(?:rp\.?\s*)?(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)\s*(jt|juta|rb|ribu|k)?\b/gi

/**
 * Mengurai satu token angka+satuan menjadi bilangan bulat Rupiah.
 */
export function parseNominalToken(angkaRaw: string, satuanRaw?: string): number | null {
  const satuan = (satuanRaw || '').toLowerCase()

  // Kasus angka dengan pemisah ribuan titik, mis. "15.000" atau "1.250.000"
  if (/^\d{1,3}(?:\.\d{3})+$/.test(angkaRaw) && !satuan) {
    const val = Number(angkaRaw.replace(/\./g, ''))
    return Number.isFinite(val) && val > 0 ? Math.round(val) : null
  }

  const normalized = angkaRaw.replace(',', '.')
  const angka = Number(normalized)
  if (!Number.isFinite(angka) || angka <= 0) return null

  if (satuan === 'jt' || satuan === 'juta') {
    return Math.round(angka * 1_000_000)
  }
  if (satuan === 'rb' || satuan === 'ribu' || satuan === 'k') {
    return Math.round(angka * 1_000)
  }

  // Angka polos tanpa satuan di bawah 1.000 dianggap ribuan (mis. 10 -> Rp 10.000)
  if (angka < 1000) {
    return Math.round(angka * 1_000)
  }

  return Math.round(angka)
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function mengandungKataKunci(teksLower: string, kataKunci: string): boolean {
  const k = kataKunci.trim().toLowerCase()
  if (!k) return false
  const regex = new RegExp(`(?:^|\\b|\\s)${escapeRegExp(k)}(?:\\b|\\s|$)`, 'i')
  return regex.test(teksLower)
}

/**
 * Membersihkan frasa item dari pengantar konteks ("ke cafe beli", "ada", "beli") dan token nominal.
 */
function bersihkanCatatan(segmen: string, matchNominalText: string | null): string {
  let teks = segmen
  if (matchNominalText) {
    teks = teks.replace(matchNominalText, ' ')
  }

  teks = teks
    .replace(/^\s*(?:ke\s+(?:cafe|kafe)\s+)?(?:beli|bayar|jajan|ada|buat|untuk|dan)\s+/i, '')
    .replace(/^\s*(?:beli|bayar|jajan|ada)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()

  return teks || segmen.trim()
}

/**
 * Mendeteksi konteks tempat/kategori di level kalimat (mis. "cafe"/"kafe" -> Kafe & Kopi).
 */
function deteksiKonteksKalimat(
  kalimatLower: string,
  kategoriAktif: Kategori[],
): string | null {
  if (mengandungKataKunci(kalimatLower, 'cafe') || mengandungKataKunci(kalimatLower, 'kafe')) {
    const adaKafe = kategoriAktif.find((k) => k.id === KATEGORI_KAFE_ID)
    if (adaKafe) return adaKafe.id
  }
  return null
}

function apakahKategoriMakanan(kategoriId: string | null, kategoriMap: Map<string, Kategori>): boolean {
  if (!kategoriId) return false
  const kat = kategoriMap.get(kategoriId)
  if (!kat) return false
  return kat.id === KATEGORI_MAKAN_INDUK_ID || kat.indukId === KATEGORI_MAKAN_INDUK_ID
}

/**
 * Menebak kategori untuk satu segmen berdasarkan aturan aktif, kata kunci kategori, dan konteks kalimat.
 */
function tebakKategoriSegmen(
  segmenLower: string,
  aturanAktif: AturanInputCepat[],
  kategoriAktif: Kategori[],
  kategoriMap: Map<string, Kategori>,
  konteksKategoriId: string | null,
): { kategoriId: string; aturanCocok: AturanInputCepat | null } {
  const aturanUrut = [...aturanAktif].sort((a, b) => b.kataKunci.length - a.kataKunci.length)
  let aturanCocok: AturanInputCepat | null = null
  for (const rule of aturanUrut) {
    if (mengandungKataKunci(segmenLower, rule.kataKunci)) {
      aturanCocok = rule
      break
    }
  }

  if (aturanCocok?.kategoriId && kategoriMap.has(aturanCocok.kategoriId)) {
    if (
      konteksKategoriId === KATEGORI_KAFE_ID &&
      apakahKategoriMakanan(aturanCocok.kategoriId, kategoriMap)
    ) {
      return { kategoriId: KATEGORI_KAFE_ID, aturanCocok }
    }
    return { kategoriId: aturanCocok.kategoriId, aturanCocok }
  }

  const kategoriUrut = [...kategoriAktif]
    .filter((k) => k.jenis === 'pengeluaran')
    .sort((a, b) => {
      if (a.indukId && !b.indukId) return -1
      if (!a.indukId && b.indukId) return 1
      return a.urutan - b.urutan
    })

  for (const kat of kategoriUrut) {
    const daftarKata = kat.kataKunci ?? []
    for (const kw of daftarKata) {
      if (mengandungKataKunci(segmenLower, kw)) {
        if (konteksKategoriId === KATEGORI_KAFE_ID && apakahKategoriMakanan(kat.id, kategoriMap)) {
          return { kategoriId: KATEGORI_KAFE_ID, aturanCocok }
        }
        return { kategoriId: kat.id, aturanCocok }
      }
    }
  }

  if (konteksKategoriId && kategoriMap.has(konteksKategoriId)) {
    return { kategoriId: konteksKategoriId, aturanCocok }
  }

  return { kategoriId: DEFAULT_KATEGORI_KELUAR_ID, aturanCocok }
}

/**
 * Fungsi murni parser Input Cepat satu baris.
 * Contoh: "ke cafe beli es teh 5k, nasi goreng 10, ada parkir"
 * -> 3 draf: es teh Rp 5.000 (Kafe & Kopi), nasi goreng Rp 10.000 (Kafe & Kopi), parkir Rp 2.000 (Parkir).
 */
export function parseInputCepat(
  teks: string,
  options: ParseInputCepatOptions,
): DrafInputCepat[] {
  const bersih = teks.trim()
  if (!bersih) return []

  const tanggal = options.tanggal ?? getTodayIso()
  const aturanAktif = options.aturan.filter((a) => a.aktif && a.deletedAt === null)
  const kategoriAktif = options.kategori.filter((k) => k.deletedAt === null)
  const kategoriMap = new Map(kategoriAktif.map((k) => [k.id, k]))

  const konteksKategoriId = deteksiKonteksKalimat(bersih.toLowerCase(), kategoriAktif)

  // Pisah per koma, tetapi jangan memecah koma desimal di antara angka seperti "1,5jt"
  const segmenList = bersih
    .split(/,(?!\d)/)
    .map((s) => s.trim())
    .filter(Boolean)

  const hasil: DrafInputCepat[] = []

  for (const segmen of segmenList) {
    const segmenLower = segmen.toLowerCase()

    NOMINAL_REGEX.lastIndex = 0
    let matchTerakhir: RegExpExecArray | null = null
    let m: RegExpExecArray | null
    while ((m = NOMINAL_REGEX.exec(segmen)) !== null) {
      matchTerakhir = m
    }

    let nominal: number | null = null
    if (matchTerakhir) {
      nominal = parseNominalToken(matchTerakhir[1], matchTerakhir[2])
    }

    const { kategoriId, aturanCocok } = tebakKategoriSegmen(
      segmenLower,
      aturanAktif,
      kategoriAktif,
      kategoriMap,
      konteksKategoriId,
    )

    if (nominal === null && aturanCocok?.nominalDefault && aturanCocok.nominalDefault > 0) {
      nominal = Math.round(aturanCocok.nominalDefault)
    }

    if (nominal === null || nominal <= 0) continue

    const catatan = bersihkanCatatan(segmen, matchTerakhir ? matchTerakhir[0] : null)

    hasil.push({
      id: generateId(),
      jenis: 'pengeluaran',
      nominal,
      kategoriId,
      dompetId: aturanCocok?.dompetId || options.dompetDefaultId,
      tanggal,
      catatan,
      mentah: segmen,
    })
  }

  return hasil
}
