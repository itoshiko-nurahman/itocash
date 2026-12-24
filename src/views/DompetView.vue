<script setup lang="ts">
import { computed, ref } from 'vue'
import { Pencil, Plus } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import DompetFormModal from '@/components/DompetFormModal.vue'
import { hitungSaldoDompet } from '@/services/dompetService'
import { formatRupiah } from '@/utils/format'
import type { Dompet, PembayaranUtang, Transaksi, Utang } from '@/types/models'

const { data: daftarDompet } = useLiveQuery<Dompet[]>(
  () => db.dompet.filter((d) => d.deletedAt === null).sortBy('urutan'),
  [],
)

const { data: transaksiAktif } = useLiveQuery<Transaksi[]>(
  () => db.transaksi.filter((t) => t.deletedAt === null).toArray(),
  [],
)

const { data: utangAktif } = useLiveQuery<Utang[]>(
  () => db.utang.filter((u) => u.deletedAt === null).toArray(),
  [],
)

const { data: pembayaranUtangAktif } = useLiveQuery<PembayaranUtang[]>(
  () => db.pembayaranUtang.filter((p) => p.deletedAt === null).toArray(),
  [],
)

const dompetDenganSaldo = computed(() =>
  daftarDompet.value.map((d) => ({
    dompet: d,
    saldo: hitungSaldoDompet(d, transaksiAktif.value, utangAktif.value, pembayaranUtangAktif.value),
  })),
)

const totalSaldo = computed(() =>
  dompetDenganSaldo.value.reduce((acc, item) => acc + item.saldo, 0),
)

const modalTerbuka = ref(false)
const dompetDiedit = ref<Dompet | null>(null)

const saldoDiedit = computed(
  () => dompetDenganSaldo.value.find((i) => i.dompet.id === dompetDiedit.value?.id)?.saldo ?? 0,
)

function bukaTambahDompet() {
  dompetDiedit.value = null
  modalTerbuka.value = true
}

function bukaUbahDompet(dompet: Dompet) {
  dompetDiedit.value = dompet
  modalTerbuka.value = true
}

function labelJenis(jenis: Dompet['jenis']): string {
  if (jenis === 'tunai') return 'Tunai'
  if (jenis === 'bank') return 'Bank'
  if (jenis === 'ewallet') return 'E-Wallet'
  return 'Lainnya'
}
</script>

<template>
  <div class="dompet-page">
    <div class="page-head">
      <h1 class="page-title">Dompet</h1>
      <button type="button" class="add-btn tap-target" @click="bukaTambahDompet">
        <Plus :size="17" />
        <span>Tambah</span>
      </button>
    </div>

    <section class="card total-card">
      <span class="total-label">Total Saldo Semua Dompet</span>
      <div class="total-value num-tabular">{{ formatRupiah(totalSaldo) }}</div>
    </section>

    <section class="card wallet-list">
      <div
        v-for="item in dompetDenganSaldo"
        :key="item.dompet.id"
        class="wallet-row"
        @click="bukaUbahDompet(item.dompet)"
      >
        <div class="wallet-left">
          <span class="wallet-swatch" :style="{ backgroundColor: item.dompet.warna }"></span>
          <div class="wallet-meta">
            <div class="wallet-name-line">
              <span class="wallet-name">{{ item.dompet.nama }}</span>
              <span v-if="item.dompet.permanen" class="badge">Permanen</span>
            </div>
            <div class="wallet-sub num-tabular">
              {{ labelJenis(item.dompet.jenis) }} · Awal {{ formatRupiah(item.dompet.saldoAwal) }}
            </div>
          </div>
        </div>

        <div class="wallet-right">
          <span class="wallet-balance num-tabular">{{ formatRupiah(item.saldo) }}</span>
          <button
            type="button"
            class="edit-btn tap-target"
            :aria-label="`Ubah dompet ${item.dompet.nama}`"
            @click.stop="bukaUbahDompet(item.dompet)"
          >
            <Pencil :size="16" />
          </button>
        </div>
      </div>
    </section>

    <DompetFormModal
      :open="modalTerbuka"
      :dompet="dompetDiedit"
      :saldo="saldoDiedit"
      @close="modalTerbuka = false"
    />
  </div>
</template>

<style scoped>
.dompet-page {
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
}

.add-btn {
  padding: 0 14px;
  border-radius: var(--radius-pill);
  background: var(--accent-primary);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  gap: 6px;
}

.add-btn:hover {
  background: var(--accent-primary-hover);
}

.total-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.total-label {
  font-size: 13px;
  color: var(--text-secondary);
  font-weight: 600;
}

.total-value {
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.wallet-list {
  padding: 4px 12px;
  display: flex;
  flex-direction: column;
}

.wallet-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 60px;
  min-width: 0;
  padding: 8px 0;
  border-bottom: 1px solid var(--border-subtle);
  cursor: pointer;
}

.wallet-row:last-child {
  border-bottom: none;
}

.wallet-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.wallet-swatch {
  width: 10px;
  height: 36px;
  border-radius: 6px;
  flex-shrink: 0;
}

.wallet-meta {
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.wallet-name-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.wallet-name {
  font-weight: 700;
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.badge {
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  font-weight: 700;
  flex-shrink: 0;
}

.wallet-sub {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wallet-right {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.wallet-balance {
  font-weight: 700;
  font-size: 14px;
}

.edit-btn {
  color: var(--text-secondary);
  border-radius: 10px;
}

.edit-btn:hover {
  background: var(--bg-subtle);
  color: var(--text-primary);
}
</style>
