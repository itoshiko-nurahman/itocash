<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronLeft, ChevronRight, Pencil, PiggyBank, X } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import {
  geserBulan,
  hitungRingkasanAnggaranBulan,
  KATEGORI_TOTAL_ANGGARAN_ID,
  simpanAnggaran,
  type StatusAnggaran,
} from '@/services/anggaranService'
import { formatBulanTahun, formatRupiah, getCurrentMonthIso } from '@/utils/format'
import type { Anggaran, Kategori, Transaksi } from '@/types/models'

const bulanAktif = ref(getCurrentMonthIso())

const { data: daftarAnggaran } = useLiveQuery<Anggaran[]>(
  () => db.anggaran.filter((a) => a.deletedAt === null).toArray(),
  [],
)

const { data: daftarKategori } = useLiveQuery<Kategori[]>(
  () => db.kategori.filter((k) => k.deletedAt === null).toArray(),
  [],
)

const { data: daftarTransaksi } = useLiveQuery<Transaksi[]>(
  () => db.transaksi.filter((t) => t.deletedAt === null).toArray(),
  [],
)

const ringkasan = computed(() =>
  hitungRingkasanAnggaranBulan({
    bulan: bulanAktif.value,
    anggaranAktif: daftarAnggaran.value,
    kategoriAktif: daftarKategori.value,
    transaksiAktif: daftarTransaksi.value,
  }),
)

// Parameter cincin progres SVG
const RADIUS = 38
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
const dashOffset = computed(() => {
  const clamped = Math.min(100, Math.max(0, ringkasan.value.persenTotal))
  return CIRCUMFERENCE * (1 - clamped / 100)
})

function labelStatus(status: StatusAnggaran): string {
  if (status === 'melebihi') return 'Melebihi'
  if (status === 'hati-hati') return 'Hati-hati'
  return 'Normal'
}

function warnaStatus(status: StatusAnggaran): string {
  if (status === 'melebihi') return 'var(--danger)'
  if (status === 'hati-hati') return 'var(--warning)'
  return 'var(--accent-primary)'
}

// Modal atur batas anggaran (kategori atau total)
const modalOpen = ref(false)
const editTargetId = ref('')
const editTargetNama = ref('')
// type="number" membuat Vue mengubah isi v-model jadi number, jadi ref bertipe string | number
const formBatas = ref<string | number>('')
const errorPesan = ref('')

function bukaModalBatas(kategoriId: string, nama: string, batasSaatIni: number) {
  editTargetId.value = kategoriId
  editTargetNama.value = nama
  formBatas.value = batasSaatIni > 0 ? String(batasSaatIni) : ''
  errorPesan.value = ''
  modalOpen.value = true
}

async function handleSimpanBatas() {
  errorPesan.value = ''
  const teksBatas = String(formBatas.value)
  const angka = teksBatas.trim() ? Number(teksBatas.replace(/[^\d]/g, '')) : 0
  if (!Number.isFinite(angka) || angka < 0) {
    errorPesan.value = 'Masukkan nominal yang valid.'
    return
  }

  try {
    await simpanAnggaran({
      kategoriId: editTargetId.value,
      bulan: bulanAktif.value,
      batas: angka,
    })
    modalOpen.value = false
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal menyimpan anggaran.'
  }
}
</script>

<template>
  <div class="anggaran-page">
    <div class="page-head">
      <h1 class="page-title">Anggaran</h1>
      <RouterLink to="/target-tabungan" class="pill pill-info saving-link">
        <PiggyBank :size="15" />
        <span>Target Tabungan</span>
      </RouterLink>
    </div>

    <!-- Navigasi Bulan Sebelum / Sesudah -->
    <div class="month-bar card">
      <button
        type="button"
        class="month-btn tap-target"
        aria-label="Bulan sebelumnya"
        @click="bulanAktif = geserBulan(bulanAktif, -1)"
      >
        <ChevronLeft :size="20" />
      </button>
      <span class="month-label">{{ formatBulanTahun(bulanAktif) }}</span>
      <button
        type="button"
        class="month-btn tap-target"
        aria-label="Bulan berikutnya"
        @click="bulanAktif = geserBulan(bulanAktif, 1)"
      >
        <ChevronRight :size="20" />
      </button>
    </div>

    <!-- Kartu Ringkasan Total + Cincin Progres + Sisa Aman/Hari -->
    <section class="card summary-card">
      <div class="summary-top">
        <div class="ring-wrap" aria-label="Cincin progres anggaran total">
          <svg class="ring-svg" viewBox="0 0 92 92">
            <circle class="ring-bg" cx="46" cy="46" :r="RADIUS" />
            <circle
              class="ring-fg"
              cx="46"
              cy="46"
              :r="RADIUS"
              :stroke="warnaStatus(ringkasan.statusTotal)"
              :stroke-dasharray="CIRCUMFERENCE"
              :stroke-dashoffset="dashOffset"
            />
          </svg>
          <span class="ring-text num-tabular">{{ ringkasan.persenTotal }}%</span>
        </div>

        <div class="summary-meta">
          <div class="summary-title-row">
            <span class="summary-label">Anggaran Total</span>
            <span
              v-if="ringkasan.batasTotal > 0"
              class="status-pill"
              :class="`status-${ringkasan.statusTotal}`"
            >
              {{ labelStatus(ringkasan.statusTotal) }}
            </span>
          </div>

          <div class="summary-spent num-tabular">{{ formatRupiah(ringkasan.terpakaiTotal) }}</div>
          <div class="summary-limit num-tabular">
            dari {{ ringkasan.batasTotal > 0 ? formatRupiah(ringkasan.batasTotal) : 'Belum diatur' }}
          </div>

          <button
            type="button"
            class="edit-total-btn"
            @click="
              bukaModalBatas(
                KATEGORI_TOTAL_ANGGARAN_ID,
                'Batas Total Bulanan',
                ringkasan.batasTotalManual ? ringkasan.batasTotal : 0,
              )
            "
          >
            <Pencil :size="13" />
            <span>{{ ringkasan.batasTotalManual ? 'Ubah Batas Total' : 'Atur Batas Total' }}</span>
          </button>
        </div>
      </div>

      <!-- Sisa Aman Per Hari -->
      <div class="safe-strip" :class="{ over: ringkasan.melebihiAnggaran }">
        <span class="safe-label">Sisa aman per hari</span>
        <strong v-if="ringkasan.melebihiAnggaran" class="safe-value text-danger">
          Melebihi anggaran
        </strong>
        <strong v-else-if="ringkasan.batasTotal === 0" class="safe-value muted">
          Atur batas anggaran dulu
        </strong>
        <strong v-else class="safe-value num-tabular">
          {{ formatRupiah(ringkasan.sisaAmanPerHari ?? 0) }}/hari
          <span class="safe-days">({{ ringkasan.sisaHari }} hari)</span>
        </strong>
      </div>
    </section>

    <!-- Daftar Progres Per Kategori Utama -->
    <section class="cat-list">
      <h2 class="section-label">Anggaran per Kategori Utama</h2>

      <div
        v-for="item in ringkasan.daftarKategori"
        :key="item.kategori.id"
        class="card cat-card"
        @click="bukaModalBatas(item.kategori.id, item.kategori.nama, item.batas)"
      >
        <div class="cat-top">
          <div class="cat-left">
            <span class="cat-dot" :style="{ backgroundColor: item.kategori.warna }"></span>
            <span class="cat-name">{{ item.kategori.nama }}</span>
          </div>

          <div class="cat-right">
            <span
              v-if="item.batas > 0"
              class="status-pill"
              :class="`status-${item.status}`"
            >
              {{ labelStatus(item.status) }}
            </span>
            <span v-else class="set-hint">Atur batas</span>
          </div>
        </div>

        <div class="cat-numbers num-tabular">
          <span>
            <strong>{{ formatRupiah(item.terpakai) }}</strong>
            <span class="muted">
              / {{ item.batas > 0 ? formatRupiah(item.batas) : 'Rp 0' }}
            </span>
          </span>
          <span v-if="item.batas > 0" class="cat-pct">{{ item.persen }}%</span>
        </div>

        <div class="bar-track">
          <div
            class="bar-fill"
            :style="{
              width: `${Math.min(100, item.persen)}%`,
              backgroundColor: item.batas > 0 ? warnaStatus(item.status) : 'var(--border-subtle)',
            }"
          ></div>
        </div>
      </div>
    </section>

    <!-- Modal Atur Batas Anggaran -->
    <Teleport to="body">
      <div v-if="modalOpen" class="modal-backdrop" @click.self="modalOpen = false">
        <div class="modal-panel" role="dialog" aria-modal="true" aria-label="Atur Batas Anggaran">
          <div class="modal-head">
            <h2 class="modal-title">{{ editTargetNama }}</h2>
            <button
              type="button"
              class="month-btn tap-target"
              aria-label="Tutup"
              @click="modalOpen = false"
            >
              <X :size="20" />
            </button>
          </div>

          <form class="modal-body" @submit.prevent="handleSimpanBatas">
            <div class="field-group">
              <label class="field-label" for="ang-batas">
                Batas Bulan {{ formatBulanTahun(bulanAktif) }} (Rp)
              </label>
              <input
                id="ang-batas"
                v-model="formBatas"
                type="number"
                inputmode="numeric"
                min="0"
                step="1"
                placeholder="Kosongkan atau 0 untuk menghapus batas"
                class="input-ctrl num-tabular"
              />
              <span class="field-hint">
                Pengeluaran dari semua subkategori di bawah kategori ini dihitung otomatis.
              </span>
            </div>

            <p v-if="errorPesan" class="error-msg" role="alert">{{ errorPesan }}</p>

            <button type="submit" class="btn-primary tap-target">Simpan Batas</button>
          </form>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.anggaran-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.saving-link {
  flex-shrink: 0;
}

.month-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
}

.month-btn {
  border-radius: 10px;
  color: var(--text-secondary);
}

.month-btn:hover {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.month-label {
  font-size: 14px;
  font-weight: 700;
}

.summary-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.summary-top {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.ring-wrap {
  position: relative;
  width: 88px;
  height: 88px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ring-svg {
  width: 88px;
  height: 88px;
  transform: rotate(-90deg);
}

.ring-bg {
  fill: none;
  stroke: var(--bg-subtle);
  stroke-width: 8;
}

.ring-fg {
  fill: none;
  stroke-width: 8;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.25s ease;
}

.ring-text {
  position: absolute;
  font-size: 15px;
  font-weight: 800;
}

.summary-meta {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.summary-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.summary-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
}

.summary-spent {
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.summary-limit {
  font-size: 12px;
  color: var(--text-secondary);
}

.edit-total-btn {
  margin-top: 4px;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: var(--radius-pill);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 600;
}

.safe-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--radius-control);
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  font-size: 13px;
  flex-wrap: wrap;
}

.safe-strip.over {
  background: var(--danger-soft);
  color: var(--danger-text);
}

.safe-label {
  font-weight: 600;
}

.safe-value {
  font-weight: 800;
}

.safe-days {
  font-weight: 600;
  font-size: 12px;
}

.text-danger {
  color: var(--danger-text);
}

.status-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  flex-shrink: 0;
}

.status-normal {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.status-hati-hati {
  background: var(--warning-soft);
  color: var(--warning-text);
}

.status-melebihi {
  background: var(--danger-soft);
  color: var(--danger-text);
}

.cat-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

@media (min-width: 1100px) {
  .cat-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .cat-list > .section-label {
    grid-column: 1 / -1;
  }
}

.cat-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  cursor: pointer;
}

.cat-card:hover {
  border-color: var(--accent-primary);
}

.cat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.cat-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.cat-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.cat-name {
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.set-hint {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent-primary-text);
}

.cat-numbers {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}

.cat-pct {
  font-weight: 700;
  color: var(--text-secondary);
}

.bar-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: var(--bg-subtle);
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.25s ease;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.52);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  z-index: 80;
}

.modal-panel {
  width: 100%;
  max-width: var(--container-max);
  background: var(--bg-surface);
  border-radius: 20px 20px 0 0;
  border-top: 1px solid var(--border-subtle);
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 8px;
}

.modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
}

.modal-body {
  padding: 4px 16px calc(16px + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
}

.field-hint {
  font-size: 11px;
  color: var(--text-secondary);
}

.input-ctrl {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  min-height: 44px;
  padding: 8px 10px;
  border-radius: var(--radius-control);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 14px;
}

.error-msg {
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--radius-control);
  background: var(--danger-soft);
  color: var(--danger-text);
  font-size: 13px;
  font-weight: 600;
}

.btn-primary {
  width: 100%;
  border-radius: var(--radius-control);
  background: var(--accent-primary);
  color: #ffffff;
  font-weight: 700;
  font-size: 14px;
  padding: 0 16px;
}

@media (min-width: 640px) {
  .modal-backdrop {
    align-items: center;
    padding: 16px;
  }

  .modal-panel {
    border-radius: 20px;
    border: 1px solid var(--border-subtle);
  }
}
</style>
