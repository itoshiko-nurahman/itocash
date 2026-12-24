<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Bar, Doughnut, Line } from 'vue-chartjs'
import type { ChartData, ChartOptions } from 'chart.js'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import IkonKategori from '@/components/IkonKategori.vue'
import { useTheme } from '@/composables/useTheme'
import HeatmapHarian from '@/components/HeatmapHarian.vue'
import { ensureChartRegistered } from '@/utils/chartSetup'
import {
  geserJangkarPeriode,
  hitungAgregasiKategori,
  hitungPerbandinganBulanLalu,
  hitungRentangPeriode,
  hitungSeriBulanan,
  hitungSeriHarian,
  hitungTotalPeriode,
  type JenisPeriode,
} from '@/services/statistikService'
import { formatBulanTahun, formatRupiah, getTodayIso } from '@/utils/format'
import type { JenisTransaksi, Kategori, Transaksi } from '@/types/models'

ensureChartRegistered()

const { temaAktif } = useTheme()

const { data: transaksiAktif } = useLiveQuery<Transaksi[]>(
  () => db.transaksi.filter((t) => t.deletedAt === null).toArray(),
  [],
)

const { data: daftarKategori } = useLiveQuery<Kategori[]>(
  () => db.kategori.toArray(),
  [],
)

const kategoriMap = computed(() => new Map(daftarKategori.value.map((k) => [k.id, k])))

const periode = ref<JenisPeriode>('bulanan')
const jangkarIso = ref(getTodayIso())
const kustomMulai = ref(`${getTodayIso().slice(0, 7)}-01`)
const kustomSelesai = ref(getTodayIso())
const tabJenis = ref<Exclude<JenisTransaksi, 'transfer'>>('pengeluaran')
const modeBatang = ref<'bulanan' | 'harian'>('bulanan')
const jumlahBulanTren = ref<6 | 12>(6)
const kategoriTerbukaId = ref<string | null>(null)

const rentang = computed(() =>
  hitungRentangPeriode(periode.value, jangkarIso.value, kustomMulai.value, kustomSelesai.value),
)

/** Bulan acuan (YYYY-MM) untuk grafik bulanan/harian, tren, heatmap, dan selisih bulan lalu */
const bulanAcuan = computed(() =>
  periode.value === 'kustom' ? rentang.value.selesai.slice(0, 7) : jangkarIso.value.slice(0, 7),
)

const totalPeriode = computed(() =>
  hitungTotalPeriode(transaksiAktif.value, rentang.value.mulai, rentang.value.selesai),
)

const agregasiDonat = computed(() =>
  hitungAgregasiKategori({
    transaksi: transaksiAktif.value,
    kategori: daftarKategori.value,
    mulai: rentang.value.mulai,
    selesai: rentang.value.selesai,
    jenis: tabJenis.value,
  }),
)

const seriBulanan6 = computed(() => hitungSeriBulanan(transaksiAktif.value, bulanAcuan.value, 6))
const seriBulananTren = computed(() =>
  hitungSeriBulanan(transaksiAktif.value, bulanAcuan.value, jumlahBulanTren.value),
)
const seriHarian = computed(() => hitungSeriHarian(transaksiAktif.value, bulanAcuan.value))

const perbandingan = computed(() =>
  hitungPerbandinganBulanLalu({
    transaksi: transaksiAktif.value,
    kategori: daftarKategori.value,
    bulanIni: bulanAcuan.value,
    jenis: tabJenis.value,
  }),
)

watch([periode, jangkarIso, tabJenis], () => {
  kategoriTerbukaId.value = null
})

function pindahPeriode(delta: number) {
  jangkarIso.value = geserJangkarPeriode(periode.value, jangkarIso.value, delta)
}

function toggleKategori(id: string) {
  kategoriTerbukaId.value = kategoriTerbukaId.value === id ? null : id
}

function formatPersenSelisih(persen: number | null): string {
  if (persen === null) return 'Baru'
  if (persen > 0) return `+${persen}%`
  return `${persen}%`
}

// Warna adaptif Chart.js sesuai mode terang / gelap
const chartPalette = computed(() => {
  const dark = temaAktif.value === 'dark'
  return {
    tick: dark ? '#9AA6B2' : '#5B6770',
    grid: dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)',
    tooltipBg: dark ? '#1E293B' : '#0F172A',
    income: '#10C088',
    expense: '#F25C5C',
    expenseArea: dark ? 'rgba(242, 92, 92, 0.22)' : 'rgba(242, 92, 92, 0.14)',
  }
})

// 1. Data & Opsi Grafik Donat
const doughnutData = computed<ChartData<'doughnut'>>(() => ({
  labels: agregasiDonat.value.items.map((i) => i.nama),
  datasets: [
    {
      data: agregasiDonat.value.items.map((i) => i.nominal),
      backgroundColor: agregasiDonat.value.items.map((i) => i.warna),
      borderWidth: 2,
      borderColor: temaAktif.value === 'dark' ? '#161E27' : '#FFFFFF',
      hoverOffset: 4,
    },
  ],
}))

const doughnutOptions = computed<ChartOptions<'doughnut'>>(() => ({
  responsive: true,
  maintainAspectRatio: true,
  cutout: '66%',
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: chartPalette.value.tooltipBg,
      callbacks: {
        label: (ctx) => {
          const val = Number(ctx.raw) || 0
          const total = agregasiDonat.value.total || 1
          const pct = Math.round((val / total) * 100)
          return ` ${formatRupiah(val)} (${pct}%)`
        },
      },
    },
  },
}))

// 2. Data & Opsi Grafik Batang (Toggle Bulanan / Harian)
const barHasData = computed(() => {
  if (modeBatang.value === 'bulanan') {
    return seriBulanan6.value.some((s) => s.pemasukan > 0 || s.pengeluaran > 0)
  }
  return seriHarian.value.some((s) => s.pengeluaran > 0)
})

const barData = computed<ChartData<'bar'>>(() => {
  if (modeBatang.value === 'bulanan') {
    return {
      labels: seriBulanan6.value.map((s) => s.label),
      datasets: [
        {
          label: 'Pemasukan',
          data: seriBulanan6.value.map((s) => s.pemasukan),
          backgroundColor: chartPalette.value.income,
          borderRadius: 5,
          maxBarThickness: 18,
        },
        {
          label: 'Pengeluaran',
          data: seriBulanan6.value.map((s) => s.pengeluaran),
          backgroundColor: chartPalette.value.expense,
          borderRadius: 5,
          maxBarThickness: 18,
        },
      ],
    }
  }

  return {
    labels: seriHarian.value.map((s) => String(s.hari)),
    datasets: [
      {
        label: 'Pengeluaran',
        data: seriHarian.value.map((s) => s.pengeluaran),
        backgroundColor: chartPalette.value.expense,
        borderRadius: 4,
        maxBarThickness: 12,
      },
    ],
  }
})

const barOptions = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      display: modeBatang.value === 'bulanan',
      position: 'top',
      align: 'end',
      labels: {
        color: chartPalette.value.tick,
        boxWidth: 10,
        boxHeight: 10,
        usePointStyle: true,
        font: { size: 11 },
      },
    },
    tooltip: {
      backgroundColor: chartPalette.value.tooltipBg,
      callbacks: {
        label: (ctx) => ` ${ctx.dataset.label}: ${formatRupiah(Number(ctx.raw) || 0)}`,
      },
    },
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: {
        color: chartPalette.value.tick,
        font: { size: 10 },
        maxRotation: 0,
        autoSkip: true,
        maxTicksLimit: modeBatang.value === 'harian' ? 10 : 6,
      },
    },
    y: {
      beginAtZero: true,
      grid: { color: chartPalette.value.grid },
      ticks: {
        color: chartPalette.value.tick,
        font: { size: 10 },
        maxTicksLimit: 5,
        callback: (val) => formatRupiah(Number(val) || 0, { ringkas: true }),
      },
    },
  },
}))

// 3. Data & Opsi Garis Tren Pengeluaran Bulanan (6-12 bulan)
const trendHasData = computed(() => seriBulananTren.value.some((s) => s.pengeluaran > 0))

const trendData = computed<ChartData<'line'>>(() => ({
  labels: seriBulananTren.value.map((s) => s.label),
  datasets: [
    {
      label: 'Pengeluaran',
      data: seriBulananTren.value.map((s) => s.pengeluaran),
      borderColor: chartPalette.value.expense,
      backgroundColor: chartPalette.value.expenseArea,
      fill: true,
      tension: 0.32,
      pointRadius: 3.5,
      pointHoverRadius: 5,
      pointBackgroundColor: chartPalette.value.expense,
    },
  ],
}))

const trendOptions = computed<ChartOptions<'line'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: chartPalette.value.tooltipBg,
      callbacks: {
        label: (ctx) => ` ${formatRupiah(Number(ctx.raw) || 0)}`,
      },
    },
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: {
        color: chartPalette.value.tick,
        font: { size: 10 },
        maxRotation: 0,
      },
    },
    y: {
      beginAtZero: true,
      grid: { color: chartPalette.value.grid },
      ticks: {
        color: chartPalette.value.tick,
        font: { size: 10 },
        maxTicksLimit: 5,
        callback: (val) => formatRupiah(Number(val) || 0, { ringkas: true }),
      },
    },
  },
}))
</script>

<template>
  <div class="stat-page">
    <h1 class="page-title">Statistik</h1>

    <!-- Pemilih Periode (Mingguan / Bulanan / Tahunan / Kustom) -->
    <div class="period-tabs" role="tablist" aria-label="Pilih periode statistik">
      <button
        v-for="item in [
          { key: 'mingguan', label: 'Mingguan' },
          { key: 'bulanan', label: 'Bulanan' },
          { key: 'tahunan', label: 'Tahunan' },
          { key: 'kustom', label: 'Kustom' },
        ] as const"
        :key="item.key"
        type="button"
        role="tab"
        class="period-btn"
        :class="{ active: periode === item.key }"
        :aria-selected="periode === item.key"
        @click="periode = item.key"
      >
        {{ item.label }}
      </button>
    </div>

    <!-- Navigasi Sebelum/Sesudah atau Input Rentang Kustom -->
    <div v-if="periode !== 'kustom'" class="card nav-bar">
      <button
        type="button"
        class="nav-arrow tap-target"
        aria-label="Periode sebelumnya"
        @click="pindahPeriode(-1)"
      >
        <ChevronLeft :size="20" />
      </button>
      <span class="nav-label">{{ rentang.label }}</span>
      <button
        type="button"
        class="nav-arrow tap-target"
        aria-label="Periode berikutnya"
        @click="pindahPeriode(1)"
      >
        <ChevronRight :size="20" />
      </button>
    </div>

    <div v-else class="card custom-range">
      <div class="range-field">
        <label class="range-label" for="stat-mulai">Dari</label>
        <input id="stat-mulai" v-model="kustomMulai" type="date" class="range-input" />
      </div>
      <div class="range-field">
        <label class="range-label" for="stat-selesai">Sampai</label>
        <input id="stat-selesai" v-model="kustomSelesai" type="date" class="range-input" />
      </div>
    </div>

    <!-- Tab Pengeluaran / Pemasukan -->
    <div class="type-tabs" role="tablist" aria-label="Jenis arus kas">
      <button
        type="button"
        role="tab"
        class="type-btn"
        :class="{ active: tabJenis === 'pengeluaran', expense: tabJenis === 'pengeluaran' }"
        :aria-selected="tabJenis === 'pengeluaran'"
        @click="tabJenis = 'pengeluaran'"
      >
        <span>Pengeluaran</span>
        <strong class="num-tabular">{{ formatRupiah(totalPeriode.pengeluaran) }}</strong>
      </button>

      <button
        type="button"
        role="tab"
        class="type-btn"
        :class="{ active: tabJenis === 'pemasukan', income: tabJenis === 'pemasukan' }"
        :aria-selected="tabJenis === 'pemasukan'"
        @click="tabJenis = 'pemasukan'"
      >
        <span>Pemasukan</span>
        <strong class="num-tabular">{{ formatRupiah(totalPeriode.pemasukan) }}</strong>
      </button>
    </div>

    <!-- 1. Grafik Donat per Kategori Utama + Rincian Subkategori -->
    <section class="card chart-card">
      <div class="card-head">
        <h2 class="section-title">
          {{ tabJenis === 'pengeluaran' ? 'Pengeluaran per Kategori' : 'Pemasukan per Kategori' }}
        </h2>
        <span class="head-sub">{{ rentang.label }}</span>
      </div>

      <div v-if="agregasiDonat.items.length === 0" class="empty-chart">
        Belum ada data {{ tabJenis }} pada periode ini.
      </div>

      <template v-else>
        <div class="donut-layout">
          <div class="donut-wrap">
            <Doughnut :data="doughnutData" :options="doughnutOptions" />
            <div class="donut-center">
              <span class="donut-center-label">Total</span>
              <span class="donut-center-val num-tabular">
                {{ formatRupiah(agregasiDonat.total, { ringkas: true }) }}
              </span>
            </div>
          </div>

          <div class="donut-legend">
            <div
              v-for="item in agregasiDonat.items"
              :key="item.kategoriId"
              class="legend-group"
            >
              <button
                type="button"
                class="legend-row"
                :aria-expanded="kategoriTerbukaId === item.kategoriId"
                @click="toggleKategori(item.kategoriId)"
              >
                <IkonKategori
                  :ikon="kategoriMap.get(item.kategoriId)?.ikon"
                  :warna="item.warna"
                  :ukuran="24"
                />
                <span class="legend-name">{{ item.nama }}</span>
                <span class="legend-pct num-tabular">{{ item.persen }}%</span>
                <span class="legend-amt num-tabular">{{ formatRupiah(item.nominal) }}</span>
                <ChevronUp
                  v-if="kategoriTerbukaId === item.kategoriId"
                  :size="14"
                  class="legend-chev"
                />
                <ChevronDown v-else :size="14" class="legend-chev" />
              </button>

              <!-- Rincian Subkategori saat kategori diketuk -->
              <div v-if="kategoriTerbukaId === item.kategoriId" class="sub-list">
                <div v-for="sub in item.subkategori" :key="sub.kategoriId" class="sub-row">
                  <span class="sub-name">{{ sub.nama }}</span>
                  <span class="sub-val num-tabular">
                    {{ sub.persenDariInduk }}% · {{ formatRupiah(sub.nominal) }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </section>

    <!-- 2. Grafik Batang (Toggle Bulanan / Harian) -->
    <section class="card chart-card">
      <div class="card-head">
        <div>
          <h2 class="section-title">
            {{ modeBatang === 'bulanan' ? 'Pemasukan vs Pengeluaran' : 'Pengeluaran Harian' }}
          </h2>
          <span class="head-sub">
            {{
              modeBatang === 'bulanan'
                ? `6 bulan terakhir s.d. ${formatBulanTahun(bulanAcuan)}`
                : formatBulanTahun(bulanAcuan)
            }}
          </span>
        </div>

        <div class="mini-toggle" role="tablist" aria-label="Mode grafik batang">
          <button
            type="button"
            role="tab"
            class="mini-toggle-btn"
            :class="{ active: modeBatang === 'bulanan' }"
            @click="modeBatang = 'bulanan'"
          >
            Bulanan
          </button>
          <button
            type="button"
            role="tab"
            class="mini-toggle-btn"
            :class="{ active: modeBatang === 'harian' }"
            @click="modeBatang = 'harian'"
          >
            Harian
          </button>
        </div>
      </div>

      <div v-if="!barHasData" class="empty-chart">Belum ada transaksi untuk grafik ini.</div>
      <div v-else class="canvas-box">
        <Bar :data="barData" :options="barOptions" />
      </div>
    </section>

    <!-- 3. Garis Tren Pengeluaran Bulanan (6-12 bulan) -->
    <section class="card chart-card">
      <div class="card-head">
        <div>
          <h2 class="section-title">Tren Pengeluaran Bulanan</h2>
          <span class="head-sub">{{ jumlahBulanTren }} bulan terakhir</span>
        </div>

        <div class="mini-toggle" role="tablist" aria-label="Rentang bulan tren">
          <button
            type="button"
            role="tab"
            class="mini-toggle-btn"
            :class="{ active: jumlahBulanTren === 6 }"
            @click="jumlahBulanTren = 6"
          >
            6 Bln
          </button>
          <button
            type="button"
            role="tab"
            class="mini-toggle-btn"
            :class="{ active: jumlahBulanTren === 12 }"
            @click="jumlahBulanTren = 12"
          >
            12 Bln
          </button>
        </div>
      </div>

      <div v-if="!trendHasData" class="empty-chart">Belum ada data pengeluaran untuk tren.</div>
      <div v-else class="canvas-box">
        <Line :data="trendData" :options="trendOptions" />
      </div>
    </section>

    <!-- 4. Heatmap Pengeluaran Harian (CSS Grid ringan) -->
    <HeatmapHarian :bulan-iso="bulanAcuan" :data-harian="seriHarian" />

    <!-- 5. Kartu Selisih dengan Bulan Lalu (Total & Per Kategori Utama) -->
    <section class="card chart-card">
      <div class="card-head">
        <div>
          <h2 class="section-title">
            Perbandingan vs {{ formatBulanTahun(perbandingan.bulanLalu) }}
          </h2>
          <span class="head-sub">
            {{ tabJenis === 'pengeluaran' ? 'Pengeluaran' : 'Pemasukan' }}
            {{ formatBulanTahun(perbandingan.bulanIni) }}
          </span>
        </div>
      </div>

      <div class="mom-total-box">
        <div class="mom-total-left">
          <span class="mom-caption">Selisih Total</span>
          <strong
            class="mom-diff-val num-tabular"
            :class="{
              'diff-bad':
                (tabJenis === 'pengeluaran' && perbandingan.total.selisihRupiah > 0) ||
                (tabJenis === 'pemasukan' && perbandingan.total.selisihRupiah < 0),
              'diff-good':
                (tabJenis === 'pengeluaran' && perbandingan.total.selisihRupiah < 0) ||
                (tabJenis === 'pemasukan' && perbandingan.total.selisihRupiah > 0),
            }"
          >
            {{ formatRupiah(perbandingan.total.selisihRupiah, { tampilkanTanda: true }) }}
          </strong>
        </div>

        <div class="mom-total-right">
          <span class="mom-pct-pill num-tabular">
            {{ formatPersenSelisih(perbandingan.total.selisihPersen) }}
          </span>
          <span class="mom-prev num-tabular">
            Lalu: {{ formatRupiah(perbandingan.total.bulanLalu) }}
          </span>
        </div>
      </div>

      <div v-if="perbandingan.perKategori.length === 0" class="empty-chart">
        Belum ada data perbandingan kategori pada dua bulan ini.
      </div>

      <div v-else class="mom-list">
        <div v-for="item in perbandingan.perKategori" :key="item.kategoriId" class="mom-row">
          <div class="mom-cat">
            <IkonKategori
              :ikon="kategoriMap.get(item.kategoriId)?.ikon"
              :warna="item.warna"
              :ukuran="30"
            />
            <div class="mom-cat-text">
              <span class="mom-cat-name">{{ item.nama }}</span>
              <span class="mom-cat-sub num-tabular">
                {{ formatRupiah(item.selisih.bulanIni) }} vs
                {{ formatRupiah(item.selisih.bulanLalu) }}
              </span>
            </div>
          </div>

          <div class="mom-cat-diff num-tabular">
            <span
              class="mom-cat-rp"
              :class="{
                'diff-bad':
                  (tabJenis === 'pengeluaran' && item.selisih.selisihRupiah > 0) ||
                  (tabJenis === 'pemasukan' && item.selisih.selisihRupiah < 0),
                'diff-good':
                  (tabJenis === 'pengeluaran' && item.selisih.selisihRupiah < 0) ||
                  (tabJenis === 'pemasukan' && item.selisih.selisihRupiah > 0),
              }"
            >
              {{ formatRupiah(item.selisih.selisihRupiah, { tampilkanTanda: true }) }}
            </span>
            <span class="mom-cat-pct">
              {{ formatPersenSelisih(item.selisih.selisihPersen) }}
            </span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.stat-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

/* Layar lebar: kartu grafik berdampingan, bagian kontrol tetap selebar penuh */
@media (min-width: 1100px) {
  .stat-page {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
  }

  .stat-page > :not(.chart-card) {
    grid-column: 1 / -1;
  }
}

.period-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  background: var(--bg-subtle);
  padding: 4px;
  border-radius: var(--radius-control);
  min-width: 0;
}

.period-btn {
  min-height: 36px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 0 4px;
}

.period-btn.active {
  background: var(--bg-surface);
  color: var(--text-primary);
  box-shadow: var(--shadow-card);
}

.nav-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
}

.nav-arrow {
  border-radius: 10px;
  color: var(--text-secondary);
}

.nav-arrow:hover {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.nav-label {
  font-size: 14px;
  font-weight: 700;
  text-align: center;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.custom-range {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  padding: 12px;
}

.range-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.range-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary);
}

.range-input {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  min-height: 40px;
  padding: 6px 8px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 13px;
}

.type-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}

.type-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 10px 12px;
  border-radius: var(--radius-control);
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  min-width: 0;
}

.type-btn strong {
  font-size: 15px;
  font-weight: 800;
  color: var(--text-primary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.type-btn.active.expense {
  border-color: var(--danger);
  background: var(--danger-soft);
}

.type-btn.active.expense strong {
  color: var(--danger-text);
}

.type-btn.active.income {
  border-color: var(--accent-primary);
  background: var(--accent-primary-soft);
}

.type-btn.active.income strong {
  color: var(--accent-primary-text);
}

.chart-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 800;
}

.head-sub {
  font-size: 12px;
  color: var(--text-secondary);
}

.empty-chart {
  text-align: center;
  padding: 20px 8px;
  font-size: 13px;
  color: var(--text-secondary);
}

/* Donat + daftar di sampingnya (responsif aman di 360 px) */
.donut-layout {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
  min-width: 0;
}

.donut-wrap {
  position: relative;
  width: 112px;
  height: 112px;
  flex-shrink: 0;
}

.donut-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  padding: 8px;
  text-align: center;
}

.donut-center-label {
  font-size: 10px;
  color: var(--text-secondary);
  font-weight: 600;
}

.donut-center-val {
  font-size: 12px;
  font-weight: 800;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.donut-legend {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.legend-group {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.legend-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 4px 6px;
  border-radius: 8px;
  font-size: 12px;
  text-align: left;
  min-width: 0;
}

.legend-row:hover {
  background: var(--bg-subtle);
}

.legend-name {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.legend-pct {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary);
  flex-shrink: 0;
}

.legend-amt {
  font-weight: 700;
  flex-shrink: 0;
  font-size: 12px;
}

.legend-chev {
  color: var(--text-secondary);
  flex-shrink: 0;
}

.sub-list {
  margin: 2px 0 6px 14px;
  padding: 6px 8px;
  border-left: 2px solid var(--border-subtle);
  animation: muncul-naik 0.2s ease-out;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.sub-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  min-width: 0;
}

.sub-name {
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.sub-val {
  font-weight: 600;
  flex-shrink: 0;
}

.mini-toggle {
  display: inline-flex;
  background: var(--bg-subtle);
  padding: 3px;
  border-radius: 9px;
  gap: 2px;
  flex-shrink: 0;
}

.mini-toggle-btn {
  min-height: 28px;
  padding: 0 9px;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary);
}

.mini-toggle-btn.active {
  background: var(--bg-surface);
  color: var(--text-primary);
  box-shadow: var(--shadow-card);
}

.canvas-box {
  position: relative;
  width: 100%;
  height: 210px;
  min-width: 0;
}

/* Perbandingan Bulan Lalu */
.mom-total-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px;
  border-radius: var(--radius-control);
  background: var(--bg-subtle);
  min-width: 0;
}

.mom-total-left {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.mom-caption {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary);
}

.mom-diff-val {
  font-size: 18px;
  font-weight: 800;
  overflow-wrap: anywhere;
}

.mom-total-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  flex-shrink: 0;
}

.mom-pct-pill {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--bg-surface);
  font-size: 12px;
  font-weight: 700;
}

.mom-prev {
  font-size: 11px;
  color: var(--text-secondary);
}

.mom-list {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.mom-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid var(--border-subtle);
  min-width: 0;
}

.mom-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.mom-cat {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.mom-cat-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.mom-cat-name {
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mom-cat-sub {
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mom-cat-diff {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  flex-shrink: 0;
}

.mom-cat-rp {
  font-size: 13px;
  font-weight: 700;
}

.mom-cat-pct {
  font-size: 11px;
  color: var(--text-secondary);
}

.diff-bad {
  color: var(--danger);
}

.diff-good {
  color: var(--accent-primary-text);
}

@media (max-width: 374px) {
  .donut-layout {
    grid-template-columns: 1fr;
    justify-items: center;
  }

  .donut-wrap {
    width: 140px;
    height: 140px;
  }

  .donut-legend {
    width: 100%;
  }
}
</style>
