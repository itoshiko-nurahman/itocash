import { describe, expect, it } from 'vitest'
import {
  adaFilterAktif,
  buatFilterRiwayatDefault,
  bulanTerpilihRiwayat,
  daftarBulanRiwayat,
  filterTransaksiRiwayat,
  hitungRentangPeriodeRiwayat,
} from '@/services/riwayatFilter'
import { hitungTotalPeriode } from '@/services/statistikService'
import type { Dompet, Kategori, Transaksi } from '@/types/models'

const NOW = '2026-04-15T00:00:00.000Z'

const DOMPET_CONTOH: Dompet[] = [
  {
    id: 'dompet-tunai',
    nama: 'Tunai',
    jenis: 'tunai',
    saldoAwal: 100000,
    ikon: 'Wallet',
    warna: '#10C088',
    permanen: true,
    urutan: 1,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  },
  {
    id: 'dompet-bpd',
    nama: 'BPD DIY',
    jenis: 'bank',
    saldoAwal: 500000,
    ikon: 'Landmark',
    warna: '#3B82F6',
    permanen: false,
    urutan: 2,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  },
  {
    id: 'dompet-gopay',
    nama: 'GoPay',
    jenis: 'ewallet',
    saldoAwal: 50000,
    ikon: 'Smartphone',
    warna: '#00AA5B',
    permanen: false,
    urutan: 3,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  },
]

const KATEGORI_CONTOH: Kategori[] = [
  {
    id: 'kat-makan',
    nama: 'Makan & Minum',
    jenis: 'pengeluaran',
    indukId: null,
    ikon: 'Utensils',
    warna: '#F97316',
    urutan: 1,
    bawaan: true,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  },
  {
    id: 'kat-makan-kafe',
    nama: 'Kafe & Kopi',
    jenis: 'pengeluaran',
    indukId: 'kat-makan',
    ikon: 'Coffee',
    warna: '#F97316',
    urutan: 2,
    bawaan: true,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  },
  {
    id: 'kat-transport',
    nama: 'Transportasi',
    jenis: 'pengeluaran',
    indukId: null,
    ikon: 'Car',
    warna: '#3B82F6',
    urutan: 3,
    bawaan: true,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  },
  {
    id: 'kat-gaji',
    nama: 'Gaji & Honor',
    jenis: 'pemasukan',
    indukId: null,
    ikon: 'Banknote',
    warna: '#10C088',
    urutan: 4,
    bawaan: true,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  },
  {
    id: 'kat-biaya-admin',
    nama: 'Biaya Admin',
    jenis: 'pengeluaran',
    indukId: null,
    ikon: 'Receipt',
    warna: '#64748B',
    urutan: 5,
    bawaan: true,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  },
]

function buatTrx(partial: Partial<Transaksi> & Pick<Transaksi, 'id' | 'jenis' | 'nominal' | 'tanggal' | 'dompetId'>): Transaksi {
  return {
    dompetTujuanId: null,
    kategoriId: null,
    catatan: '',
    sumber: 'manual',
    refId: null,
    transferGroupId: null,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    ...partial,
  }
}

const TRANSAKSI_CONTOH: Transaksi[] = [
  buatTrx({
    id: 't1',
    jenis: 'pengeluaran',
    nominal: 25000,
    tanggal: '2026-01-03',
    dompetId: 'dompet-tunai',
    kategoriId: 'kat-makan-kafe',
    catatan: 'Es Kopi Susu Gula Aren',
  }),
  buatTrx({
    id: 't2',
    jenis: 'pemasukan',
    nominal: 1500000,
    tanggal: '2026-01-01',
    dompetId: 'dompet-bpd',
    kategoriId: 'kat-gaji',
    catatan: 'Honor proyek web',
  }),
  buatTrx({
    id: 't3',
    jenis: 'transfer',
    nominal: 100000,
    tanggal: '2025-12-30',
    dompetId: 'dompet-bpd',
    dompetTujuanId: 'dompet-gopay',
    catatan: 'Top up saldo harian',
  }),
  buatTrx({
    id: 't4',
    jenis: 'pengeluaran',
    nominal: 2500,
    tanggal: '2025-12-30',
    dompetId: 'dompet-bpd',
    kategoriId: 'kat-biaya-admin',
    catatan: 'Biaya admin top up',
  }),
  buatTrx({
    id: 't5',
    jenis: 'pengeluaran',
    nominal: 15000,
    tanggal: '2025-12-20',
    dompetId: 'dompet-gopay',
    kategoriId: 'kat-transport',
    catatan: 'Ojek ke kampus',
  }),
  buatTrx({
    id: 't6-deleted',
    jenis: 'pengeluaran',
    nominal: 999000,
    tanggal: '2026-01-03',
    dompetId: 'dompet-tunai',
    kategoriId: 'kat-makan',
    catatan: 'Terhapus',
    deletedAt: NOW,
  }),
]

describe('riwayatFilter', () => {
  it('mencari teks tidak peka huruf besar di catatan, kategori, induk, dompet asal/tujuan, dan nominal bertitik', () => {
    const base = {
      transaksi: TRANSAKSI_CONTOH,
      kategori: KATEGORI_CONTOH,
      dompet: DOMPET_CONTOH,
      hariIni: '2026-01-03',
    }

    // Nominal polos dan bertitik sama-sama menemukan 25000
    const cariPolos = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), kueri: '25000' },
    })
    const cariTitik = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), kueri: '25.000' },
    })
    expect(cariPolos.items.map((t) => t.id)).toEqual(['t1'])
    expect(cariTitik.items.map((t) => t.id)).toEqual(['t1'])

    // Kategori induk + catatan (beberapa kata = semua harus cocok)
    const cariMulti = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), kueri: 'MAKAN kopi' },
    })
    expect(cariMulti.items.map((t) => t.id)).toEqual(['t1'])

    // Dompet tujuan pada transfer
    const cariTujuan = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), kueri: 'gopay bpd' },
    })
    expect(cariTujuan.items.map((t) => t.id)).toEqual(['t3'])
  })

  it('mencocokkan nominal utuh secara persis dan tetap menemukan angka di catatan', () => {
    const daftarNominal: Transaksi[] = [
      buatTrx({
        id: 'n-2500',
        jenis: 'pengeluaran',
        nominal: 2500,
        tanggal: '2026-01-03',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-biaya-admin',
        catatan: 'Biaya admin',
      }),
      buatTrx({
        id: 'n-12500',
        jenis: 'pengeluaran',
        nominal: 12500,
        tanggal: '2026-01-03',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan',
        catatan: 'Warung 24 Jam',
      }),
      buatTrx({
        id: 'n-25000',
        jenis: 'pengeluaran',
        nominal: 25000,
        tanggal: '2026-01-03',
        dompetId: 'dompet-tunai',
        kategoriId: 'kat-makan-kafe',
        catatan: 'Kopi susu',
      }),
      buatTrx({
        id: 'n-125000',
        jenis: 'pengeluaran',
        nominal: 125000,
        tanggal: '2026-01-03',
        dompetId: 'dompet-bpd',
        kategoriId: 'kat-makan',
        catatan: 'Belanja bulanan',
      }),
      buatTrx({
        id: 'n-250000',
        jenis: 'pengeluaran',
        nominal: 250000,
        tanggal: '2026-01-03',
        dompetId: 'dompet-bpd',
        kategoriId: 'kat-transport',
        catatan: 'Servis motor',
      }),
    ]

    const base = {
      transaksi: daftarNominal,
      kategori: KATEGORI_CONTOH,
      dompet: DOMPET_CONTOH,
      hariIni: '2026-01-03',
    }

    // 2.500 hanya menemukan 2500 (tidak menemukan 12500, 25000, 125000, 250000)
    const res2500 = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), kueri: '2.500' },
    })
    expect(res2500.items.map((t) => t.id)).toEqual(['n-2500'])

    // 25000 dan 25.000 hanya menemukan 25000 (tidak menemukan 125000 atau 250000)
    const res25000Polos = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), kueri: '25000' },
    })
    const res25000Titik = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), kueri: '25.000' },
    })
    expect(res25000Polos.items.map((t) => t.id)).toEqual(['n-25000'])
    expect(res25000Titik.items.map((t) => t.id)).toEqual(['n-25000'])

    // Angka di catatan ("warung 24") tetap ditemukan
    const resCatatanAngka = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), kueri: 'warung 24' },
    })
    expect(resCatatanAngka.items.map((t) => t.id)).toEqual(['n-12500'])
  })

  it('menyaring kategori induk beserta subkategorinya dan dompet transfer dua arah', () => {
    const base = {
      transaksi: TRANSAKSI_CONTOH,
      kategori: KATEGORI_CONTOH,
      dompet: DOMPET_CONTOH,
      hariIni: '2026-01-03',
    }

    // Memilih kategori induk "kat-makan" ikut menampilkan subkategori "kat-makan-kafe"
    const resInduk = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), kategoriId: 'kat-makan' },
    })
    expect(resInduk.items.map((t) => t.id)).toEqual(['t1'])

    // Memilih dompet GoPay menampilkan transaksi asal GoPay (t5) DAN transfer tujuan GoPay (t3)
    const resGopay = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), dompetId: 'dompet-gopay' },
    })
    expect(resGopay.items.map((t) => t.id).sort()).toEqual(['t3', 't5'])

    // Gabungan filter (DAN): dompet BPD + jenis transfer
    const resGabungan = filterTransaksiRiwayat({
      ...base,
      filter: { ...buatFilterRiwayatDefault(), dompetId: 'dompet-bpd', jenis: 'transfer' },
    })
    expect(resGabungan.items.map((t) => t.id)).toEqual(['t3'])
    expect(resGabungan.ringkasan).toEqual({ jumlah: 1, totalMasuk: 0, totalKeluar: 0 })
  })

  it('menangani pergantian bulan dan pergantian tahun dengan tanggal lokal', () => {
    // 7 hari terakhir pada 2026-01-03 melintasi tahun ke 2025-12-28
    expect(hitungRentangPeriodeRiwayat('7-hari', '2026-01-03')).toEqual({
      mulai: '2025-12-28',
      selesai: '2026-01-03',
      terbalik: false,
    })

    // Bulan lalu pada Januari 2026 -> Desember 2025
    expect(hitungRentangPeriodeRiwayat('bulan-lalu', '2026-01-03')).toEqual({
      mulai: '2025-12-01',
      selesai: '2025-12-31',
      terbalik: false,
    })

    // Bulan lalu pada Maret 2024 (tahun kabisat) -> Februari 29 hari
    expect(hitungRentangPeriodeRiwayat('bulan-lalu', '2024-03-10')).toEqual({
      mulai: '2024-02-01',
      selesai: '2024-02-29',
      terbalik: false,
    })

    // 7 hari terakhir pada 2026-03-02 (tahun biasa) -> 2026-02-24
    expect(hitungRentangPeriodeRiwayat('7-hari', '2026-03-02')).toEqual({
      mulai: '2026-02-24',
      selesai: '2026-03-02',
      terbalik: false,
    })

    // Input berupa objek Date lokal
    const tglLokal = new Date(2026, 0, 3) // 3 Jan 2026 lokal
    expect(hitungRentangPeriodeRiwayat('hari-ini', tglLokal)).toEqual({
      mulai: '2026-01-03',
      selesai: '2026-01-03',
      terbalik: false,
    })
  })

  it('menangani rentang tanggal terbalik tanpa error dan menandai rentangTerbalik', () => {
    const res = filterTransaksiRiwayat({
      transaksi: TRANSAKSI_CONTOH,
      kategori: KATEGORI_CONTOH,
      dompet: DOMPET_CONTOH,
      hariIni: '2026-01-03',
      filter: {
        ...buatFilterRiwayatDefault(),
        periode: 'pilih-tanggal',
        tanggalDari: '2026-01-10',
        tanggalSampai: '2026-01-01',
      },
    })

    expect(res.rentangTerbalik).toBe(true)
    expect(res.items).toEqual([])
    expect(res.ringkasan).toEqual({ jumlah: 0, totalMasuk: 0, totalKeluar: 0 })
    expect(adaFilterAktif(buatFilterRiwayatDefault())).toBe(false)
    expect(
      adaFilterAktif({ ...buatFilterRiwayatDefault(), periode: 'pilih-tanggal' }),
    ).toBe(true)
  })

  it('total masuk dan total keluar selalu sama dengan statistikService untuk periode yang sama', () => {
    const skenarioPeriode = [
      { periode: 'bulan-ini' as const, hariIni: '2026-01-03' },
      { periode: 'bulan-lalu' as const, hariIni: '2026-01-03' },
      { periode: '7-hari' as const, hariIni: '2026-01-03' },
      {
        periode: 'pilih-tanggal' as const,
        hariIni: '2026-01-03',
        tanggalDari: '2025-12-20',
        tanggalSampai: '2026-01-03',
      },
    ]

    for (const sk of skenarioPeriode) {
      const res = filterTransaksiRiwayat({
        transaksi: TRANSAKSI_CONTOH,
        kategori: KATEGORI_CONTOH,
        dompet: DOMPET_CONTOH,
        hariIni: sk.hariIni,
        filter: {
          ...buatFilterRiwayatDefault(),
          periode: sk.periode,
          tanggalDari: sk.tanggalDari ?? '',
          tanggalSampai: sk.tanggalSampai ?? '',
        },
      })

      const totalStat = hitungTotalPeriode(
        TRANSAKSI_CONTOH,
        res.rentang.mulai!,
        res.rentang.selesai!,
      )

      expect(res.ringkasan.totalMasuk).toBe(totalStat.pemasukan)
      expect(res.ringkasan.totalKeluar).toBe(totalStat.pengeluaran)
    }
  })

  describe('lihat per bulan', () => {
    const dasar = buatFilterRiwayatDefault()
    const trxTanggal = (tanggal: string, deletedAt: string | null = null) => ({
      ...TRANSAKSI_CONTOH[0]!,
      id: tanggal,
      tanggal,
      deletedAt,
    })

    it('menghitung awal dan akhir bulan pilihan, termasuk Februari kabisat', () => {
      expect(hitungRentangPeriodeRiwayat('per-bulan', '2026-12-24', '', '', '2026-10')).toEqual({
        mulai: '2026-10-01',
        selesai: '2026-10-31',
        terbalik: false,
      })
      expect(hitungRentangPeriodeRiwayat('per-bulan', '2026-12-24', '', '', '2028-02').selesai).toBe(
        '2028-02-29',
      )
    })

    it('memakai bulan berjalan jika bulan belum dipilih', () => {
      expect(hitungRentangPeriodeRiwayat('per-bulan', new Date(2026, 11, 24)).mulai).toBe('2026-12-01')
    })

    it('hanya menampilkan transaksi pada bulan pilihan', () => {
      const res = filterTransaksiRiwayat({
        transaksi: ['2026-09-30', '2026-10-01', '2026-10-31', '2026-11-01'].map((t) => trxTanggal(t)),
        kategori: KATEGORI_CONTOH,
        dompet: DOMPET_CONTOH,
        hariIni: '2026-12-24',
        filter: { ...dasar, periode: 'per-bulan', bulan: '2026-10' },
      })
      expect(res.items.map((t) => t.tanggal)).toEqual(['2026-10-01', '2026-10-31'])
    })

    it('mengenali bulan terpilih dari setiap periode bulanan', () => {
      expect(bulanTerpilihRiwayat({ ...dasar, periode: 'per-bulan', bulan: '2026-05' }, '2026-01-03')).toBe('2026-05')
      expect(bulanTerpilihRiwayat({ ...dasar, periode: 'bulan-ini' }, '2026-01-03')).toBe('2026-01')
      expect(bulanTerpilihRiwayat({ ...dasar, periode: 'bulan-lalu' }, '2026-01-03')).toBe('2025-12')
      expect(bulanTerpilihRiwayat(dasar, '2026-01-03')).toBeNull()
    })

    it('menyusun daftar bulan tanpa celah dan mengabaikan transaksi terhapus', () => {
      const transaksi = [trxTanggal('2025-11-20'), trxTanggal('2024-01-01', NOW)]
      expect(daftarBulanRiwayat(transaksi, '2026-02-10')).toEqual(['2026-02', '2026-01', '2025-12', '2025-11'])
      expect(daftarBulanRiwayat([], '2026-02-10')).toEqual(['2026-02'])
    })
  })
})
