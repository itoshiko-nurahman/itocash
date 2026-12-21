<script setup lang="ts">
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { formatRupiah } from '@/utils/format'
import type { Dompet } from '@/types/models'

const { data: daftarDompet } = useLiveQuery<Dompet[]>(
  () => db.dompet.filter((d) => d.deletedAt === null).sortBy('urutan'),
  [],
)
</script>

<template>
  <div class="stack">
    <h1 class="page-title">Dompet</h1>
    <div class="card">
      <div v-for="dompet in daftarDompet" :key="dompet.id" class="row">
        <div>
          <strong>{{ dompet.nama }}</strong>
          <span v-if="dompet.permanen" class="badge">Permanen</span>
        </div>
        <span class="num-tabular">{{ formatRupiah(dompet.saldoAwal) }}</span>
      </div>
    </div>
    <p class="muted note">Pengelolaan tambah/ubah dompet & saldo awal akan dibangun di Langkah 2.</p>
  </div>
</template>

<style scoped>
.stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 48px;
  border-bottom: 1px solid var(--border-subtle);
}
.row:last-child {
  border-bottom: none;
}
.badge {
  margin-left: 8px;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  font-weight: 600;
}
.note {
  margin: 0;
  font-size: 13px;
}
</style>
