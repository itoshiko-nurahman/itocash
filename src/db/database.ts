import Dexie, { type EntityTable } from 'dexie'
import type {
  Anggaran,
  AturanInputCepat,
  Dompet,
  DrafTransaksi,
  Kategori,
  PengaturanAplikasi,
  SetoranTabungan,
  TargetTabungan,
  Transaksi,
} from '@/types/models'

export class ItoCashDB extends Dexie {
  dompet!: EntityTable<Dompet, 'id'>
  kategori!: EntityTable<Kategori, 'id'>
  transaksi!: EntityTable<Transaksi, 'id'>
  anggaran!: EntityTable<Anggaran, 'id'>
  targetTabungan!: EntityTable<TargetTabungan, 'id'>
  setoranTabungan!: EntityTable<SetoranTabungan, 'id'>
  aturanInputCepat!: EntityTable<AturanInputCepat, 'id'>
  draf!: EntityTable<DrafTransaksi, 'id'>
  pengaturan!: EntityTable<PengaturanAplikasi, 'kunci'>

  constructor(name = 'ItoCashDB') {
    super(name)

    // Versi 1: Skema lengkap Tahap 1 dengan kolom siap Tahap 2 (sync/soft-delete) & Tahap 3 (draf/refId)
    this.version(1).stores({
      dompet: 'id, jenis, permanen, urutan, updatedAt, deletedAt',
      kategori: 'id, jenis, indukId, urutan, updatedAt, deletedAt',
      transaksi:
        'id, jenis, tanggal, dompetId, dompetTujuanId, kategoriId, sumber, refId, transferGroupId, updatedAt, deletedAt',
      anggaran: 'id, [kategoriId+bulan], kategoriId, bulan, updatedAt, deletedAt',
      targetTabungan: 'id, tenggat, selesai, updatedAt, deletedAt',
      setoranTabungan: 'id, targetId, tanggal, updatedAt, deletedAt',
      aturanInputCepat: 'id, kataKunci, aktif, updatedAt, deletedAt',
      draf: 'id, status, sumber, refId, tanggal, updatedAt, deletedAt',
      pengaturan: 'kunci, updatedAt',
    })

    // Versi 2 (Tahap 3): Migrasi non-destruktif untuk status draf (baru/diterima/ditolak/gagal-parse) & indeks sumberBank
    this.version(2)
      .stores({
        dompet: 'id, jenis, permanen, urutan, updatedAt, deletedAt',
        kategori: 'id, jenis, indukId, urutan, updatedAt, deletedAt',
        transaksi:
          'id, jenis, tanggal, dompetId, dompetTujuanId, kategoriId, sumber, refId, transferGroupId, updatedAt, deletedAt',
        anggaran: 'id, [kategoriId+bulan], kategoriId, bulan, updatedAt, deletedAt',
        targetTabungan: 'id, tenggat, selesai, updatedAt, deletedAt',
        setoranTabungan: 'id, targetId, tanggal, updatedAt, deletedAt',
        aturanInputCepat: 'id, kataKunci, aktif, updatedAt, deletedAt',
        draf: 'id, status, sumber, sumberBank, refId, tanggal, updatedAt, deletedAt',
        pengaturan: 'kunci, updatedAt',
      })
      .upgrade(async (tx) => {
        await tx
          .table('draf')
          .toCollection()
          .modify((item: { status?: string; biayaAdmin?: number }) => {
            if (item.status === 'menunggu') item.status = 'baru'
            else if (item.status === 'disetujui') item.status = 'diterima'
            if (item.biayaAdmin === undefined) item.biayaAdmin = 0
          })
      })
  }
}

export const db = new ItoCashDB()
