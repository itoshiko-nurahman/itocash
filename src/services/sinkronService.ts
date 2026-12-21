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

export const KUNCI_SINKRON_URL = 'sinkron_url'
export const KUNCI_SINKRON_TOKEN = 'sinkron_token'
export const KUNCI_SINKRON_TERAKHIR = 'sinkron_terakhir'

/** Kunci pengaturan lokal yang tidak pernah dikirim ke Google Sheets */
export const KUNCI_PENGATURAN_LOKAL = new Set<string>([
  KUNCI_SINKRON_URL,
  KUNCI_SINKRON_TOKEN,
  KUNCI_SINKRON_TERAKHIR,
])

export const UKURAN_BATCH_PUSH = 200

export interface DataSinkron {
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

export interface HasilGabungTabel<T> {
  hasil: T[]
  dariJauhDitambah: T[]
  dariJauhDiperbarui: T[]
  perluDorongKeJauh: T[]
}

export interface RingkasanRencanaSinkron {
  mode: 'dorong-semua' | 'tarik-semua' | 'gabung-konfirmasi' | 'rutin'
  totalLokal: number
  totalJauh: number
  akanTarikBaru: number
  akanPerbaruiLokal: number
  akanDorongKeJauh: number
}

export interface HasilSinkron {
  status: 'selesai' | 'butuh-konfirmasi'
  serverTime?: string
  ringkasan: RingkasanRencanaSinkron
  dataJauhMentah?: DataSinkron
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

const NAMA_TABEL_SYNC: (keyof DataSinkron)[] = [
  'dompet',
  'kategori',
  'transaksi',
  'anggaran',
  'targetTabungan',
  'setoranTabungan',
  'aturanInputCepat',
  'draf',
  'utang',
  'pembayaranUtang',
  'pengaturan',
]

export function buatDataSinkronKosong(): DataSinkron {
  return {
    dompet: [],
    kategori: [],
    transaksi: [],
    anggaran: [],
    targetTabungan: [],
    setoranTabungan: [],
    aturanInputCepat: [],
    draf: [],
    utang: [],
    pembayaranUtang: [],
    pengaturan: [],
  }
}

/**
 * Fungsi murni untuk menggabungkan daftar catatan lokal dan jauh berdasarkan updatedAt UTC terbaru.
 * Soft-delete (deletedAt) ikut dibandingkan lewat updatedAt yang lebih baru.
 */
export function gabungkanRekaman<T extends { updatedAt?: string }>(
  lokal: T[],
  jauh: T[],
  keyField: keyof T,
): HasilGabungTabel<T> {
  const lokalMap = new Map<string, T>()
  for (const item of lokal) {
    lokalMap.set(String(item[keyField]), item)
  }

  const jauhMap = new Map<string, T>()
  for (const item of jauh) {
    jauhMap.set(String(item[keyField]), item)
  }

  const semuaKunci = new Set<string>([...lokalMap.keys(), ...jauhMap.keys()])
  const hasil: T[] = []
  const dariJauhDitambah: T[] = []
  const dariJauhDiperbarui: T[] = []
  const perluDorongKeJauh: T[] = []

  for (const key of semuaKunci) {
    const l = lokalMap.get(key)
    const j = jauhMap.get(key)

    if (l && !j) {
      hasil.push(l)
      perluDorongKeJauh.push(l)
    } else if (!l && j) {
      hasil.push(j)
      dariJauhDitambah.push(j)
    } else if (l && j) {
      const tL = l.updatedAt ?? ''
      const tJ = j.updatedAt ?? ''
      if (tJ > tL) {
        hasil.push(j)
        dariJauhDiperbarui.push(j)
      } else if (tL > tJ) {
        hasil.push(l)
        perluDorongKeJauh.push(l)
      } else {
        hasil.push(l)
      }
    }
  }

  return {
    hasil,
    dariJauhDitambah,
    dariJauhDiperbarui,
    perluDorongKeJauh,
  }
}

/** Menghitung jumlah catatan inti pengguna (bukan sekadar seed awal) untuk mendeteksi lokal kosong */
function hitungDataIntiPengguna(data: DataSinkron): number {
  return (
    data.transaksi.length +
    data.anggaran.length +
    data.targetTabungan.length +
    data.setoranTabungan.length +
    data.utang.length +
    data.pembayaranUtang.length +
    data.draf.length
  )
}

function hitungTotalSemua(data: DataSinkron): number {
  return NAMA_TABEL_SYNC.reduce((sum, key) => sum + data[key].length, 0)
}

/** Menggabungkan seluruh tabel lokal dan jauh serta menyusun rencana sinkron */
export function hitungRencanaSinkron(
  lokal: DataSinkron,
  jauh: DataSinkron,
  sudahPernahSinkron: boolean,
): {
  ringkasan: RingkasanRencanaSinkron
  perTabel: {
    dompet: HasilGabungTabel<Dompet>
    kategori: HasilGabungTabel<Kategori>
    transaksi: HasilGabungTabel<Transaksi>
    anggaran: HasilGabungTabel<Anggaran>
    targetTabungan: HasilGabungTabel<TargetTabungan>
    setoranTabungan: HasilGabungTabel<SetoranTabungan>
    utang: HasilGabungTabel<Utang>
    pembayaranUtang: HasilGabungTabel<PembayaranUtang>
    aturanInputCepat: HasilGabungTabel<AturanInputCepat>
    draf: HasilGabungTabel<DrafTransaksi>
    pengaturan: HasilGabungTabel<PengaturanAplikasi>
  }
} {
  const perTabel = {
    dompet: gabungkanRekaman(lokal.dompet, jauh.dompet, 'id'),
    kategori: gabungkanRekaman(lokal.kategori, jauh.kategori, 'id'),
    transaksi: gabungkanRekaman(lokal.transaksi, jauh.transaksi, 'id'),
    anggaran: gabungkanRekaman(lokal.anggaran, jauh.anggaran, 'id'),
    targetTabungan: gabungkanRekaman(lokal.targetTabungan, jauh.targetTabungan, 'id'),
    setoranTabungan: gabungkanRekaman(lokal.setoranTabungan, jauh.setoranTabungan, 'id'),
    utang: gabungkanRekaman(lokal.utang, jauh.utang, 'id'),
    pembayaranUtang: gabungkanRekaman(lokal.pembayaranUtang, jauh.pembayaranUtang, 'id'),
    aturanInputCepat: gabungkanRekaman(lokal.aturanInputCepat, jauh.aturanInputCepat, 'id'),
    draf: gabungkanRekaman(lokal.draf, jauh.draf, 'id'),
    pengaturan: gabungkanRekaman(
      lokal.pengaturan.filter((p) => !KUNCI_PENGATURAN_LOKAL.has(p.kunci)),
      jauh.pengaturan.filter((p) => !KUNCI_PENGATURAN_LOKAL.has(p.kunci)),
      'kunci',
    ),
  }

  let akanTarikBaru = 0
  let akanPerbaruiLokal = 0
  let akanDorongKeJauh = 0

  for (const key of NAMA_TABEL_SYNC) {
    akanTarikBaru += perTabel[key].dariJauhDitambah.length
    akanPerbaruiLokal += perTabel[key].dariJauhDiperbarui.length
    akanDorongKeJauh += perTabel[key].perluDorongKeJauh.length
  }

  const totalLokal = hitungTotalSemua(lokal)
  const totalJauh = hitungTotalSemua(jauh)
  const intiLokal = hitungDataIntiPengguna(lokal)
  const intiJauh = hitungDataIntiPengguna(jauh)

  let mode: RingkasanRencanaSinkron['mode'] = 'rutin'
  if (!sudahPernahSinkron) {
    if (totalJauh === 0) {
      mode = 'dorong-semua'
    } else if (intiLokal === 0 && totalJauh > 0) {
      mode = 'tarik-semua'
    } else if (intiLokal > 0 && (intiJauh > 0 || totalJauh > 0)) {
      mode = 'gabung-konfirmasi'
    }
  }

  return {
    ringkasan: {
      mode,
      totalLokal,
      totalJauh,
      akanTarikBaru,
      akanPerbaruiLokal,
      akanDorongKeJauh,
    },
    perTabel,
  }
}

/** Membaca konfigurasi URL & token dari IndexedDB lokal saja */
export async function ambilKonfigurasiSinkron(dbInstance: ItoCashDB = db): Promise<{
  url: string
  token: string
  terakhirSinkron: string | null
}> {
  const [urlRow, tokenRow, lastRow] = await Promise.all([
    dbInstance.pengaturan.get(KUNCI_SINKRON_URL),
    dbInstance.pengaturan.get(KUNCI_SINKRON_TOKEN),
    dbInstance.pengaturan.get(KUNCI_SINKRON_TERAKHIR),
  ])
  return {
    url: urlRow?.nilai?.trim() ?? '',
    token: tokenRow?.nilai?.trim() ?? '',
    terakhirSinkron: lastRow?.nilai ?? null,
  }
}

/** Menyimpan URL & token hanya ke tabel pengaturan lokal IndexedDB */
export async function simpanKonfigurasiSinkron(
  url: string,
  token: string,
  dbInstance: ItoCashDB = db,
): Promise<void> {
  const now = new Date().toISOString()
  await dbInstance.transaction('rw', dbInstance.pengaturan, async () => {
    await dbInstance.pengaturan.put({ kunci: KUNCI_SINKRON_URL, nilai: url.trim(), updatedAt: now })
    await dbInstance.pengaturan.put({
      kunci: KUNCI_SINKRON_TOKEN,
      nilai: token.trim(),
      updatedAt: now,
    })
  })
}

/** Mengirim POST text/plain JSON ke Apps Script tanpa pernah membocorkan token di pesan galat */
async function panggilAppsScript<T>(
  url: string,
  payload: Record<string, unknown>,
  fetchFn: FetchLike = fetch,
): Promise<T> {
  if (!url.trim()) {
    throw new Error('URL Apps Script belum diisi.')
  }

  let response: Response
  try {
    response = await fetchFn(url.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new Error('Gagal terhubung ke server sinkron. Periksa koneksi internet atau URL.')
  }

  if (!response.ok) {
    throw new Error(`Server sinkron mengembalikan status HTTP ${response.status}.`)
  }

  let parsed: { ok?: boolean; error?: string } & T
  try {
    parsed = (await response.json()) as { ok?: boolean; error?: string } & T
  } catch {
    throw new Error('Respons server sinkron tidak valid.')
  }

  if (!parsed || !parsed.ok) {
    throw new Error(parsed?.error || 'Permintaan sinkron ditolak oleh server.')
  }

  return parsed
}

/** Menguji koneksi dan validitas token via aksi ping */
export async function tesKoneksiSinkron(
  url: string,
  token: string,
  fetchFn: FetchLike = fetch,
): Promise<{ serverTime: string }> {
  if (!token.trim()) {
    throw new Error('Token rahasia belum diisi.')
  }
  const res = await panggilAppsScript<{ serverTime: string }>(
    url,
    { action: 'ping', token: token.trim() },
    fetchFn,
  )
  return { serverTime: res.serverTime }
}

/** Memecah data yang akan didorong menjadi beberapa batch sesuai batas maksimum */
export function pecahDataKeBatch(data: DataSinkron, maxPerBatch = UKURAN_BATCH_PUSH): DataSinkron[] {
  const batches: DataSinkron[] = []
  let batchAktif = buatDataSinkronKosong()
  let hitungAktif = 0

  for (const key of NAMA_TABEL_SYNC) {
    const items = data[key] as unknown[]
    for (const item of items) {
      ;(batchAktif[key] as unknown[]).push(item)
      hitungAktif++
      if (hitungAktif >= maxPerBatch) {
        batches.push(batchAktif)
        batchAktif = buatDataSinkronKosong()
        hitungAktif = 0
      }
    }
  }

  if (hitungAktif > 0) {
    batches.push(batchAktif)
  }
  return batches
}

async function bacaSemuaDataLokal(dbInstance: ItoCashDB): Promise<DataSinkron> {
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

  return {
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
    pengaturan: pengaturan.filter((p) => !KUNCI_PENGATURAN_LOKAL.has(p.kunci)),
  }
}

function normalisasiDataJauh(raw?: Partial<DataSinkron>): DataSinkron {
  return {
    dompet: Array.isArray(raw?.dompet) ? raw.dompet : [],
    kategori: Array.isArray(raw?.kategori) ? raw.kategori : [],
    transaksi: Array.isArray(raw?.transaksi) ? raw.transaksi : [],
    anggaran: Array.isArray(raw?.anggaran) ? raw.anggaran : [],
    targetTabungan: Array.isArray(raw?.targetTabungan) ? raw.targetTabungan : [],
    setoranTabungan: Array.isArray(raw?.setoranTabungan) ? raw.setoranTabungan : [],
    aturanInputCepat: Array.isArray(raw?.aturanInputCepat) ? raw.aturanInputCepat : [],
    draf: Array.isArray(raw?.draf) ? raw.draf : [],
    utang: Array.isArray(raw?.utang) ? raw.utang : [],
    pembayaranUtang: Array.isArray(raw?.pembayaranUtang) ? raw.pembayaranUtang : [],
    pengaturan: Array.isArray(raw?.pengaturan)
      ? raw.pengaturan.filter((p) => !KUNCI_PENGATURAN_LOKAL.has(p.kunci))
      : [],
  }
}

/**
 * Menjalankan sinkronisasi dua arah dengan Google Sheets:
 * 1. Pull data jauh dari Apps Script.
 * 2. Hitung rencana gabung; pada sinkron pertama bila lokal & Sheet sama-sama berisi,
 *    kembalikan `status: 'butuh-konfirmasi'` kecuali `paksaGabung: true`.
 * 3. Terapkan catatan lebih baru ke IndexedDB secara atomik.
 * 4. Push catatan lokal yang lebih baru ke Apps Script dalam batch <= 200 item.
 */
export async function jalankanSinkron(options: {
  url?: string
  token?: string
  paksaGabung?: boolean
  dataJauhSudahDitarik?: DataSinkron
  dbInstance?: ItoCashDB
  fetchFn?: FetchLike
  maxPerBatch?: number
} = {}): Promise<HasilSinkron> {
  const dbInstance = options.dbInstance ?? db
  const fetchFn = options.fetchFn ?? fetch
  const maxPerBatch = options.maxPerBatch ?? UKURAN_BATCH_PUSH

  const konf = await ambilKonfigurasiSinkron(dbInstance)
  const url = (options.url ?? konf.url).trim()
  const token = (options.token ?? konf.token).trim()

  if (!url || !token) {
    throw new Error('Lengkapi URL Apps Script dan token rahasia terlebih dahulu.')
  }

  let dataJauh: DataSinkron
  let serverTime = new Date().toISOString()

  if (options.dataJauhSudahDitarik) {
    dataJauh = normalisasiDataJauh(options.dataJauhSudahDitarik)
  } else {
    const resPull = await panggilAppsScript<{ serverTime: string; data: Partial<DataSinkron> }>(
      url,
      {
        action: 'pull',
        token,
        since: '',
      },
      fetchFn,
    )
    serverTime = resPull.serverTime || serverTime
    dataJauh = normalisasiDataJauh(resPull.data)
  }

  const dataLokal = await bacaSemuaDataLokal(dbInstance)
  const sudahPernahSinkron = Boolean(konf.terakhirSinkron)
  const { ringkasan, perTabel } = hitungRencanaSinkron(dataLokal, dataJauh, sudahPernahSinkron)

  if (ringkasan.mode === 'gabung-konfirmasi' && !options.paksaGabung) {
    return {
      status: 'butuh-konfirmasi',
      serverTime,
      ringkasan,
      dataJauhMentah: dataJauh,
    }
  }

  // Terapkan pembaruan dari jauh ke IndexedDB secara atomik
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
    async function terapkanKeTabel<T extends { id: string }>(
      table: EntityTable<T, 'id'>,
      hasilTabel: HasilGabungTabel<T>,
    ) {
      const masuk = [...hasilTabel.dariJauhDitambah, ...hasilTabel.dariJauhDiperbarui]
      for (const item of masuk) {
        await table.put(item as never)
      }
    }

    await terapkanKeTabel(dbInstance.dompet, perTabel.dompet)
    await terapkanKeTabel(dbInstance.kategori, perTabel.kategori)
    await terapkanKeTabel(dbInstance.transaksi, perTabel.transaksi)
    await terapkanKeTabel(dbInstance.anggaran, perTabel.anggaran)
    await terapkanKeTabel(dbInstance.targetTabungan, perTabel.targetTabungan)
    await terapkanKeTabel(dbInstance.setoranTabungan, perTabel.setoranTabungan)
    await terapkanKeTabel(dbInstance.aturanInputCepat, perTabel.aturanInputCepat)
    await terapkanKeTabel(dbInstance.draf, perTabel.draf)
    await terapkanKeTabel(dbInstance.utang, perTabel.utang)
    await terapkanKeTabel(dbInstance.pembayaranUtang, perTabel.pembayaranUtang)

    const masukPengaturan = [
      ...perTabel.pengaturan.dariJauhDitambah,
      ...perTabel.pengaturan.dariJauhDiperbarui,
    ]
    for (const item of masukPengaturan) {
      if (!KUNCI_PENGATURAN_LOKAL.has(item.kunci)) {
        await dbInstance.pengaturan.put(item)
      }
    }
  })

  // Dorong catatan lokal yang lebih baru ke Apps Script dalam batch
  const dataUntukPush: DataSinkron = {
    dompet: perTabel.dompet.perluDorongKeJauh,
    kategori: perTabel.kategori.perluDorongKeJauh,
    transaksi: perTabel.transaksi.perluDorongKeJauh,
    anggaran: perTabel.anggaran.perluDorongKeJauh,
    targetTabungan: perTabel.targetTabungan.perluDorongKeJauh,
    setoranTabungan: perTabel.setoranTabungan.perluDorongKeJauh,
    aturanInputCepat: perTabel.aturanInputCepat.perluDorongKeJauh,
    draf: perTabel.draf.perluDorongKeJauh,
    utang: perTabel.utang.perluDorongKeJauh,
    pembayaranUtang: perTabel.pembayaranUtang.perluDorongKeJauh,
    pengaturan: perTabel.pengaturan.perluDorongKeJauh,
  }

  const batches = pecahDataKeBatch(dataUntukPush, maxPerBatch)
  for (const batch of batches) {
    const resPush = await panggilAppsScript<{ serverTime?: string }>(
      url,
      { action: 'push', token, data: batch },
      fetchFn,
    )
    if (resPush.serverTime) serverTime = resPush.serverTime
  }

  await dbInstance.pengaturan.put({
    kunci: KUNCI_SINKRON_TERAKHIR,
    nilai: serverTime,
    updatedAt: serverTime,
  })

  return {
    status: 'selesai',
    serverTime,
    ringkasan,
  }
}
