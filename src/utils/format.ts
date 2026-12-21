/**
 * Utilitas pemformatan angka Rupiah, tanggal lokal, dan generator ID.
 */

const numberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
})

export interface FormatRupiahOptions {
  /** Tambahkan tanda '+' untuk nominal positif */
  tampilkanTanda?: boolean
  /** Format singkat untuk grafik/kartu sempit, mis. Rp 1,2 jt */
  ringkas?: boolean
}

/**
 * Memformat nominal ke format "Rp 1.264.000" dengan spasi ASCII standar.
 */
export function formatRupiah(nominal: number, options: FormatRupiahOptions = {}): string {
  const { tampilkanTanda = false, ringkas = false } = options
  const nilai = Math.round(Number.isFinite(nominal) ? nominal : 0)
  const negatif = nilai < 0
  const absolut = Math.abs(nilai)

  const tanda = negatif ? '-' : tampilkanTanda && absolut > 0 ? '+' : ''

  if (ringkas) {
    if (absolut >= 1_000_000_000) {
      const m = (absolut / 1_000_000_000).toFixed(1).replace('.', ',').replace(',0', '')
      return `${tanda}Rp ${m} M`
    }
    if (absolut >= 1_000_000) {
      const jt = (absolut / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')
      return `${tanda}Rp ${jt} jt`
    }
    if (absolut >= 100_000) {
      const rb = Math.round(absolut / 1_000)
      return `${tanda}Rp ${rb} rb`
    }
  }

  return `${tanda}Rp ${numberFormatter.format(absolut)}`
}

/** Menghasilkan UUID v4 aman untuk identitas entitas offline-first */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

/** Mengembalikan tanggal hari ini dalam format YYYY-MM-DD sesuai waktu lokal */
export function getTodayIso(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Mengembalikan bulan berjalan dalam format YYYY-MM */
export function getCurrentMonthIso(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

/** Memformat bulan YYYY-MM ke label Indonesia, mis. "Desember 2026" */
export function formatBulanTahun(bulanIso: string): string {
  const [y, m] = bulanIso.split('-').map(Number)
  if (!y || !m) return bulanIso
  const d = new Date(y, m - 1, 1)
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(d)
}

/** Memformat tanggal YYYY-MM-DD ke label ringkas, mis. "Sel, 22 Des" */
export function formatTanggalPendek(tanggalIso: string): string {
  const [y, m, day] = tanggalIso.split('-').map(Number)
  if (!y || !m || !day) return tanggalIso
  const d = new Date(y, m - 1, day)
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(d)
}
