import { db, type ItoCashDB } from '@/db/database'
import type { JenisUtang, PembayaranUtang, Utang } from '@/types/models'
import { generateId } from '@/utils/format'

export interface UtangInput {
  jenis: JenisUtang
  nama: string
  nominal: number
  tanggal: string
  jatuhTempo?: string | null
  catatan?: string
  dompetId?: string | null
  pengaruhiSaldo?: boolean
}

export interface PembayaranInput {
  utangId: string
  nominal: number
  tanggal: string
  catatan?: string
  dompetId?: string | null
  pengaruhiSaldo?: boolean
}

export interface StatusUtang {
  utang: Utang
  pembayaran: PembayaranUtang[]
  terbayar: number
  sisa: number
  persen: number
  lunas: boolean
  /** Hari lewat jatuh tempo (positif), hari menuju jatuh tempo (negatif), atau null jika tanpa jatuh tempo / sudah lunas */
  selisihHariJatuhTempo: number | null
}

export interface RingkasanUtang {
  totalHutang: number
  totalPiutang: number
}

export interface KelompokOrang {
  /** Kunci pengelompokan (nama huruf kecil tanpa spasi berlebih) */
  kunci: string
  /** Nama yang ditampilkan (penulisan dari catatan terbaru) */
  nama: string
  hutangSisa: number
  piutangSisa: number
  /** Positif: orang ini masih berhutang padamu. Negatif: kamu masih berhutang padanya. */
  bersih: number
  daftar: StatusUtang[]
}

const MS_PER_HARI = 24 * 60 * 60 * 1000

export function normalisasiNama(nama: string): string {
  return nama.trim().replace(/\s+/g, ' ')
}

export function kunciNama(nama: string): string {
  return normalisasiNama(nama).toLowerCase()
}

function hariKeAngka(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / MS_PER_HARI
}

/** Menghitung terbayar, sisa, dan status jatuh tempo satu catatan dari daftar pembayaran aktifnya. */
export function hitungStatusUtang(
  utang: Utang,
  semuaPembayaran: PembayaranUtang[],
  hariIni: string,
): StatusUtang {
  const pembayaran = semuaPembayaran
    .filter((p) => p.deletedAt === null && p.utangId === utang.id)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt.localeCompare(a.createdAt))
  const terbayar = pembayaran.reduce((acc, p) => acc + p.nominal, 0)
  const sisa = Math.max(0, utang.nominal - terbayar)
  const lunas = sisa === 0
  const persen = utang.nominal > 0 ? Math.min(100, Math.round((terbayar / utang.nominal) * 100)) : 0

  let selisihHariJatuhTempo: number | null = null
  if (!lunas && utang.jatuhTempo) {
    selisihHariJatuhTempo = hariKeAngka(hariIni) - hariKeAngka(utang.jatuhTempo)
  }

  return { utang, pembayaran, terbayar, sisa, persen, lunas, selisihHariJatuhTempo }
}

export function hitungRingkasanUtang(
  utangAktif: Utang[],
  pembayaranAktif: PembayaranUtang[],
  hariIni: string,
): RingkasanUtang {
  let totalHutang = 0
  let totalPiutang = 0
  for (const u of utangAktif) {
    if (u.deletedAt !== null) continue
    const { sisa } = hitungStatusUtang(u, pembayaranAktif, hariIni)
    if (u.jenis === 'hutang') totalHutang += sisa
    else totalPiutang += sisa
  }
  return { totalHutang, totalPiutang }
}

/** Mengelompokkan catatan per orang untuk tampilan riwayat per orang. Urut dari nilai bersih terbesar. */
export function kelompokkanPerOrang(
  utangAktif: Utang[],
  pembayaranAktif: PembayaranUtang[],
  hariIni: string,
): KelompokOrang[] {
  const peta = new Map<string, KelompokOrang>()
  const terbaru = [...utangAktif]
    .filter((u) => u.deletedAt === null)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt.localeCompare(a.createdAt))

  for (const u of terbaru) {
    const kunci = kunciNama(u.nama)
    let kelompok = peta.get(kunci)
    if (!kelompok) {
      kelompok = {
        kunci,
        nama: normalisasiNama(u.nama),
        hutangSisa: 0,
        piutangSisa: 0,
        bersih: 0,
        daftar: [],
      }
      peta.set(kunci, kelompok)
    }
    const status = hitungStatusUtang(u, pembayaranAktif, hariIni)
    kelompok.daftar.push(status)
    if (u.jenis === 'hutang') kelompok.hutangSisa += status.sisa
    else kelompok.piutangSisa += status.sisa
  }

  const hasil = [...peta.values()]
  for (const k of hasil) k.bersih = k.piutangSisa - k.hutangSisa
  return hasil.sort(
    (a, b) => Math.abs(b.bersih) - Math.abs(a.bersih) || a.nama.localeCompare(b.nama),
  )
}

/**
 * Pengaruh seluruh catatan hutang piutang terhadap saldo satu dompet.
 * Hutang baru: uang masuk (+). Piutang baru: uang keluar (-).
 * Bayar hutang: uang keluar (-). Terima pembayaran piutang: uang masuk (+).
 * Hanya catatan dengan pengaruhiSaldo = true dan dompetId yang cocok yang dihitung.
 */
export function selisihSaldoDariUtang(
  dompetId: string,
  utangAktif: Utang[],
  pembayaranAktif: PembayaranUtang[],
): number {
  const jenisPerUtang = new Map(utangAktif.map((u) => [u.id, u.jenis]))
  let selisih = 0

  for (const u of utangAktif) {
    if (u.deletedAt !== null || !u.pengaruhiSaldo || u.dompetId !== dompetId) continue
    selisih += u.jenis === 'hutang' ? u.nominal : -u.nominal
  }

  for (const p of pembayaranAktif) {
    if (p.deletedAt !== null || !p.pengaruhiSaldo || p.dompetId !== dompetId) continue
    const jenis = jenisPerUtang.get(p.utangId)
    if (!jenis) continue
    selisih += jenis === 'hutang' ? -p.nominal : p.nominal
  }

  return selisih
}

function validasiNominal(nilai: unknown, label: string): number {
  const nominal = Math.round(Number(nilai) || 0)
  if (nominal <= 0) throw new Error(`${label} harus lebih dari 0.`)
  return nominal
}

function validasiTanggal(tanggal: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) throw new Error('Tanggal tidak valid.')
  return tanggal
}

async function pastikanDompetAda(dompetId: string, dbInstance: ItoCashDB) {
  const dompet = await dbInstance.dompet.get(dompetId)
  if (!dompet || dompet.deletedAt !== null) throw new Error('Dompet yang dipilih tidak ditemukan.')
}

export async function tambahUtang(input: UtangInput, dbInstance: ItoCashDB = db): Promise<Utang> {
  const nama = normalisasiNama(input.nama)
  if (!nama) throw new Error('Nama orang wajib diisi.')
  const nominal = validasiNominal(input.nominal, 'Nominal')
  const tanggal = validasiTanggal(input.tanggal)
  const jatuhTempo = input.jatuhTempo?.trim() ? validasiTanggal(input.jatuhTempo.trim()) : null
  if (jatuhTempo && jatuhTempo < tanggal) {
    throw new Error('Jatuh tempo tidak boleh lebih awal dari tanggal pinjaman.')
  }

  const pengaruhiSaldo = Boolean(input.pengaruhiSaldo)
  const dompetId = input.dompetId || null
  if (pengaruhiSaldo) {
    if (!dompetId) throw new Error('Pilih dompet agar saldo bisa ikut berubah.')
    await pastikanDompetAda(dompetId, dbInstance)
  }

  const now = new Date().toISOString()
  const baru: Utang = {
    id: generateId(),
    jenis: input.jenis,
    nama,
    nominal,
    tanggal,
    jatuhTempo,
    catatan: (input.catatan ?? '').trim(),
    dompetId: pengaruhiSaldo ? dompetId : null,
    pengaruhiSaldo,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }
  await dbInstance.utang.add(baru)
  return baru
}

/**
 * Mengubah catatan. Nominal pokok tidak boleh lebih kecil dari total yang sudah dibayar.
 */
export async function ubahUtang(
  id: string,
  input: UtangInput,
  dbInstance: ItoCashDB = db,
): Promise<Utang> {
  const lama = await dbInstance.utang.get(id)
  if (!lama || lama.deletedAt !== null) throw new Error('Catatan tidak ditemukan.')

  const nama = normalisasiNama(input.nama)
  if (!nama) throw new Error('Nama orang wajib diisi.')
  const nominal = validasiNominal(input.nominal, 'Nominal')
  const tanggal = validasiTanggal(input.tanggal)
  const jatuhTempo = input.jatuhTempo?.trim() ? validasiTanggal(input.jatuhTempo.trim()) : null
  if (jatuhTempo && jatuhTempo < tanggal) {
    throw new Error('Jatuh tempo tidak boleh lebih awal dari tanggal pinjaman.')
  }

  const pembayaran = await dbInstance.pembayaranUtang.where('utangId').equals(id).toArray()
  const terbayar = pembayaran.filter((p) => p.deletedAt === null).reduce((a, p) => a + p.nominal, 0)
  if (nominal < terbayar) {
    throw new Error('Nominal tidak boleh lebih kecil dari jumlah yang sudah dibayar.')
  }

  const pengaruhiSaldo = Boolean(input.pengaruhiSaldo)
  const dompetId = input.dompetId || null
  if (pengaruhiSaldo) {
    if (!dompetId) throw new Error('Pilih dompet agar saldo bisa ikut berubah.')
    await pastikanDompetAda(dompetId, dbInstance)
  }

  const baru: Utang = {
    ...lama,
    jenis: input.jenis,
    nama,
    nominal,
    tanggal,
    jatuhTempo,
    catatan: (input.catatan ?? '').trim(),
    dompetId: pengaruhiSaldo ? dompetId : null,
    pengaruhiSaldo,
    updatedAt: new Date().toISOString(),
  }
  await dbInstance.utang.put(baru)
  return baru
}

/** Soft delete catatan beserta seluruh pembayarannya dalam satu transaksi DB. */
export async function hapusUtang(id: string, dbInstance: ItoCashDB = db): Promise<void> {
  const now = new Date().toISOString()
  await dbInstance.transaction('rw', dbInstance.utang, dbInstance.pembayaranUtang, async () => {
    const utang = await dbInstance.utang.get(id)
    if (!utang || utang.deletedAt !== null) return
    await dbInstance.utang.put({ ...utang, deletedAt: now, updatedAt: now })

    const pembayaran = await dbInstance.pembayaranUtang.where('utangId').equals(id).toArray()
    for (const p of pembayaran) {
      if (p.deletedAt === null) {
        await dbInstance.pembayaranUtang.put({ ...p, deletedAt: now, updatedAt: now })
      }
    }
  })
}

export async function tambahPembayaran(
  input: PembayaranInput,
  dbInstance: ItoCashDB = db,
): Promise<PembayaranUtang> {
  const utang = await dbInstance.utang.get(input.utangId)
  if (!utang || utang.deletedAt !== null) throw new Error('Catatan hutang piutang tidak ditemukan.')

  const nominal = validasiNominal(input.nominal, 'Nominal pembayaran')
  const tanggal = validasiTanggal(input.tanggal)

  const sudah = await dbInstance.pembayaranUtang.where('utangId').equals(utang.id).toArray()
  const terbayar = sudah.filter((p) => p.deletedAt === null).reduce((a, p) => a + p.nominal, 0)
  const sisa = utang.nominal - terbayar
  if (nominal > sisa) {
    throw new Error(`Pembayaran melebihi sisa. Sisa yang belum dibayar: ${sisa}.`)
  }

  const pengaruhiSaldo = Boolean(input.pengaruhiSaldo)
  const dompetId = input.dompetId || null
  if (pengaruhiSaldo) {
    if (!dompetId) throw new Error('Pilih dompet agar saldo bisa ikut berubah.')
    await pastikanDompetAda(dompetId, dbInstance)
  }

  const now = new Date().toISOString()
  const baru: PembayaranUtang = {
    id: generateId(),
    utangId: utang.id,
    nominal,
    tanggal,
    catatan: (input.catatan ?? '').trim(),
    dompetId: pengaruhiSaldo ? dompetId : null,
    pengaruhiSaldo,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }
  await dbInstance.pembayaranUtang.add(baru)
  return baru
}

export async function hapusPembayaran(id: string, dbInstance: ItoCashDB = db): Promise<void> {
  const p = await dbInstance.pembayaranUtang.get(id)
  if (!p || p.deletedAt !== null) return
  const now = new Date().toISOString()
  await dbInstance.pembayaranUtang.put({ ...p, deletedAt: now, updatedAt: now })
}
