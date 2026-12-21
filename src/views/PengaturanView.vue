<script setup lang="ts">
import { ChevronRight, Sparkles, Tags } from 'lucide-vue-next'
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

    <section class="card menu-list">
      <RouterLink to="/kategori" class="menu-row">
        <div class="menu-left">
          <span class="menu-icon menu-icon-kat"><Tags :size="18" /></span>
          <div class="menu-meta">
            <div class="menu-title">Kategori 2 Tingkat</div>
            <div class="menu-sub">Ubah nama, ikon, kata kunci tebakan, tambah & arsip</div>
          </div>
        </div>
        <ChevronRight :size="18" class="muted" />
      </RouterLink>

      <RouterLink to="/aturan-input-cepat" class="menu-row">
        <div class="menu-left">
          <span class="menu-icon menu-icon-rule"><Sparkles :size="18" /></span>
          <div class="menu-meta">
            <div class="menu-title">Aturan Input Cepat</div>
            <div class="menu-sub">Kata kunci, nominal bawaan (mis. parkir Rp 2.000), kategori</div>
          </div>
        </div>
        <ChevronRight :size="18" class="muted" />
      </RouterLink>
    </section>

    <section class="card">
      <p class="muted" style="margin: 0; font-size: 13px">
        Ekspor dan impor CSV & JSON akan dilengkapi pada Langkah 6.
      </p>
    </section>
  </div>
</template>

<style scoped>
.stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.theme-group {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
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

.menu-list {
  padding: 4px 12px;
  display: flex;
  flex-direction: column;
}

.menu-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 60px;
  min-width: 0;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-subtle);
}

.menu-row:last-child {
  border-bottom: none;
}

.menu-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.menu-icon {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.menu-icon-kat {
  background: var(--info-soft);
  color: var(--info);
}

.menu-icon-rule {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.menu-meta {
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.menu-title {
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.menu-sub {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
