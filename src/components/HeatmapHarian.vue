<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { TitikHarian } from '@/services/statistikService'
import { formatBulanTahun, formatRupiah, formatTanggalPendek } from '@/utils/format'

const props = defineProps<{
  bulanIso: string
  dataHarian: TitikHarian[]
}>()

const HARI_LABEL = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

const tanggalTerpilih = ref<string | null>(null)

watch(
  () => props.bulanIso,
  () => {
    tanggalTerpilih.value = null
  },
)

/** Jumlah sel kosong sebelum tanggal 1 (Senin = 0, Minggu = 6) */
const offsetAwal = computed(() => {
  const [y, m] = props.bulanIso.split('-').map(Number)
  if (!y || !m) return 0
  const hariPertama = new Date(y, m - 1, 1).getDay()
  return hariPertama === 0 ? 6 : hariPertama - 1
})

const maksHarian = computed(() =>
  props.dataHarian.reduce((max, d) => (d.pengeluaran > max ? d.pengeluaran : max), 0),
)

const totalBulan = computed(() =>
  props.dataHarian.reduce((sum, d) => sum + d.pengeluaran, 0),
)

const selTerpilih = computed(() =>
  props.dataHarian.find((d) => d.tanggal === tanggalTerpilih.value) ?? null,
)

function levelIntensitas(nominal: number): number {
  if (nominal <= 0 || maksHarian.value <= 0) return 0
  const rasio = nominal / maksHarian.value
  if (rasio <= 0.25) return 1
  if (rasio <= 0.5) return 2
  if (rasio <= 0.75) return 3
  return 4
}
</script>

<template>
  <section class="card heatmap-card">
    <div class="hm-head">
      <div>
        <h2 class="section-title">Heatmap Pengeluaran Harian</h2>
        <span class="hm-sub">{{ formatBulanTahun(bulanIso) }}</span>
      </div>
      <span class="hm-total num-tabular">{{ formatRupiah(totalBulan) }}</span>
    </div>

    <div v-if="totalBulan === 0" class="hm-empty">
      Belum ada pengeluaran di bulan {{ formatBulanTahun(bulanIso) }}.
    </div>

    <template v-else>
      <div class="hm-grid hm-weekdays" aria-hidden="true">
        <span v-for="h in HARI_LABEL" :key="h" class="hm-weekday">{{ h }}</span>
      </div>

      <div
        class="hm-grid"
        role="grid"
        :aria-label="`Heatmap pengeluaran ${formatBulanTahun(bulanIso)}`"
      >
        <span v-for="n in offsetAwal" :key="`pad-${n}`" class="hm-pad" aria-hidden="true"></span>

        <button
          v-for="item in dataHarian"
          :key="item.tanggal"
          type="button"
          class="hm-cell num-tabular"
          :class="[
            `lvl-${levelIntensitas(item.pengeluaran)}`,
            { selected: tanggalTerpilih === item.tanggal },
          ]"
          :aria-label="`${formatTanggalPendek(item.tanggal)}: ${formatRupiah(item.pengeluaran)}`"
          :title="`${formatTanggalPendek(item.tanggal)}: ${formatRupiah(item.pengeluaran)}`"
          @click="tanggalTerpilih = tanggalTerpilih === item.tanggal ? null : item.tanggal"
        >
          {{ item.hari }}
        </button>
      </div>

      <div class="hm-foot">
        <div v-if="selTerpilih" class="hm-detail num-tabular">
          <strong>{{ formatTanggalPendek(selTerpilih.tanggal) }}:</strong>
          <span>{{ formatRupiah(selTerpilih.pengeluaran) }}</span>
        </div>
        <span v-else class="hm-hint">Ketuk tanggal untuk melihat nominal</span>

        <div class="hm-legend" aria-label="Skala intensitas pengeluaran">
          <span>Rendah</span>
          <span class="lg-box lvl-0"></span>
          <span class="lg-box lvl-1"></span>
          <span class="lg-box lvl-2"></span>
          <span class="lg-box lvl-3"></span>
          <span class="lg-box lvl-4"></span>
          <span>Tinggi</span>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.heatmap-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.hm-head {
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

.hm-sub {
  font-size: 12px;
  color: var(--text-secondary);
}

.hm-total {
  font-size: 13px;
  font-weight: 700;
  color: var(--danger);
  flex-shrink: 0;
}

.hm-empty {
  text-align: center;
  padding: 18px 8px;
  font-size: 13px;
  color: var(--text-secondary);
}

.hm-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 5px;
  min-width: 0;
}

.hm-weekdays {
  margin-bottom: -4px;
}

.hm-weekday {
  text-align: center;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}

.hm-pad {
  aspect-ratio: 1 / 1;
}

.hm-cell {
  aspect-ratio: 1 / 1;
  min-width: 0;
  width: 100%;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1.5px solid transparent;
  transition: transform 0.12s ease, border-color 0.12s ease;
}

.hm-cell.selected {
  border-color: var(--text-primary);
  transform: scale(1.05);
}

.lvl-0 {
  background: var(--bg-subtle);
  color: var(--text-secondary);
}

.lvl-1 {
  background: rgba(242, 92, 92, 0.2);
  color: var(--text-primary);
}

.lvl-2 {
  background: rgba(242, 92, 92, 0.42);
  color: var(--text-primary);
}

.lvl-3 {
  background: rgba(242, 92, 92, 0.72);
  color: #ffffff;
}

.lvl-4 {
  background: var(--danger);
  color: #ffffff;
}

.hm-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 11px;
  color: var(--text-secondary);
}

.hm-detail {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-primary);
  font-size: 12px;
}

.hm-hint {
  font-size: 11px;
}

.hm-legend {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

.lg-box {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  display: inline-block;
}
</style>
