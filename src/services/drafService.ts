import { db, type ItoCashDB } from '@/db/database'
import { ambilKonfigurasiSinkron, type FetchLike } from '@/services/sinkronService'
import { tambahTransaksi } from '@/services/transaksiService'
import type {
  AturanInputCepat,
  Dompet,
  DrafTransaksi,
  JenisTransaksi,
  Kategori,
  StatusDraf,
} from '@/types/models'

export interface HasilTebakKategori {
  kategoriId: string | null
  yakin: boolean
}

export interface KoreksiDrafInput {
  jenis?: JenisTransaksi
  nominal?: number
  biayaAdmin?: number
  tanggal?: string
  waktu?: string
  dompetId?: string | null
  dompetTujuanId?: string | null
  kategoriId?: string | null
  catatan?: string
}

export interface HasilTarikDraf {
  totalDariServer: number
  baruDitambahkan: number
  drafBaruDariEmail: number
}

export interface HasilTerimaDraf {
  duplikat: boolean
  transaksiId: string
}

/** Menebak dompet asal berdasarkan petunjuk sumberBank atau dompetId yang sudah ada */
export function tebakDompetDraf(draf: DrafTransaksi, dompetAktif: Dompet[]): string | null {
  if (draf.dompetId && dompetAktif.some((d) => d.id === draf.dompetId)) {
    return draf.dompetId
  }
  if (draf.sumberBank === 'bpd') {
    const bpd =
      dompetAktif.find((d) => d.id === 'dompet-bpd-diy') ??
      dompetAktif.find((d) => d.nama.toLowerCase().includes('bpd'))
    if (bpd) return bpd.id
  }
  if (draf.sumberBank === 'jago') {
    const jago =
      dompetAktif.find((d) => d.id === 'dompet-jago') ??
      dompetAktif.find((d) => d.nama.toLowerCase().includes('jago'))
    if (jago) return jago.id
  }
  return dompetAktif[0]?.id ?? null
}

/** Menebak dompet tujuan (transfer) dari ID bawaan atau kecocokan nama dompet; null bila tidak ketemu */
export function tebakDompetTujuanDraf(draf: DrafTransaksi, dompetAktif: Dompet[]): string | null {
  const id = draf.dompetTujuanId
  if (!id) return null
  if (dompetAktif.some((d) => d.id === id)) return id
  const kunci = id.replace(/^dompet-/, '').replace(/-/g, ' ').toLowerCase()
  const alias: Record<string, string> = { 'bpd diy': 'bpd', gopay: 'gopay', dana: 'dana', shopeepay: 'shopee', jago: 'jago' }
  const cari = alias[kunci] ?? kunci
  return dompetAktif.find((d) => d.nama.toLowerCase().includes(cari))?.id ?? null
}

/**
 * Menebak kategori draf berdasarkan aturanInputCepat dan kataKunci kategori aktif.
 * Flag `yakin` bernilai true hanya jika benar-benar cocok dengan aturan/kata kunci
 * (atau untuk transfer yang dompet asal & tujuannya sudah valid dan berbeda).
 */
export function tebakKategoriDraf(
  draf: DrafTransaksi,
  kategoriAktif: Kategori[],
  aturanAktif: AturanInputCepat[],
): HasilTebakKategori {
  if (draf.jenis === 'transfer') {
    const yakinTransfer = Boolean(
      draf.dompetId && draf.dompetTujuanId && draf.dompetId !== draf.dompetTujuanId,
    )
    return { kategoriId: null, yakin: yakinTransfer }
  }

  const jenisTarget = draf.jenis === 'pemasukan' ? 'pemasukan' : 'pengeluaran'
  const kategoriSesuai = kategoriAktif.filter((k) => k.jenis === jenisTarget)
  const teks = `${draf.catatan || ''} ${draf.mentah || ''}`.toLowerCase()

  // 1. Cek kecocokan aturanInputCepat lebih dulu
  for (const aturan of aturanAktif) {
    if (!aturan.aktif || !aturan.kategoriId) continue
    const kw = aturan.kataKunci.trim().toLowerCase()
    if (!kw) continue
    if (teks.includes(kw) && kategoriSesuai.some((k) => k.id === aturan.kategoriId)) {
      return { kategoriId: aturan.kategoriId, yakin: true }
    }
  }

  // 2. Cek kecocokan kataKunci / nama kategori (utamakan subkategori dulu)
  const terurut = [...kategoriSesuai].sort((a, b) => {
    const aSub = a.indukId ? 0 : 1
    const bSub = b.indukId ? 0 : 1
    return aSub - bSub
  })

  for (const kat of terurut) {
    const daftarKata = [kat.nama, ...(kat.kataKunci ?? [])]
      .map((w) => w.trim().toLowerCase())
      .filter((w) => w.length >= 3)
    if (daftarKata.some((kw) => teks.includes(kw))) {
      return { kategoriId: kat.id, yakin: true }
    }
  }

  // 3. Fallback kategori "Lainnya" (yakin: false agar pengguna tetap memeriksa)
  const fallbackId =
    jenisTarget === 'pemasukan' ? 'kat-pemasukan-lainnya' : 'kat-pengeluaran-lainnya'
  const fallback =
    kategoriSesuai.find((k) => k.id === fallbackId) ??
    kategoriSesuai.find((k) => k.nama.toLowerCase().includes('lainnya')) ??
    kategoriSesuai[0]

  return { kategoriId: fallback?.id ?? null, yakin: false }
}

/** Menghitung jumlah draf yang butuh perhatian (baru atau gagal-parse) */
export async function hitungJumlahDrafMenunggu(dbInstance: ItoCashDB = db): Promise<number> {
  const semua = await dbInstance.draf.toArray()
  return semua.filter(
    (d) => d.deletedAt === null && (d.status === 'baru' || d.status === 'gagal-parse'),
  ).length
}

/** Mengirim permintaan POST text/plain JSON ke Apps Script tanpa membocorkan token */
async function panggilEndpointDraf<T>(
  url: string,
  payload: Record<string, unknown>,
  fetchFn: FetchLike = fetch,
): Promise<T> {
  if (!url.trim()) {
    throw new Error('URL Apps Script belum diatur di menu Pengaturan.')
  }

  let response: Response
  try {
    response = await fetchFn(url.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new Error('Gagal terhubung ke server Apps Script. Periksa koneksi internet atau URL.')
  }

  if (!response.ok) {
    throw new Error(`Server mengembalikan status HTTP ${response.status}.`)
  }

  let parsed: { ok?: boolean; error?: string } & T
  try {
    parsed = (await response.json()) as { ok?: boolean; error?: string } & T
  } catch {
    throw new Error('Respons server draf tidak valid.')
  }

  if (!parsed || !parsed.ok) {
    throw new Error(parsed?.error || 'Permintaan draf ditolak oleh server.')
  }

  return parsed
}

/** Memberi tahu Apps Script tentang perubahan status draf (best-effort, tidak memblokir offline) */
async function tandaiDrafDiServerBestEffort(
  draf: Pick<DrafTransaksi, 'id' | 'refId'>,
  status: StatusDraf,
  dbInstance: ItoCashDB = db,
  fetchFn: FetchLike = fetch,
): Promise<void> {
  try {
    const config = await ambilKonfigurasiSinkron(dbInstance)
    if (!config.url || !config.token) return
    await panggilEndpointDraf(
      config.url,
      {
        action: 'tandaiDraf',
        token: config.token,
        id: draf.id,
        refId: draf.refId ?? '',
        status,
      },
      fetchFn,
    )
  } catch {
    // Abaikan galat jaringan; perubahan lokal tetap tersimpan dan akan ikut sinkron Sheets berikutnya
  }
}

/**
 * Mengambil draf terbaru dari Apps Script (`pullDraf`), menyaring duplikat berdasarkan `refId`
 * terhadap transaksi yang sudah ada, lalu menyimpan ke tabel `draf` IndexedDB.
 */
export async function tarikDrafDariServer(opsi?: {
  bacaEmailDulu?: boolean
  fetchFn?: FetchLike
  dbInstance?: ItoCashDB
}): Promise<HasilTarikDraf> {
  const dbInstance = opsi?.dbInstance ?? db
  const fetchFn = opsi?.fetchFn ?? fetch
  const config = await ambilKonfigurasiSinkron(dbInstance)

  if (!config.url || !config.token) {
    throw new Error('Isi URL Web App dan Token sinkronisasi terlebih dahulu di menu Pengaturan.')
  }

  const res = await panggilEndpointDraf<{
    draf?: DrafTransaksi[]
    drafBaruDariEmail?: number
  }>(
    config.url,
    {
      action: 'pullDraf',
      token: config.token,
      bacaEmailDulu: opsi?.bacaEmailDulu ?? true,
    },
    fetchFn,
  )

  const daftarServer = Array.isArray(res.draf) ? res.draf : []

  const [semuaTransaksi, semuaDrafLokal, semuaDompet, semuaKategori, semuaAturan] =
    await Promise.all([
      dbInstance.transaksi.toArray(),
      dbInstance.draf.toArray(),
      dbInstance.dompet.toArray(),
      dbInstance.kategori.toArray(),
      dbInstance.aturanInputCepat.toArray(),
    ])

  const dompetAktif = semuaDompet.filter((d) => d.deletedAt === null)
  const kategoriAktif = semuaKategori.filter((k) => k.deletedAt === null)
  const aturanAktif = semuaAturan.filter((a) => a.deletedAt === null && a.aktif)

  const refTransaksiAda = new Set<string>()
  for (const t of semuaTransaksi) {
    if (t.deletedAt === null && t.refId) {
      refTransaksiAda.add(t.refId)
    }
  }

  const drafLokalById = new Map<string, DrafTransaksi>()
  const drafLokalByRef = new Map<string, DrafTransaksi>()
  for (const d of semuaDrafLokal) {
    drafLokalById.set(d.id, d)
    if (d.refId) drafLokalByRef.set(d.refId, d)
  }

  let baruDitambahkan = 0
  const untukSimpan: DrafTransaksi[] = []

  for (const item of daftarServer) {
    if (!item || !item.id) continue

    const lokal =
      drafLokalById.get(item.id) ?? (item.refId ? drafLokalByRef.get(item.refId) : undefined)

    // Jika lokal punya pembaruan lebih baru (mis. baru saja diterima/ditolak offline), jangan timpa
    if (lokal && (lokal.updatedAt ?? '') >= (item.updatedAt ?? '')) {
      continue
    }

    const sudahTercatat = Boolean(item.refId && refTransaksiAda.has(item.refId))
    const statusFinal: StatusDraf = sudahTercatat
      ? 'diterima'
      : item.status === 'diterima' || item.status === 'ditolak' || item.status === 'gagal-parse'
        ? item.status
        : 'baru'

    const drafNormal: DrafTransaksi = {
      id: lokal ? lokal.id : item.id,
      jenis:
        item.jenis === 'pemasukan' || item.jenis === 'transfer' ? item.jenis : 'pengeluaran',
      nominal: Math.max(0, Math.round(Number(item.nominal) || 0)),
      biayaAdmin: Math.max(0, Math.round(Number(item.biayaAdmin) || 0)),
      tanggal: item.tanggal || new Date().toISOString().slice(0, 10),
      waktu: item.waktu || undefined,
      dompetId: item.dompetId ?? null,
      dompetTujuanId: item.dompetTujuanId ?? null,
      kategoriId: item.kategoriId ?? null,
      catatan: item.catatan || '',
      sumber: item.sumber || 'gmail',
      sumberBank: item.sumberBank ?? null,
      refId: item.refId ?? null,
      mentah: item.mentah || item.catatan || '',
      status: statusFinal,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || new Date().toISOString(),
      deletedAt: item.deletedAt ?? null,
    }

    drafNormal.dompetId = tebakDompetDraf(drafNormal, dompetAktif)
    drafNormal.dompetTujuanId = tebakDompetTujuanDraf(drafNormal, dompetAktif)
    if (drafNormal.jenis !== 'transfer' && !drafNormal.kategoriId) {
      drafNormal.kategoriId = tebakKategoriDraf(drafNormal, kategoriAktif, aturanAktif).kategoriId
    }

    if (!lokal) baruDitambahkan++
    untukSimpan.push(drafNormal)
  }

  if (untukSimpan.length > 0) {
    await dbInstance.draf.bulkPut(untukSimpan)
  }

  return {
    totalDariServer: daftarServer.length,
    baruDitambahkan,
    drafBaruDariEmail: res.drafBaruDariEmail ?? 0,
  }
}

/**
 * Menerima satu draf menjadi transaksi resmi di IndexedDB.
 * Mencegah transaksi ganda dengan memeriksa `refId` di tabel `transaksi`.
 */
export async function terimaDraf(
  drafId: string,
  koreksi?: KoreksiDrafInput,
  dbInstance: ItoCashDB = db,
  fetchFn: FetchLike = fetch,
): Promise<HasilTerimaDraf> {
  const draf = await dbInstance.draf.get(drafId)
  if (!draf || draf.deletedAt !== null) {
    throw new Error('Draf tidak ditemukan.')
  }

  const now = new Date().toISOString()

  // Cegah duplikasi berdasarkan refId
  if (draf.refId) {
    const duplikat = await dbInstance.transaksi
      .where('refId')
      .equals(draf.refId)
      .filter((t) => t.deletedAt === null)
      .first()

    if (duplikat) {
      await dbInstance.draf.update(draf.id, { status: 'diterima', updatedAt: now })
      await tandaiDrafDiServerBestEffort(draf, 'diterima', dbInstance, fetchFn)
      return { duplikat: true, transaksiId: duplikat.id }
    }
  }

  const jenis = koreksi?.jenis ?? draf.jenis
  const nominal = koreksi?.nominal ?? draf.nominal
  const biayaAdmin = koreksi?.biayaAdmin ?? draf.biayaAdmin ?? 0
  const tanggal = koreksi?.tanggal ?? draf.tanggal
  const waktu = koreksi?.waktu ?? draf.waktu
  const dompetId = koreksi?.dompetId ?? draf.dompetId
  const dompetTujuanId = koreksi?.dompetTujuanId ?? draf.dompetTujuanId
  const kategoriId = koreksi?.kategoriId ?? draf.kategoriId
  const catatan = koreksi?.catatan ?? draf.catatan

  if (!dompetId) {
    throw new Error('Pilih dompet terlebih dahulu sebelum menerima draf.')
  }

  const { transaksi } = await tambahTransaksi(
    {
      jenis,
      nominal,
      tanggal,
      waktu,
      dompetId,
      dompetTujuanId: jenis === 'transfer' ? dompetTujuanId : null,
      kategoriId: jenis === 'transfer' ? null : kategoriId,
      catatan,
      biayaAdmin: jenis === 'transfer' ? biayaAdmin : 0,
      sumber: 'gmail',
      refId: draf.refId,
    },
    dbInstance,
  )

  await dbInstance.draf.update(draf.id, {
    jenis,
    nominal,
    biayaAdmin: jenis === 'transfer' ? biayaAdmin : 0,
    tanggal,
    waktu,
    dompetId,
    dompetTujuanId: jenis === 'transfer' ? dompetTujuanId : null,
    kategoriId: jenis === 'transfer' ? null : kategoriId,
    catatan,
    status: 'diterima',
    updatedAt: now,
  })

  await tandaiDrafDiServerBestEffort(draf, 'diterima', dbInstance, fetchFn)

  return { duplikat: false, transaksiId: transaksi.id }
}

/** Menolak draf agar tidak masuk ke riwayat transaksi */
export async function tolakDraf(
  drafId: string,
  dbInstance: ItoCashDB = db,
  fetchFn: FetchLike = fetch,
): Promise<void> {
  const draf = await dbInstance.draf.get(drafId)
  if (!draf) return

  const now = new Date().toISOString()
  await dbInstance.draf.update(draf.id, {
    status: 'ditolak',
    updatedAt: now,
  })

  await tandaiDrafDiServerBestEffort(draf, 'ditolak', dbInstance, fetchFn)
}

/**
 * Menerima sekaligus semua draf berstatus 'baru' yang sudah memiliki dompet & kategori
 * (atau dompet tujuan untuk transfer) dengan tingkat keyakinan tinggi.
 */
export async function terimaSemuaYangYakin(
  daftarDraf: Array<{ draf: DrafTransaksi; yakin: boolean; koreksi?: KoreksiDrafInput }>,
  dbInstance: ItoCashDB = db,
  fetchFn: FetchLike = fetch,
): Promise<{ diterima: number; dilewatiDuplikat: number }> {
  let diterima = 0
  let dilewatiDuplikat = 0

  for (const item of daftarDraf) {
    if (!item.yakin || item.draf.status !== 'baru' || item.draf.nominal <= 0) continue
    const hasil = await terimaDraf(item.draf.id, item.koreksi, dbInstance, fetchFn)
    if (hasil.duplikat) dilewatiDuplikat++
    else diterima++
  }

  return { diterima, dilewatiDuplikat }
}
