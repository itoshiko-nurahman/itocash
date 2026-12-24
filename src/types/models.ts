/**
 * Metadata sinkronisasi dan soft-delete pada setiap entitas utama.
 * Disiapkan sejak Tahap 1 untuk mendukung sinkronisasi Google Sheets (Tahap 2)
 * serta audit perubahan data secara offline-first.
 */
export interface SyncMeta {
  /** UUID unik entitas */
  id: string
  /** Waktu pembuatan dalam format ISO-8601 */
  createdAt: string
  /** Waktu pembaruan terakhir dalam format ISO-8601 */
  updatedAt: string
  /** Soft-delete timestamp (null berarti aktif) */
  deletedAt: string | null
}

export type JenisDompet = 'tunai' | 'bank' | 'ewallet' | 'lainnya'

export interface Dompet extends SyncMeta {
  nama: string
  jenis: JenisDompet
  saldoAwal: number
  ikon: string
  warna: string
  /** Dompet Tunai bersifat permanen dan tidak bisa dihapus */
  permanen: boolean
  urutan: number
}

export type JenisKategori = 'pengeluaran' | 'pemasukan'

export interface Kategori extends SyncMeta {
  nama: string
  jenis: JenisKategori
  /** Null jika kategori induk; berisi ID kategori induk jika subkategori */
  indukId: string | null
  ikon: string
  warna: string
  /** Kata kunci untuk tebakan kategori otomatis di Input Cepat */
  kataKunci?: string[]
  urutan: number
  bawaan: boolean
}

export type JenisTransaksi = 'pengeluaran' | 'pemasukan' | 'transfer'

/** Sumber pencatatan transaksi */
export type SumberTransaksi = 'manual' | 'input-cepat' | 'impor' | 'email' | 'gmail'

export interface Transaksi extends SyncMeta {
  /** 'penyesuaian' = koreksi saldo dompet; bukan pemasukan maupun pengeluaran */
  jenis: JenisTransaksi | 'penyesuaian'
  /** Bilangan bulat positif dalam Rupiah; khusus 'penyesuaian' bertanda (minus = saldo turun) */
  nominal: number
  /** Format tanggal YYYY-MM-DD (zona waktu lokal) */
  tanggal: string
  /** Format waktu opsional HH:mm */
  waktu?: string
  dompetId: string
  /** Hanya terisi jika jenis === 'transfer' */
  dompetTujuanId: string | null
  /** Null jika jenis === 'transfer' */
  kategoriId: string | null
  catatan: string
  sumber: SumberTransaksi
  /** Referensi eksternal (mis. nomor resi/referensi email Gmail pada Tahap 3) */
  refId: string | null
  /** ID pengelompokan untuk menautkan transaksi transfer dengan transaksi Biaya Admin terkait */
  transferGroupId: string | null
}

export interface Anggaran extends SyncMeta {
  /** Merujuk ke kategori induk (indukId === null) */
  kategoriId: string
  /** Format bulan YYYY-MM */
  bulan: string
  batas: number
}

export interface TargetTabungan extends SyncMeta {
  nama: string
  targetNominal: number
  terkumpul: number
  /** Format tenggat YYYY-MM-DD atau null jika tanpa tenggat */
  tenggat: string | null
  dompetId: string | null
  ikon: string
  warna: string
  selesai: boolean
}

export interface SetoranTabungan extends SyncMeta {
  targetId: string
  nominal: number
  tanggal: string
  dompetId: string | null
  catatan: string
}

export interface AturanInputCepat extends SyncMeta {
  /** Kata kunci pemicu (huruf kecil), mis. "parkir", "cafe" */
  kataKunci: string
  /** Nominal otomatis jika tidak ditulis pengguna (mis. 2000 untuk "parkir"), atau null */
  nominalDefault: number | null
  /** Kategori tebakan otomatis */
  kategoriId: string | null
  /** Opsional: dompet default khusus kata kunci tertentu */
  dompetId: string | null
  aktif: boolean
}

export type JenisUtang = 'hutang' | 'piutang'

/**
 * Catatan hutang (uang yang kamu pinjam) atau piutang (uang yang orang lain pinjam darimu).
 * Pembayaran dicatat terpisah di PembayaranUtang agar sisa selalu dihitung dari data.
 */
export interface Utang extends SyncMeta {
  jenis: JenisUtang
  /** Nama orang atau pihak lawan transaksi */
  nama: string
  /** Pokok pinjaman, bilangan bulat positif dalam Rupiah */
  nominal: number
  /** Format tanggal YYYY-MM-DD */
  tanggal: string
  /** Format tanggal YYYY-MM-DD atau null jika tanpa jatuh tempo */
  jatuhTempo: string | null
  catatan: string
  /** Dompet tempat uang pinjaman masuk (hutang) atau keluar (piutang); null jika tidak dipakai */
  dompetId: string | null
  /** Jika true, pinjaman ikut mengubah saldo dompet; jika false hanya catatan */
  pengaruhiSaldo: boolean
}

export interface PembayaranUtang extends SyncMeta {
  utangId: string
  /** Nominal pembayaran, bilangan bulat positif dalam Rupiah */
  nominal: number
  tanggal: string
  catatan: string
  dompetId: string | null
  pengaruhiSaldo: boolean
}

export type StatusDraf = 'baru' | 'diterima' | 'ditolak' | 'gagal-parse'

export type SumberBankGmail = 'bpd' | 'jago'

/**
 * Entitas Draf untuk menampung hasil parsing input cepat maupun
 * antrean transaksi dari parser email Gmail (Tahap 3) sebelum dikonfirmasi.
 */
export interface DrafTransaksi extends SyncMeta {
  jenis: JenisTransaksi
  nominal: number
  /** Biaya admin transfer dari email bank (0 jika tidak ada) */
  biayaAdmin?: number
  tanggal: string
  /** Format waktu opsional HH:mm */
  waktu?: string
  dompetId: string | null
  dompetTujuanId: string | null
  kategoriId: string | null
  catatan: string
  sumber: SumberTransaksi
  /** Penanda bank asal untuk draf Gmail ('bpd' | 'jago') */
  sumberBank?: SumberBankGmail | null
  refId: string | null
  /** Teks ringkas non-sensitif (mis. potongan kalimat input cepat atau subjek bersih) */
  mentah: string
  status: StatusDraf
}

export interface PengaturanAplikasi {
  kunci: string
  nilai: string
  updatedAt: string
}

export type ModeTema = 'light' | 'dark' | 'system'
