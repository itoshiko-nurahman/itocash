import { db, type ItoCashDB } from '@/db/database'
import type { AturanInputCepat, Dompet, Kategori } from '@/types/models'

/**
 * Data bawaan diberi cap waktu paling lama (epoch), bukan waktu sekarang. Dengan begitu, jika data
 * lokal kosong dan dibuat ulang, dompet/kategori bawaan tidak pernah dianggap "lebih baru" dari data
 * asli di Google Sheets dan tidak menimpanya saat sinkron. Begitu pengguna mengubahnya, cap waktu
 * baru otomatis menang.
 */
export const CAP_WAKTU_DATA_BAWAAN = '1970-01-01T00:00:00.000Z'
const NOW_ISO = () => CAP_WAKTU_DATA_BAWAAN

/** Daftar dompet bawaan sesuai PRD */
export function createDefaultDompet(now = NOW_ISO()): Dompet[] {
  return [
    {
      id: 'dompet-tunai',
      nama: 'Tunai',
      jenis: 'tunai',
      saldoAwal: 0,
      ikon: 'banknote',
      warna: '#10C088',
      permanen: true,
      urutan: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'dompet-bpd-diy',
      nama: 'BPD DIY Syariah',
      jenis: 'bank',
      saldoAwal: 0,
      ikon: 'landmark',
      warna: '#1459D1',
      permanen: false,
      urutan: 2,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'dompet-jago',
      nama: 'Bank Jago',
      jenis: 'bank',
      saldoAwal: 0,
      ikon: 'landmark',
      warna: '#F59E0B',
      permanen: false,
      urutan: 3,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'dompet-dana',
      nama: 'DANA',
      jenis: 'ewallet',
      saldoAwal: 0,
      ikon: 'smartphone',
      warna: '#0EA5E9',
      permanen: false,
      urutan: 4,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'dompet-gopay',
      nama: 'GoPay',
      jenis: 'ewallet',
      saldoAwal: 0,
      ikon: 'smartphone',
      warna: '#00AED6',
      permanen: false,
      urutan: 5,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: 'dompet-shopeepay',
      nama: 'ShopeePay',
      jenis: 'ewallet',
      saldoAwal: 0,
      ikon: 'smartphone',
      warna: '#EE4D2D',
      permanen: false,
      urutan: 6,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ]
}

/** Daftar kategori 2 tingkat bawaan beserta kata kunci tebakan sesuai PRD */
export function createDefaultKategori(now = NOW_ISO()): Kategori[] {
  const base = {
    bawaan: true,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }

  return [
    // --- PENGELUARAN: Induk & Subkategori ---
    { id: 'kat-rumah', nama: 'Rumah & Tagihan', jenis: 'pengeluaran', indukId: null, ikon: 'home', warna: '#6366F1', kataKunci: ['listrik', 'token', 'tagihan'], urutan: 1, ...base },
    { id: 'kat-rumah-kos', nama: 'Kos', jenis: 'pengeluaran', indukId: 'kat-rumah', ikon: 'bed', warna: '#6366F1', kataKunci: ['kos', 'kost', 'sewa kamar'], urutan: 1, ...base },
    { id: 'kat-rumah-galon', nama: 'Galon & Air', jenis: 'pengeluaran', indukId: 'kat-rumah', ikon: 'droplets', warna: '#6366F1', kataKunci: ['galon', 'aqua', 'le minerale', 'air minum'], urutan: 2, ...base },
    { id: 'kat-rumah-langganan', nama: 'Langganan', jenis: 'pengeluaran', indukId: 'kat-rumah', ikon: 'repeat', warna: '#6366F1', kataKunci: ['spotify', 'youtube', 'netflix', 'icloud', 'langganan'], urutan: 3, ...base },
    { id: 'kat-rumah-paket', nama: 'Paket Data', jenis: 'pengeluaran', indukId: 'kat-rumah', ikon: 'wifi', warna: '#6366F1', kataKunci: ['paketan', 'paket data', 'kuota', 'pulsa', 'wifi'], urutan: 4, ...base },
    { id: 'kat-rumah-perlengkapan', nama: 'Perlengkapan Rumah', jenis: 'pengeluaran', indukId: 'kat-rumah', ikon: 'lamp', warna: '#6366F1', kataKunci: ['sabun', 'detergen', 'sapu', 'tisu', 'pel'], urutan: 5, ...base },

    { id: 'kat-makan', nama: 'Makan & Minum', jenis: 'pengeluaran', indukId: null, ikon: 'utensils', warna: '#F97316', kataKunci: ['makan', 'minum', 'jajan'], urutan: 2, ...base },
    { id: 'kat-makan-kafe', nama: 'Kafe & Kopi', jenis: 'pengeluaran', indukId: 'kat-makan', ikon: 'coffee', warna: '#F97316', kataKunci: ['cafe', 'kafe', 'kopi', 'coffee', 'matcha', 'latte', 'americano'], urutan: 1, ...base },
    { id: 'kat-makan-harian', nama: 'Makan Harian', jenis: 'pengeluaran', indukId: 'kat-makan', ikon: 'utensils', warna: '#F97316', kataKunci: ['nasi', 'warteg', 'padang', 'mie', 'ayam', 'bakso', 'soto', 'es teh', 'sarapan', 'makan siang', 'makan malam'], urutan: 2, ...base },
    { id: 'kat-makan-dapur', nama: 'Sayur & Bahan Dapur', jenis: 'pengeluaran', indukId: 'kat-makan', ikon: 'carrot', warna: '#F97316', kataKunci: ['sayur', 'telur', 'beras', 'bumbu', 'pasar', 'minyak goreng'], urutan: 3, ...base },

    { id: 'kat-belanja', nama: 'Belanja', jenis: 'pengeluaran', indukId: null, ikon: 'shopping-bag', warna: '#EC4899', kataKunci: ['belanja', 'beli'], urutan: 3, ...base },
    { id: 'kat-belanja-bulanan', nama: 'Belanja Bulanan', jenis: 'pengeluaran', indukId: 'kat-belanja', ikon: 'shopping-cart', warna: '#EC4899', kataKunci: ['indomaret', 'alfamart', 'superindo', 'bulanan'], urutan: 1, ...base },
    { id: 'kat-belanja-perlengkapan', nama: 'Perlengkapan', jenis: 'pengeluaran', indukId: 'kat-belanja', ikon: 'package', warna: '#EC4899', kataKunci: ['jas hujan', 'payung', 'tas', 'sepatu', 'baju'], urutan: 2, ...base },
    { id: 'kat-belanja-gadget', nama: 'Gadget & Aksesori', jenis: 'pengeluaran', indukId: 'kat-belanja', ikon: 'headphones', warna: '#EC4899', kataKunci: ['dongle', 'kabel', 'charger', 'mouse', 'keyboard', 'earphone', 'casing'], urutan: 3, ...base },

    { id: 'kat-transportasi', nama: 'Transportasi', jenis: 'pengeluaran', indukId: null, ikon: 'car', warna: '#0EA5E9', kataKunci: ['transport', 'tol'], urutan: 4, ...base },
    { id: 'kat-transportasi-bensin', nama: 'Bensin', jenis: 'pengeluaran', indukId: 'kat-transportasi', ikon: 'fuel', warna: '#0EA5E9', kataKunci: ['bensin', 'pertalite', 'pertamax', 'spbu', 'bbm'], urutan: 1, ...base },
    { id: 'kat-transportasi-parkir', nama: 'Parkir', jenis: 'pengeluaran', indukId: 'kat-transportasi', ikon: 'circle-parking', warna: '#0EA5E9', kataKunci: ['parkir'], urutan: 2, ...base },
    { id: 'kat-transportasi-ojol', nama: 'Ojol & Angkutan Umum', jenis: 'pengeluaran', indukId: 'kat-transportasi', ikon: 'bike', warna: '#0EA5E9', kataKunci: ['ojol', 'gojek', 'grab', 'maxim', 'transjogja', 'kereta', 'krl'], urutan: 3, ...base },

    { id: 'kat-belajar', nama: 'Belajar', jenis: 'pengeluaran', indukId: null, ikon: 'book-open', warna: '#8B5CF6', kataKunci: ['belajar'], urutan: 5, ...base },
    { id: 'kat-belajar-buku', nama: 'Buku & Kursus', jenis: 'pengeluaran', indukId: 'kat-belajar', ikon: 'book', warna: '#8B5CF6', kataKunci: ['buku', 'kursus', 'udemy', 'ebook'], urutan: 1, ...base },
    { id: 'kat-belajar-kuliah', nama: 'Keperluan Kuliah', jenis: 'pengeluaran', indukId: 'kat-belajar', ikon: 'graduation-cap', warna: '#8B5CF6', kataKunci: ['fotokopi', 'print', 'jilid', 'skripsi', 'kuliah', 'alat tulis'], urutan: 2, ...base },

    { id: 'kat-kesehatan', nama: 'Kesehatan', jenis: 'pengeluaran', indukId: null, ikon: 'heart-pulse', warna: '#EF4444', kataKunci: ['sehat', 'apotek'], urutan: 6, ...base },
    { id: 'kat-kesehatan-obat', nama: 'Obat & Vitamin', jenis: 'pengeluaran', indukId: 'kat-kesehatan', ikon: 'pill', warna: '#EF4444', kataKunci: ['obat', 'vitamin', 'paracetamol', 'tolak angin'], urutan: 1, ...base },
    { id: 'kat-kesehatan-periksa', nama: 'Periksa', jenis: 'pengeluaran', indukId: 'kat-kesehatan', ikon: 'stethoscope', warna: '#EF4444', kataKunci: ['dokter', 'klinik', 'puskesmas', 'periksa', 'rumah sakit'], urutan: 2, ...base },

    { id: 'kat-hiburan', nama: 'Hiburan', jenis: 'pengeluaran', indukId: null, ikon: 'sparkles', warna: '#14B8A6', kataKunci: ['hiburan', 'bioskop', 'nonton'], urutan: 7, ...base },
    { id: 'kat-hiburan-nongkrong', nama: 'Nongkrong & Jalan', jenis: 'pengeluaran', indukId: 'kat-hiburan', ikon: 'compass', warna: '#14B8A6', kataKunci: ['nongkrong', 'jalan', 'wisata', 'tiket'], urutan: 1, ...base },
    { id: 'kat-hiburan-game', nama: 'Game', jenis: 'pengeluaran', indukId: 'kat-hiburan', ikon: 'gamepad-2', warna: '#14B8A6', kataKunci: ['game', 'steam', 'topup game', 'valorant', 'ml'], urutan: 2, ...base },

    // --- PENGELUARAN: Tanpa subkategori ---
    { id: 'kat-biaya-admin', nama: 'Biaya Admin', jenis: 'pengeluaran', indukId: null, ikon: 'receipt', warna: '#64748B', kataKunci: ['admin', 'biaya admin'], urutan: 8, ...base },
    { id: 'kat-donasi', nama: 'Donasi', jenis: 'pengeluaran', indukId: null, ikon: 'hand-heart', warna: '#10C088', kataKunci: ['donasi', 'sedekah', 'infak', 'zakat'], urutan: 9, ...base },
    { id: 'kat-pengeluaran-lainnya', nama: 'Lainnya', jenis: 'pengeluaran', indukId: null, ikon: 'ellipsis', warna: '#94A3B8', kataKunci: [], urutan: 10, ...base },

    // --- PEMASUKAN ---
    { id: 'kat-pemasukan-beasiswa', nama: 'Beasiswa', jenis: 'pemasukan', indukId: null, ikon: 'award', warna: '#10C088', kataKunci: ['beasiswa'], urutan: 1, ...base },
    { id: 'kat-pemasukan-honor', nama: 'Honor', jenis: 'pemasukan', indukId: null, ikon: 'briefcase', warna: '#0D9488', kataKunci: ['honor', 'gaji', 'freelance', 'proyek'], urutan: 2, ...base },
    { id: 'kat-pemasukan-kiriman', nama: 'Kiriman', jenis: 'pemasukan', indukId: null, ikon: 'wallet', warna: '#1459D1', kataKunci: ['kiriman', 'orang tua', 'transferan'], urutan: 3, ...base },
    { id: 'kat-pemasukan-lainnya', nama: 'Lainnya', jenis: 'pemasukan', indukId: null, ikon: 'plus-circle', warna: '#64748B', kataKunci: [], urutan: 4, ...base },
  ]
}

/** Aturan otomatis awal untuk fitur Input Cepat satu baris */
export function createDefaultAturanInputCepat(now = NOW_ISO()): AturanInputCepat[] {
  const base = {
    dompetId: null,
    aktif: true,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }

  return [
    { id: 'aturan-parkir', kataKunci: 'parkir', nominalDefault: 2000, kategoriId: 'kat-transportasi-parkir', ...base },
    { id: 'aturan-galon', kataKunci: 'galon', nominalDefault: 6000, kategoriId: 'kat-rumah-galon', ...base },
    { id: 'aturan-cafe', kataKunci: 'cafe', nominalDefault: null, kategoriId: 'kat-makan-kafe', ...base },
    { id: 'aturan-kopi', kataKunci: 'kopi', nominalDefault: null, kategoriId: 'kat-makan-kafe', ...base },
    { id: 'aturan-bensin', kataKunci: 'bensin', nominalDefault: null, kategoriId: 'kat-transportasi-bensin', ...base },
    { id: 'aturan-ojol', kataKunci: 'ojol', nominalDefault: null, kategoriId: 'kat-transportasi-ojol', ...base },
    { id: 'aturan-makan', kataKunci: 'nasi', nominalDefault: null, kategoriId: 'kat-makan-harian', ...base },
  ]
}

/**
 * Mengisi data bawaan secara idempoten saat aplikasi pertama kali dibuka.
 * Aman dipanggil berulang kali tanpa menggandakan data, dan melengkapi kataKunci jika belum terisi.
 */
export async function seedDatabaseIfEmpty(dbInstance: ItoCashDB = db): Promise<void> {
  const now = NOW_ISO()

  await dbInstance.transaction(
    'rw',
    [dbInstance.dompet, dbInstance.kategori, dbInstance.aturanInputCepat, dbInstance.pengaturan],
    async () => {
      const jumlahDompet = await dbInstance.dompet.count()
      if (jumlahDompet === 0) {
        await dbInstance.dompet.bulkAdd(createDefaultDompet(now))
      }

      const defaultKategori = createDefaultKategori(now)
      const jumlahKategori = await dbInstance.kategori.count()
      if (jumlahKategori === 0) {
        await dbInstance.kategori.bulkAdd(defaultKategori)
      } else {
        const existing = await dbInstance.kategori.toArray()
        const defaultMap = new Map(defaultKategori.map((k) => [k.id, k]))
        for (const item of existing) {
          if (item.kataKunci === undefined) {
            const def = defaultMap.get(item.id)
            await dbInstance.kategori.update(item.id, {
              kataKunci: def?.kataKunci ?? [],
            })
          }
        }
      }

      const jumlahAturan = await dbInstance.aturanInputCepat.count()
      if (jumlahAturan === 0) {
        await dbInstance.aturanInputCepat.bulkAdd(createDefaultAturanInputCepat(now))
      }

      const temaAda = await dbInstance.pengaturan.get('tema')
      if (!temaAda) {
        await dbInstance.pengaturan.bulkPut([
          { kunci: 'tema', nilai: 'system', updatedAt: now },
          { kunci: 'dompetDefaultId', nilai: 'dompet-tunai', updatedAt: now },
        ])
      }
    },
  )
}
