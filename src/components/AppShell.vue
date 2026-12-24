<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  HandCoins,
  Home,
  ReceiptText,
  Plus,
  PieChart,
  Target,
  Wallet,
  PiggyBank,
  Settings,
  Sun,
  Moon,
  Flame,
  Cloud,
  CloudOff,
  RefreshCw,
  AlertCircle,
} from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { useSinkron } from '@/composables/useSinkron'
import { useTheme } from '@/composables/useTheme'
import { hitungStreakHarian } from '@/services/dompetService'
import type { Transaksi } from '@/types/models'

const route = useRoute()
const router = useRouter()
const { modeTema, toggleTema } = useTheme()
const { statusSinkron } = useSinkron()

const { data: transaksiAktif } = useLiveQuery<Transaksi[]>(
  () => db.transaksi.filter((t) => t.deletedAt === null).toArray(),
  [],
)

const streakHarian = computed(() => hitungStreakHarian(transaksiAktif.value))

const emit = defineEmits<{
  (e: 'open-input'): void
}>()

const isDark = computed(() => {
  if (modeTema.value === 'dark') return true
  if (modeTema.value === 'light') return false
  return typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark'
})

const desktopLinks = [
  { to: '/', label: 'Beranda', icon: Home },
  { to: '/dompet', label: 'Dompet', icon: Wallet },
  { to: '/riwayat', label: 'Riwayat', icon: ReceiptText },
  { to: '/statistik', label: 'Statistik', icon: PieChart },
  { to: '/anggaran', label: 'Anggaran', icon: Target },
  { to: '/target-tabungan', label: 'Target Tabungan', icon: PiggyBank },
  { to: '/hutang-piutang', label: 'Hutang Piutang', icon: HandCoins },
  { to: '/pengaturan', label: 'Pengaturan', icon: Settings },
]
</script>

<template>
  <div class="app-layout">
    <!-- Sidebar Desktop (layar lebar) -->
    <aside class="desktop-sidebar">
      <div class="brand">
        <span class="brand-dot" aria-hidden="true"></span>
        <span class="brand-name">ItoCash</span>
      </div>

      <button class="desktop-add-btn" type="button" @click="emit('open-input')">
        <Plus :size="18" />
        <span>Catat Transaksi</span>
      </button>

      <nav class="desktop-nav" aria-label="Navigasi utama">
        <RouterLink
          v-for="item in desktopLinks"
          :key="item.to"
          :to="item.to"
          class="desktop-nav-item"
          :class="{ active: route.path === item.to }"
        >
          <component :is="item.icon" :size="18" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>
    </aside>

    <!-- Konten Utama (mobile-first 360-430px, rapi di desktop) -->
    <div class="main-column">
      <header class="top-bar">
        <div class="top-brand" @click="router.push('/')">
          <span class="brand-dot" aria-hidden="true"></span>
          <span class="brand-name">ItoCash</span>
        </div>

        <div class="top-actions">
          <RouterLink
            v-if="statusSinkron !== 'unconfigured'"
            to="/pengaturan"
            class="sync-pill"
            :class="`sync-${statusSinkron}`"
            :title="
              statusSinkron === 'syncing'
                ? 'Sedang sinkron'
                : statusSinkron === 'synced'
                  ? 'Tersinkron'
                  : statusSinkron === 'offline'
                    ? 'Offline'
                    : statusSinkron === 'error'
                      ? 'Sinkron gagal'
                      : 'Siap sinkron'
            "
            aria-label="Status sinkronisasi"
          >
            <RefreshCw v-if="statusSinkron === 'syncing'" :size="13" class="spin" />
            <CloudOff v-else-if="statusSinkron === 'offline'" :size="13" />
            <AlertCircle v-else-if="statusSinkron === 'error'" :size="13" />
            <Cloud v-else :size="13" />
          </RouterLink>
          <span class="streak-badge num-tabular" title="Streak mencatat harian">
            <Flame :size="15" />
            <span>{{ streakHarian }} hari</span>
          </span>
          <button
            class="icon-btn tap-target"
            type="button"
            aria-label="Ganti tema terang atau gelap"
            @click="toggleTema"
          >
            <Sun v-if="isDark" :size="19" />
            <Moon v-else :size="19" />
          </button>
          <RouterLink
            to="/pengaturan"
            class="icon-btn tap-target"
            aria-label="Pengaturan"
            :class="{ active: route.path === '/pengaturan' }"
          >
            <Settings :size="19" />
          </RouterLink>
        </div>
      </header>

      <main class="page-content">
        <slot />
      </main>
    </div>

    <!-- Bilah Navigasi Bawah 5 Tab (Mobile) -->
    <nav class="bottom-nav" aria-label="Navigasi bawah">
      <RouterLink to="/" class="bottom-tab" :class="{ active: route.path === '/' }">
        <Home :size="20" />
        <span>Beranda</span>
      </RouterLink>

      <RouterLink to="/riwayat" class="bottom-tab" :class="{ active: route.path === '/riwayat' }">
        <ReceiptText :size="20" />
        <span>Riwayat</span>
      </RouterLink>

      <div class="fab-slot">
        <button
          class="fab-btn"
          type="button"
          aria-label="Tambah transaksi"
          @click="emit('open-input')"
        >
          <Plus :size="26" :stroke-width="2.6" />
        </button>
      </div>

      <RouterLink to="/statistik" class="bottom-tab" :class="{ active: route.path === '/statistik' }">
        <PieChart :size="20" />
        <span>Statistik</span>
      </RouterLink>

      <RouterLink to="/anggaran" class="bottom-tab" :class="{ active: route.path === '/anggaran' }">
        <Target :size="20" />
        <span>Anggaran</span>
      </RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.app-layout {
  min-height: 100dvh;
  display: flex;
  justify-content: center;
  background: var(--bg-canvas);
}

.desktop-sidebar {
  display: none;
}

.main-column {
  width: 100%;
  max-width: var(--container-max);
  min-width: 0;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  padding-bottom: calc(var(--nav-bottom-height) + env(safe-area-inset-bottom, 0px) + 16px);
}

.top-bar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  padding: 10px 16px;
  background: color-mix(in srgb, var(--bg-canvas) 88%, transparent);
  backdrop-filter: blur(10px);
}

.top-brand,
.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.brand-dot {
  width: 12px;
  height: 12px;
  border-radius: 4px;
  background: var(--accent-primary);
  display: inline-block;
}

.brand-name {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.top-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.sync-pill {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-right: 4px;
}

.sync-synced {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.sync-syncing,
.sync-idle {
  background: var(--info-soft);
  color: var(--info);
}

.sync-offline {
  background: var(--bg-subtle);
  color: var(--text-secondary);
}

.sync-error {
  background: var(--danger-soft);
  color: var(--danger-text);
}

.spin {
  animation: itocash-spin 1s linear infinite;
}

@keyframes itocash-spin {
  to {
    transform: rotate(360deg);
  }
}

.streak-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: var(--radius-pill);
  background: var(--warning-soft);
  color: var(--warning-text);
  font-size: 12px;
  font-weight: 700;
  margin-right: 4px;
}

.icon-btn {
  border-radius: var(--radius-control);
  color: var(--text-secondary);
  transition: background-color 0.15s ease, color 0.15s ease;
}

.icon-btn:hover,
.icon-btn.active {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.page-content {
  padding: 4px 16px 24px;
  min-width: 0;
  flex: 1;
}

.bottom-nav {
  position: fixed;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: var(--container-max);
  height: calc(var(--nav-bottom-height) + env(safe-area-inset-bottom, 0px));
  padding-bottom: env(safe-area-inset-bottom, 0px);
  background: var(--bg-surface);
  border-top: 1px solid var(--border-subtle);
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: center;
  z-index: 30;
}

.bottom-tab {
  min-height: var(--tap-min);
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}

.bottom-tab.active {
  color: var(--accent-primary);
}

.bottom-tab.active :deep(svg),
.desktop-nav-item.active :deep(svg) {
  animation: ikon-pop 0.3s ease-out;
}

.fab-slot {
  display: flex;
  justify-content: center;
  align-items: center;
}

.fab-btn {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: var(--accent-primary);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: var(--shadow-fab);
  transform: translateY(-14px);
  transition: transform 0.15s ease, background-color 0.15s ease;
}

.fab-btn:hover {
  background: var(--accent-primary-hover);
}

.fab-btn:active {
  transform: translateY(-12px) scale(0.96);
}

@media (min-width: 900px) {
  .app-layout {
    justify-content: flex-start;
  }

  .desktop-sidebar {
    display: flex;
    flex-direction: column;
    gap: 16px;
    width: 240px;
    position: sticky;
    top: 0;
    height: 100dvh;
    padding: 20px 16px;
    background: var(--bg-surface);
    border-right: 1px solid var(--border-subtle);
  }

  .desktop-add-btn {
    min-height: 44px;
    border-radius: var(--radius-control);
    background: var(--accent-primary);
    color: #ffffff;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    box-shadow: var(--shadow-fab);
  }

  .desktop-add-btn:hover {
    background: var(--accent-primary-hover);
  }

  .desktop-nav {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .desktop-nav-item {
    min-height: 44px;
    padding: 0 12px;
    border-radius: var(--radius-control);
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .desktop-nav-item:hover {
    background: var(--bg-subtle);
    color: var(--text-primary);
  }

  .desktop-nav-item.active {
    background: var(--accent-primary-soft);
    color: var(--accent-primary-text);
  }

  .main-column {
    flex: 1;
    max-width: 1200px;
    margin: 0 auto;
    padding-bottom: 32px;
  }

  .top-brand {
    visibility: hidden;
  }

  .bottom-nav {
    display: none;
  }
}
</style>
