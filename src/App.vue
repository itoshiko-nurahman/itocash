<script setup lang="ts">
import { onMounted } from 'vue'
import AppShell from '@/components/AppShell.vue'
import TransaksiSheet from '@/components/TransaksiSheet.vue'
import { usePwaUpdate } from '@/composables/usePwaUpdate'
import { useSinkron } from '@/composables/useSinkron'
import { useTheme } from '@/composables/useTheme'
import { useToast } from '@/composables/useToast'
import { useTransaksiSheet } from '@/composables/useTransaksiSheet'

useTheme()

const { bukaTambah } = useTransaksiSheet()
const { toastAktif, tutupToast } = useToast()
const { perluPerbarui, terapkanPembaruan, tutupPemberitahuan } = usePwaUpdate()
const { sinkronOtomatisRingan } = useSinkron()

onMounted(() => {
  void sinkronOtomatisRingan()
})
</script>

<template>
  <AppShell @open-input="bukaTambah('pengeluaran')">
    <RouterView />
  </AppShell>

  <TransaksiSheet />

  <!-- Pemberitahuan ringan saat versi baru PWA tersedia -->
  <Transition name="fade">
    <div v-if="perluPerbarui" class="pwa-banner" role="status" aria-live="polite">
      <span class="pwa-text">Versi baru ItoCash tersedia</span>
      <div class="pwa-actions">
        <button type="button" class="pwa-btn-reload" @click="terapkanPembaruan">Perbarui</button>
        <button
          type="button"
          class="pwa-btn-close"
          aria-label="Tutup pemberitahuan"
          @click="tutupPemberitahuan"
        >
          Nanti
        </button>
      </div>
    </div>
  </Transition>

  <Transition name="fade">
    <div
      v-if="toastAktif"
      class="app-toast"
      :class="`toast-${toastAktif.tipe}`"
      role="status"
      aria-live="polite"
      @click="tutupToast"
    >
      {{ toastAktif.pesan }}
    </div>
  </Transition>
</template>

<style scoped>
.pwa-banner {
  position: fixed;
  left: 50%;
  top: calc(var(--header-height) + env(safe-area-inset-top, 0px) + 8px);
  transform: translateX(-50%);
  width: calc(100vw - 24px);
  max-width: calc(var(--container-max) - 24px);
  padding: 10px 12px;
  border-radius: var(--radius-control);
  background: var(--bg-surface);
  border: 1px solid var(--accent-primary);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  z-index: 90;
}

.pwa-text {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
  min-width: 0;
}

.pwa-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.pwa-btn-reload {
  min-height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  background: var(--accent-primary);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
}

.pwa-btn-close {
  min-height: 32px;
  padding: 0 8px;
  border-radius: 8px;
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.app-toast {
  position: fixed;
  left: 50%;
  bottom: calc(var(--nav-bottom-height) + env(safe-area-inset-bottom, 0px) + 14px);
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100vw - 32px);
  padding: 10px 16px;
  border-radius: var(--radius-control);
  font-size: 13px;
  font-weight: 700;
  z-index: 95;
  text-align: center;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.22);
  cursor: pointer;
}

.toast-info {
  background: var(--text-primary);
  color: var(--text-inverse);
}

.toast-warning {
  background: var(--warning);
  color: #111827;
}

.toast-danger {
  background: var(--danger);
  color: #ffffff;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease, translate 0.25s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  translate: 0 10px;
}
</style>
