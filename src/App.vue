<script setup lang="ts">
import AppShell from '@/components/AppShell.vue'
import TransaksiSheet from '@/components/TransaksiSheet.vue'
import { useTheme } from '@/composables/useTheme'
import { useToast } from '@/composables/useToast'
import { useTransaksiSheet } from '@/composables/useTransaksiSheet'

useTheme()

const { bukaTambah } = useTransaksiSheet()
const { toastAktif, tutupToast } = useToast()
</script>

<template>
  <AppShell @open-input="bukaTambah('pengeluaran')">
    <RouterView />
  </AppShell>

  <TransaksiSheet />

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
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
