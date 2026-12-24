import { db, type ItoCashDB } from '@/db/database'
import type { Dompet, JenisDompet, PembayaranUtang, Transaksi, Utang } from '@/types/models'
import { selisihSaldoDariUtang } from '@/services/utangService'
import { formatRupiah, generateId, getTodayIso } from '@/utils/format'

export interface DompetInput {
  nama: string
  jenis: JenisDompet
  saldoAwal: number
  warna: string
  ikon?: string
}

/**
 * Menghitung saldo aktual satu dompet dari saldo awal + seluruh transaksi aktifnya.
 * Catatan hutang piutang yang memilih "ikut ubah saldo" ikut dihitung lewat parameter opsional.
 * Saldo tidak pernah disimpan statis agar selalu konsisten.
 */
export function hitungSaldoDompet(
  dompet: Dompet,
  transaksiAktif: Transaksi[],
  utangAktif: Utang[] = [],
  pembayaranUtangAktif: PembayaranUtang[] = [],
): number {
  let saldo = Math.round(dompet.saldoAwal)

  for (const trx of transaksiAktif) {
    if (trx.deletedAt !== null) continue

    if (trx.jenis === 'pemasukan' && trx.dompetId === dompet.id) {
      saldo += trx.nominal
    } else if (trx.jenis === 'pengeluaran' && trx.dompetId === dompet.id) {
      saldo -= trx.nominal
    } else if (trx.jenis === 'penyesuaian' && trx.dompetId === dompet.id) {
      saldo += trx.nominal
    } else if (trx.jenis === 'transfer') {
      if (trx.dompetId === dompet.id) {
        saldo -= trx.nominal
      }
      if (trx.dompetTujuanId === dompet.id) {
        saldo += trx.nominal
      }
    }
  }

  saldo += selisihSaldoDariUtang(dompet.id, utangAktif, pembayaranUtangAktif)

  return saldo
}

export interface RingkasanBulan {
  pemasukan: number
  pengeluaran: number
  pengeluaranBulanLalu: number
  selisihPengeluaranBulanLalu: number
}

/** Mengembalikan YYYY-MM untuk satu bulan sebelumnya */
export function getBulanSebelumnya(bulanIso: string): string {
  const [y, m] = bulanIso.split('-').map(Number)
  if (!y || !m) return bulanIso
  const d = new Date(y, m - 2, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * Menghitung total pemasukan & pengeluaran bulan berjalan serta selisih pengeluaran vs bulan lalu.
 * Transaksi bertipe 'transfer' dan 'penyesuaian' tidak dihitung sebagai pemasukan maupun pengeluaran.
 */
export function hitungRingkasanBulan(
  transaksiAktif: Transaksi[],
  bulanIso: string,
): RingkasanBulan {
  const bulanLalu = getBulanSebelumnya(bulanIso)
  let pemasukan = 0
  let pengeluaran = 0
  let pengeluaranBulanLalu = 0

  for (const trx of transaksiAktif) {
    if (trx.deletedAt !== null || trx.jenis === 'transfer') continue
    const bulanTrx = trx.tanggal.slice(0, 7)

    if (bulanTrx === bulanIso) {
      if (trx.jenis === 'pemasukan') pemasukan += trx.nominal
      else if (trx.jenis === 'pengeluaran') pengeluaran += trx.nominal
    } else if (bulanTrx === bulanLalu && trx.jenis === 'pengeluaran') {
      pengeluaranBulanLalu += trx.nominal
    }
  }

  return {
    pemasukan,
    pengeluaran,
    pengeluaranBulanLalu,
    selisihPengeluaranBulanLalu: pengeluaran - pengeluaranBulanLalu,
  }
}

/**
 * Menghitung streak mencatat harian (jumlah hari berturut-turut ada transaksi aktif).
 * Jika hari ini belum ada catatan, streak tetap dihitung sampai kemarin agar tidak langsung reset di tengah hari.
 */
export function hitungStreakHarian(
  transaksiAktif: Transaksi[],
  hariIniIso = getTodayIso(),
): number {
  const tanggalSet = new Set<string>()
  for (const trx of transaksiAktif) {
    if (trx.deletedAt === null && trx.tanggal) {
      tanggalSet.add(trx.tanggal)
    }
  }

  if (tanggalSet.size === 0) return 0

  const [y, m, d] = hariIniIso.split('-').map(Number)
  const cursor = new Date(y, m - 1, d)

  const isoDariDate = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`

  if (!tanggalSet.has(isoDariDate(cursor))) {
    cursor.setDate(cursor.getDate() - 1)
    if (!tanggalSet.has(isoDariDate(cursor))) {
      return 0
    }
  }

  let streak = 0
  while (tanggalSet.has(isoDariDate(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }

  return streak
}

export async function tambahDompet(input: DompetInput, dbInstance: ItoCashDB = db): Promise<Dompet> {
  const nama = input.nama.trim()
  if (!nama) {
    throw new Error('Nama dompet wajib diisi.')
  }

  const now = new Date().toISOString()
  const jumlah = await dbInstance.dompet.count()
  const dompetBaru: Dompet = {
    id: generateId(),
    nama,
    jenis: input.jenis,
    saldoAwal: Math.round(Number.isFinite(input.saldoAwal) ? input.saldoAwal : 0),
    ikon:
      input.ikon ??
      (input.jenis === 'tunai' ? 'banknote' : input.jenis === 'bank' ? 'landmark' : 'smartphone'),
    warna: input.warna || '#10C088',
    permanen: false,
    urutan: jumlah + 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }

  await dbInstance.dompet.add(dompetBaru)
  return dompetBaru
}

export async function ubahDompet(
  id: string,
  input: DompetInput,
  dbInstance: ItoCashDB = db,
): Promise<void> {
  const lama = await dbInstance.dompet.get(id)
  if (!lama || lama.deletedAt !== null) {
    throw new Error('Dompet tidak ditemukan.')
  }

  const nama = input.nama.trim()
  if (!nama) {
    throw new Error('Nama dompet wajib diisi.')
  }

  await dbInstance.dompet.update(id, {
    nama,
    jenis: lama.permanen ? lama.jenis : input.jenis,
    saldoAwal: Math.round(Number.isFinite(input.saldoAwal) ? input.saldoAwal : 0),
    warna: input.warna || lama.warna,
    ikon: input.ikon ?? lama.ikon,
    updatedAt: new Date().toISOString(),
  })
}

/**
 * Menyamakan saldo dompet dengan uang sebenarnya. Selisihnya dicatat sebagai transaksi 'penyesuaian',
 * sehingga saldo awal tidak berubah dan setiap perubahan punya riwayat.
 */
export async function sesuaikanSaldoDompet(
  id: string,
  saldoBaru: number,
  dbInstance: ItoCashDB = db,
): Promise<void> {
  if (!Number.isFinite(saldoBaru)) {
    throw new Error('Saldo tidak valid.')
  }

  const { dompet: tDompet, transaksi: tTransaksi, utang: tUtang, pembayaranUtang: tBayar } = dbInstance
  await dbInstance.transaction('rw', [tDompet, tTransaksi, tUtang, tBayar], async () => {
    const dompet = await tDompet.get(id)
    if (!dompet || dompet.deletedAt !== null) {
      throw new Error('Dompet tidak ditemukan.')
    }

    const saldoLama = hitungSaldoDompet(
      dompet,
      await tTransaksi.filter((t) => t.deletedAt === null).toArray(),
      await tUtang.filter((u) => u.deletedAt === null).toArray(),
      await tBayar.filter((p) => p.deletedAt === null).toArray(),
    )
    const saldoTujuan = Math.round(saldoBaru)
    if (saldoTujuan === saldoLama) return

    const now = new Date()
    await tTransaksi.add({
      id: generateId(),
      jenis: 'penyesuaian',
      nominal: saldoTujuan - saldoLama,
      tanggal: getTodayIso(),
      waktu: now.toTimeString().slice(0, 5),
      dompetId: id,
      dompetTujuanId: null,
      kategoriId: null,
      catatan: `${formatRupiah(saldoLama)} → ${formatRupiah(saldoTujuan)}`,
      sumber: 'manual',
      refId: null,
      transferGroupId: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      deletedAt: null,
    })
  })
}

/**
 * Mengarsipkan dompet (soft-delete via deletedAt).
 * Dompet Tunai bersifat permanen dan tidak boleh dihapus atau diarsipkan.
 */
export async function arsipkanDompet(id: string, dbInstance: ItoCashDB = db): Promise<void> {
  const dompet = await dbInstance.dompet.get(id)
  if (!dompet) {
    throw new Error('Dompet tidak ditemukan.')
  }
  if (dompet.permanen || dompet.id === 'dompet-tunai') {
    throw new Error('Dompet Tunai tidak dapat dihapus atau diarsipkan.')
  }

  const now = new Date().toISOString()
  await dbInstance.dompet.update(id, {
    deletedAt: now,
    updatedAt: now,
  })
}
