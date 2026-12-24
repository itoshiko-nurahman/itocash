<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { ArrowLeftRight, ChevronLeft, ChevronRight, RotateCcw, Scale, Search, X } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import IkonKategori from '@/components/IkonKategori.vue'
import { useTransaksiSheet } from '@/composables/useTransaksiSheet'
import {
  adaFilterAktif,
  buatFilterRiwayatDefault,
  bulanTerpilihRiwayat,
  daftarBulanRiwayat,
  filterTransaksiRiwayat,
  type PeriodeFilterRiwayat,
} from '@/services/riwayatFilter'
import { formatBulanTahun, formatRupiah, formatTanggalPendek } from '@/utils/format'
import type { Dompet, Kategori, Transaksi } from '@/types/models'

const { bukaUbah } = useTransaksiSheet()

const { data: transaksiAktif } = useLiveQuery<Transaksi[]>(
  () => db.transaksi.filter((t) => t.deletedAt === null).toArray(),
  [],
)

const { data: daftarDompet } = useLiveQuery<Dompet[]>(
  () => db.dompet.toArray(),
  [],
)

const { data: daftarKategori } = useLiveQuery<Kategori[]>(
  () => db.kategori.toArray(),
  [],
)

const filter = reactive(buatFilterRiwayatDefault())
const hariIni = ref(new Date())

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    hariIni.value = new Date()
  }
}

onMounted(() => {
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})

const pilihanPeriode: { nilai: PeriodeFilterRiwayat; label: string }[] = [
  { nilai: 'semua', label: 'Semua' },
  { nilai: 'hari-ini', label: 'Hari ini' },
  { nilai: '7-hari', label: '7 hari terakhir' },
  { nilai: 'bulan-ini', label: 'Bulan ini' },
  { nilai: 'bulan-lalu', label: 'Bulan lalu' },
  { nilai: 'per-bulan', label: 'Per bulan' },
  { nilai: 'pilih-tanggal', label: 'Pilih tanggal' },
]

const dompetMap = computed(() => new Map(daftarDompet.value.map((d) => [d.id, d])))
const kategoriMap = computed(() => new Map(daftarKategori.value.map((k) => [k.id, k])))

const dompetPilihan = computed(() =>
  daftarDompet.value
    .filter((d) => d.deletedAt === null)
    .sort((a, b) => a.urutan - b.urutan),
)

const kategoriPilihan = computed(() => {
  const aktif = daftarKategori.value
    .filter((k) => k.deletedAt === null)
    .sort((a, b) => a.urutan - b.urutan)
  const indukList = aktif.filter((k) => k.indukId === null)
  const hasil: { id: string; label: string }[] = []
  for (const induk of indukList) {
    hasil.push({ id: induk.id, label: induk.nama })
    for (const sub of aktif.filter((k) => k.indukId === induk.id)) {
      hasil.push({ id: sub.id, label: `— ${sub.nama}` })
    }
  }
  return hasil
})

const daftarBulan = computed(() => daftarBulanRiwayat(transaksiAktif.value, hariIni.value))
const bulanTerpilih = computed(() => bulanTerpilihRiwayat(filter, hariIni.value))

/** Bulan tujuan tombol panah; null jika sudah di ujung. Dari "Semua bulan", panah kiri membuka bulan terbaru. */
const bulanSebelumnya = computed(() => {
  if (!bulanTerpilih.value) return daftarBulan.value[0] ?? null
  return daftarBulan.value.find((b) => b < bulanTerpilih.value!) ?? null
})
const bulanBerikutnya = computed(() => {
  if (!bulanTerpilih.value) return null
  return daftarBulan.value.filter((b) => b > bulanTerpilih.value!).at(-1) ?? null
})

/** Menampilkan satu bulan; nilai kosong kembali ke semua bulan */
function pilihBulan(bulan: string | null) {
  filter.periode = bulan ? 'per-bulan' : 'semua'
  filter.bulan = bulan ?? ''
}

const filterAktif = computed(() => adaFilterAktif(filter))

const hasilFilter = computed(() =>
  filterTransaksiRiwayat({
    transaksi: transaksiAktif.value,
    kategori: daftarKategori.value,
    dompet: daftarDompet.value,
    filter,
    hariIni: hariIni.value,
  }),
)

const kelompokHarian = computed(() => {
  const urut = [...hasilFilter.value.items].sort((a, b) => {
    const cmpTgl = b.tanggal.localeCompare(a.tanggal)
    if (cmpTgl !== 0) return cmpTgl
    return (b.waktu || '').localeCompare(a.waktu || '') || b.createdAt.localeCompare(a.createdAt)
  })

  const map = new Map<string, Transaksi[]>()
  for (const trx of urut) {
    const list = map.get(trx.tanggal) ?? []
    list.push(trx)
    map.set(trx.tanggal, list)
  }

  return Array.from(map.entries()).map(([tanggal, items]) => {
    const keluar = items
      .filter((i) => i.jenis === 'pengeluaran')
      .reduce((sum, i) => sum + i.nominal, 0)
    const masuk = items
      .filter((i) => i.jenis === 'pemasukan')
      .reduce((sum, i) => sum + i.nominal, 0)
    return { tanggal, items, keluar, masuk }
  })
})

function resetFilter() {
  Object.assign(filter, buatFilterRiwayatDefault())
}

function judulTransaksi(trx: Transaksi): string {
  if (trx.jenis === 'transfer') {
    const asal = dompetMap.value.get(trx.dompetId)?.nama ?? 'Dompet'
    const tujuan = dompetMap.value.get(trx.dompetTujuanId ?? '')?.nama ?? 'Dompet'
    return `${asal} → ${tujuan}`
  }
  if (trx.jenis === 'penyesuaian') return 'Penyesuaian Saldo'
  return kategoriMap.value.get(trx.kategoriId ?? '')?.nama ?? 'Tanpa Kategori'
}

function subjudulTransaksi(trx: Transaksi): string {
  const bagian: string[] = []
  if (trx.waktu) bagian.push(trx.waktu)
  if (trx.jenis !== 'transfer') {
    const namaDompet = dompetMap.value.get(trx.dompetId)?.nama
    if (namaDompet) bagian.push(namaDompet)
  }
  if (trx.catatan) bagian.push(trx.catatan)
  return bagian.join(' · ') || 'Ketuk untuk ubah'
}
</script>

<template>
  <div class="riwayat-page">
    <div class="page-head">
      <h1 class="page-title">Riwayat Transaksi</h1>
      <button v-if="filterAktif" type="button" class="reset-btn" @click="resetFilter">
        <RotateCcw :size="14" />
        <span>Reset</span>
      </button>
    </div>

    <!-- Navigasi per bulan -->
    <nav class="card month-bar" aria-label="Pilih bulan riwayat">
      <button
        type="button"
        class="month-btn tap-target"
        aria-label="Bulan sebelumnya"
        :disabled="!bulanSebelumnya"
        @click="pilihBulan(bulanSebelumnya)"
      >
        <ChevronLeft :size="20" />
      </button>
      <select
        class="month-select"
        aria-label="Bulan"
        :value="bulanTerpilih ?? ''"
        @change="pilihBulan(($event.target as HTMLSelectElement).value)"
      >
        <option value="">{{ filter.periode === 'semua' ? 'Semua bulan' : 'Pilih bulan' }}</option>
        <option v-for="b in daftarBulan" :key="b" :value="b">{{ formatBulanTahun(b) }}</option>
      </select>
      <button
        type="button"
        class="month-btn tap-target"
        aria-label="Bulan berikutnya"
        :disabled="!bulanBerikutnya"
        @click="pilihBulan(bulanBerikutnya)"
      >
        <ChevronRight :size="20" />
      </button>
    </nav>

    <!-- Panel Pencarian & Filter -->
    <section class="card filter-card" aria-label="Pencarian dan filter riwayat">
      <div class="search-wrap">
        <label for="riwayat-cari" class="sr-only">Cari transaksi</label>
        <Search :size="16" class="search-icon" aria-hidden="true" />
        <input
          id="riwayat-cari"
          v-model="filter.kueri"
          type="search"
          class="search-input"
          placeholder="Cari catatan, kategori, dompet, nominal..."
          autocomplete="off"
        />
        <button
          v-if="filter.kueri"
          type="button"
          class="clear-btn"
          aria-label="Hapus pencarian"
          @click="filter.kueri = ''"
        >
          <X :size="14" />
        </button>
      </div>

      <div class="filter-grid">
        <div class="field">
          <label for="riwayat-periode" class="field-label">Periode</label>
          <select id="riwayat-periode" v-model="filter.periode" class="field-ctrl">
            <option v-for="p in pilihanPeriode" :key="p.nilai" :value="p.nilai">
              {{ p.label }}
            </option>
          </select>
        </div>

        <div class="field">
          <label for="riwayat-jenis" class="field-label">Jenis</label>
          <select id="riwayat-jenis" v-model="filter.jenis" class="field-ctrl">
            <option value="semua">Semua</option>
            <option value="pengeluaran">Pengeluaran</option>
            <option value="pemasukan">Pemasukan</option>
            <option value="transfer">Transfer</option>
            <option value="penyesuaian">Penyesuaian saldo</option>
          </select>
        </div>

        <div class="field">
          <label for="riwayat-kategori" class="field-label">Kategori</label>
          <select id="riwayat-kategori" v-model="filter.kategoriId" class="field-ctrl">
            <option value="">Semua kategori</option>
            <option v-for="kat in kategoriPilihan" :key="kat.id" :value="kat.id">
              {{ kat.label }}
            </option>
          </select>
        </div>

        <div class="field">
          <label for="riwayat-dompet" class="field-label">Dompet</label>
          <select id="riwayat-dompet" v-model="filter.dompetId" class="field-ctrl">
            <option value="">Semua dompet</option>
            <option v-for="d in dompetPilihan" :key="d.id" :value="d.id">
              {{ d.nama }}
            </option>
          </select>
        </div>
      </div>

      <div v-if="filter.periode === 'pilih-tanggal'" class="date-range-grid">
        <div class="field">
          <label for="riwayat-dari" class="field-label">Dari tanggal</label>
          <input
            id="riwayat-dari"
            v-model="filter.tanggalDari"
            type="date"
            class="field-ctrl date-ctrl num-tabular"
          />
        </div>
        <div class="field">
          <label for="riwayat-sampai" class="field-label">Sampai tanggal</label>
          <input
            id="riwayat-sampai"
            v-model="filter.tanggalSampai"
            type="date"
            class="field-ctrl date-ctrl num-tabular"
          />
        </div>
      </div>

      <p v-if="hasilFilter.rentangTerbalik" class="range-warn" role="alert">
        Tanggal awal lebih besar dari tanggal akhir. Ubah rentang tanggal untuk melihat hasil.
      </p>
    </section>

    <!-- Ringkasan Hasil Filter -->
    <section class="card summary-card" aria-label="Ringkasan riwayat">
      <div class="summary-top">
        <span class="summary-label">Jumlah transaksi</span>
        <span class="summary-count num-tabular">{{ hasilFilter.ringkasan.jumlah }}</span>
      </div>
      <div class="summary-totals">
        <div class="summary-item">
          <span class="summary-label">Masuk</span>
          <span class="summary-value amt-in num-tabular">
            +{{ formatRupiah(hasilFilter.ringkasan.totalMasuk) }}
          </span>
        </div>
        <div class="summary-item summary-item-right">
          <span class="summary-label">Keluar</span>
          <span class="summary-value amt-out num-tabular">
            -{{ formatRupiah(hasilFilter.ringkasan.totalKeluar) }}
          </span>
        </div>
      </div>
    </section>

    <!-- Keadaan Kosong -->
    <div v-if="transaksiAktif.length === 0" class="card empty-card">
      <p class="muted empty-msg">
        Belum ada transaksi tercatat. Ketuk tombol <strong>+</strong> untuk menambah transaksi pertama.
      </p>
    </div>

    <div v-else-if="!hasilFilter.rentangTerbalik && kelompokHarian.length === 0" class="card empty-card">
      <p class="muted empty-msg">
        Tidak ada transaksi yang cocok dengan pencarian atau filter yang dipilih.
      </p>
    </div>

    <!-- Daftar Transaksi Dikelompokkan Per Hari -->
    <section v-for="grup in kelompokHarian" :key="grup.tanggal" class="day-group">
      <div class="day-head">
        <span class="day-label">{{ formatTanggalPendek(grup.tanggal) }}</span>
        <span class="day-total num-tabular">
          <span v-if="grup.masuk > 0" class="amt-in">+{{ formatRupiah(grup.masuk) }}</span>
          <span v-if="grup.keluar > 0" class="amt-out">-{{ formatRupiah(grup.keluar) }}</span>
        </span>
      </div>

      <div class="card trx-list">
        <button
          v-for="trx in grup.items"
          :key="trx.id"
          type="button"
          class="trx-row"
          @click="bukaUbah(trx)"
        >
          <div class="trx-left">
            <span v-if="trx.jenis === 'transfer'" class="trx-icon trx-icon-trf">
              <ArrowLeftRight :size="16" />
            </span>
            <span v-else-if="trx.jenis === 'penyesuaian'" class="trx-icon trx-icon-trf">
              <Scale :size="16" />
            </span>
            <IkonKategori
              v-else
              :ikon="kategoriMap.get(trx.kategoriId ?? '')?.ikon"
              :warna="kategoriMap.get(trx.kategoriId ?? '')?.warna"
            />
            <div class="trx-meta">
              <div class="trx-title">{{ judulTransaksi(trx) }}</div>
              <div class="trx-sub">{{ subjudulTransaksi(trx) }}</div>
            </div>
          </div>

          <span
            class="trx-amount num-tabular"
            :class="{
              'amt-in': trx.jenis === 'pemasukan',
              'amt-out': trx.jenis === 'pengeluaran',
              'amt-trf': trx.jenis === 'transfer',
            }"
          >
            {{
              trx.jenis === 'pemasukan'
                ? `+${formatRupiah(trx.nominal)}`
                : trx.jenis === 'pengeluaran'
                  ? `-${formatRupiah(trx.nominal)}`
                  : formatRupiah(trx.nominal, { tampilkanTanda: trx.jenis === 'penyesuaian' })
            }}
          </span>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.riwayat-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}

.page-head .page-title {
  margin: 0;
}

.reset-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
}

.month-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  min-width: 0;
}

.month-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--text-primary);
  cursor: pointer;
}

.month-btn:disabled {
  opacity: 0.3;
  cursor: default;
}

.month-select {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 700;
  text-align: center;
  text-align-last: center;
  cursor: pointer;
}

.month-select option {
  background: var(--bg-surface);
  color: var(--text-primary);
}

.filter-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  min-width: 0;
}

.search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
}

.search-icon {
  position: absolute;
  left: 11px;
  color: var(--text-secondary);
  pointer-events: none;
}

.search-input {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 9px 32px 9px 34px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 13px;
}

.clear-btn {
  position: absolute;
  right: 6px;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  cursor: pointer;
}

.filter-grid,
.date-range-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.field-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}

.field-ctrl {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 8px 9px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 13px;
}

.range-warn {
  margin: 0;
  font-size: 12px;
  color: var(--danger);
}

.summary-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  min-width: 0;
}

.summary-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border-subtle);
}

.summary-count {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}

.summary-totals {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.summary-item-right {
  align-items: flex-end;
  text-align: right;
}

.summary-label {
  font-size: 11px;
  color: var(--text-secondary);
}

.summary-value {
  font-size: 13px;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.day-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.day-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
}

.day-total {
  display: inline-flex;
  gap: 8px;
}

.trx-list {
  padding: 4px 14px;
  display: flex;
  flex-direction: column;
}

.trx-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 58px;
  min-width: 0;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
}

.trx-row:last-child {
  border-bottom: none;
}

.trx-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.trx-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.trx-icon-trf {
  background: var(--info-soft);
  color: var(--info);
}

.trx-meta {
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.trx-title {
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.trx-sub {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.trx-amount {
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}

.amt-in {
  color: var(--accent-primary-text);
}

.amt-out {
  color: var(--danger);
}

.amt-trf {
  color: var(--info);
}

.empty-card {
  text-align: center;
  padding: 20px 16px;
}

.empty-msg {
  margin: 0;
  font-size: 13px;
}
</style>

<style>
.date-ctrl {
  color-scheme: light;
}

:root[data-theme='dark'] .date-ctrl {
  color-scheme: dark;
}
</style>
