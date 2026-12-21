<script setup lang="ts">
import { useTheme } from '@/composables/useTheme'
import type { ModeTema } from '@/types/models'

const { modeTema, setTema } = useTheme()

const pilihanTema: { nilai: ModeTema; label: string }[] = [
  { nilai: 'system', label: 'Ikuti Sistem' },
  { nilai: 'light', label: 'Terang' },
  { nilai: 'dark', label: 'Gelap' },
]
</script>

<template>
  <div class="stack">
    <h1 class="page-title">Pengaturan</h1>

    <section class="card">
      <h2 class="section-label">Tampilan</h2>
      <div class="theme-group">
        <button
          v-for="item in pilihanTema"
          :key="item.nilai"
          type="button"
          class="theme-btn tap-target"
          :class="{ active: modeTema === item.nilai }"
          @click="setTema(item.nilai)"
        >
          {{ item.label }}
        </button>
      </div>
    </section>

    <section class="card">
      <p class="muted" style="margin: 0; font-size: 13px">
        Pengaturan aturan Input Cepat, kategori 2 tingkat, dan ekspor/impor CSV & JSON akan dilengkapi pada Langkah 3 & 6.
      </p>
    </section>
  </div>
</template>

<style scoped>
.stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.theme-group {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.theme-btn {
  border-radius: var(--radius-control);
  background: var(--bg-subtle);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.theme-btn.active {
  background: var(--accent-primary);
  color: #ffffff;
}
</style>
