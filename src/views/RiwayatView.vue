<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { useTransaksiSheet } from '@/composables/useTransaksiSheet'
import { formatRupiah, formatTanggalPendek } from '@/utils/format'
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

const dompetMap = computed(() => new Map(daftarDompet.value.map((d) => [d.id, d])))
const kategoriMap = computed(() => new Map(daftarKategori.value.map((k) => [k.id, k])))

const kelompokHarian = computed(() => {
  const urut = [...transaksiAktif.value].sort((a, b) => {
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

function judulTransaksi(trx: Transaksi): string {
  if (trx.jenis === 'transfer') {
    const asal = dompetMap.value.get(trx.dompetId)?.nama ?? 'Dompet'
    const tujuan = dompetMap.value.get(trx.dompetTujuanId ?? '')?.nama ?? 'Dompet'
    return `${asal} → ${tujuan}`
  }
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
    <h1 class="page-title">Riwayat Transaksi</h1>

    <div v-if="kelompokHarian.length === 0" class="card empty-card">
      <p class="muted" style="margin: 0; font-size: 13px">
        Belum ada transaksi tercatat. Ketuk tombol <strong>+</strong> untuk menambah transaksi pertama.
      </p>
    </div>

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
            <span
              class="trx-icon"
              :class="{
                'trx-icon-in': trx.jenis === 'pemasukan',
                'trx-icon-out': trx.jenis === 'pengeluaran',
                'trx-icon-trf': trx.jenis === 'transfer',
              }"
            >
              <ArrowDownLeft v-if="trx.jenis === 'pemasukan'" :size="16" />
              <ArrowUpRight v-else-if="trx.jenis === 'pengeluaran'" :size="16" />
              <ArrowLeftRight v-else :size="16" />
            </span>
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
                  : formatRupiah(trx.nominal)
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

.trx-icon-in {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.trx-icon-out {
  background: var(--danger-soft);
  color: var(--danger-text);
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
</style>
