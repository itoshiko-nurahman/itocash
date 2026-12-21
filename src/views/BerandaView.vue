<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDownLeft, ArrowUpRight, ChevronRight, PiggyBank, Wallet } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { formatBulanTahun, formatRupiah, getCurrentMonthIso } from '@/utils/format'
import type { Dompet, Kategori } from '@/types/models'

const bulanIni = getCurrentMonthIso()

const { data: daftarDompet } = useLiveQuery<Dompet[]>(
  () => db.dompet.filter((d) => d.deletedAt === null).sortBy('urutan'),
  [],
)

const { data: daftarKategori } = useLiveQuery<Kategori[]>(
  () => db.kategori.filter((k) => k.deletedAt === null).toArray(),
  [],
)

const totalSaldo = computed(() =>
  daftarDompet.value.reduce((acc, item) => acc + item.saldoAwal, 0),
)
</script>

<template>
  <div class="beranda">
    <!-- Kartu Utama: Total Saldo + Pil Pemasukan & Pengeluaran + Selisih Bulan Lalu -->
    <section class="card hero-card">
      <div class="hero-top">
        <span class="hero-label">Total Saldo</span>
        <span class="hero-month">{{ formatBulanTahun(bulanIni) }}</span>
      </div>

      <div class="hero-balance num-tabular">{{ formatRupiah(totalSaldo) }}</div>

      <div class="cashflow-pills">
        <div class="pill pill-income num-tabular">
          <ArrowDownLeft :size="15" />
          <span>{{ formatRupiah(0) }}</span>
        </div>
        <div class="pill pill-expense num-tabular">
          <ArrowUpRight :size="15" />
          <span>{{ formatRupiah(0) }}</span>
        </div>
      </div>

      <p class="hero-diff num-tabular">
        Selisih pengeluaran vs bulan lalu: <strong>{{ formatRupiah(0) }}</strong>
      </p>
    </section>

    <!-- Akses 1 Ketukan: Dompet & Target Tabungan -->
    <section class="quick-grid" aria-label="Akses cepat">
      <RouterLink to="/dompet" class="card quick-tile">
        <div class="tile-icon tile-icon-wallet">
          <Wallet :size="20" />
        </div>
        <div class="tile-body">
          <span class="tile-title">Dompet</span>
          <span class="tile-sub num-tabular">{{ daftarDompet.length }} akun aktif</span>
        </div>
        <ChevronRight :size="18" class="muted" />
      </RouterLink>

      <RouterLink to="/target-tabungan" class="card quick-tile">
        <div class="tile-icon tile-icon-saving">
          <PiggyBank :size="20" />
        </div>
        <div class="tile-body">
          <span class="tile-title">Target Tabungan</span>
          <span class="tile-sub">0 target aktif</span>
        </div>
        <ChevronRight :size="18" class="muted" />
      </RouterLink>
    </section>

    <!-- Daftar Dompet dari IndexedDB -->
    <section>
      <div class="section-head">
        <h2 class="section-label">Daftar Dompet</h2>
        <RouterLink to="/dompet" class="section-link">Kelola</RouterLink>
      </div>

      <div class="card wallet-list">
        <RouterLink
          v-for="dompet in daftarDompet"
          :key="dompet.id"
          to="/dompet"
          class="wallet-row"
        >
          <div class="wallet-left">
            <span class="wallet-swatch" :style="{ backgroundColor: dompet.warna }"></span>
            <div>
              <div class="wallet-name">{{ dompet.nama }}</div>
              <div class="wallet-type">
                {{ dompet.jenis === 'tunai' ? 'Tunai' : dompet.jenis === 'bank' ? 'Bank' : 'E-Wallet' }}
              </div>
            </div>
          </div>
          <div class="wallet-balance num-tabular">{{ formatRupiah(dompet.saldoAwal) }}</div>
        </RouterLink>
      </div>
    </section>

    <!-- Status Fondasi Langkah 1 -->
    <section class="card status-card">
      <p class="status-title">Fondasi Langkah 1 siap</p>
      <p class="status-desc num-tabular">
        IndexedDB lokal aktif dengan {{ daftarDompet.length }} dompet bawaan dan
        {{ daftarKategori.length }} kategori 2 tingkat. Input transaksi, dompet, dan fitur lainnya
        akan ditambahkan bertahap pada Langkah 2–6.
      </p>
    </section>
  </div>
</template>

<style scoped>
.beranda {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.hero-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hero-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
}

.hero-label {
  font-weight: 600;
}

.hero-balance {
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
}

.cashflow-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.hero-diff {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.hero-diff strong {
  color: var(--text-primary);
}

.quick-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  min-width: 0;
}

.quick-tile {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 10px;
  min-height: 62px;
  min-width: 0;
  overflow: hidden;
  transition: border-color 0.15s ease;
}

.quick-tile :deep(svg) {
  flex-shrink: 0;
}

.quick-tile:hover {
  border-color: var(--accent-primary);
}

.tile-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tile-icon-wallet {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.tile-icon-saving {
  background: var(--info-soft);
  color: var(--info);
}

.tile-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.tile-title {
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tile-sub {
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.section-head .section-label {
  margin: 0;
}

.section-link {
  font-size: 13px;
  font-weight: 600;
  color: var(--accent-primary-text);
}

.wallet-list {
  padding: 4px 14px;
  display: flex;
  flex-direction: column;
}

.wallet-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 54px;
  min-width: 0;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-subtle);
}

.wallet-row:last-child {
  border-bottom: none;
}

.wallet-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.wallet-left > div {
  min-width: 0;
  overflow: hidden;
}

.wallet-swatch {
  width: 12px;
  height: 32px;
  border-radius: 6px;
  flex-shrink: 0;
}

.wallet-name {
  font-weight: 600;
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wallet-type {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wallet-balance {
  font-weight: 700;
  font-size: 14px;
  flex-shrink: 0;
}

.status-card {
  background: var(--bg-subtle);
  border-style: dashed;
}

.status-title {
  margin: 0 0 4px;
  font-weight: 700;
  font-size: 14px;
}

.status-desc {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary);
}
</style>
