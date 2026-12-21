<script setup lang="ts">
import { ref } from 'vue'
import AppShell from '@/components/AppShell.vue'
import { useTheme } from '@/composables/useTheme'

useTheme()

const toastPesan = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null

function handleOpenInput() {
  toastPesan.value = 'Sheet Input Transaksi & Input Cepat akan diaktifkan di Langkah 2–3.'
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastPesan.value = ''
  }, 2600)
}
</script>

<template>
  <AppShell @open-input="handleOpenInput">
    <RouterView />
  </AppShell>

  <Transition name="fade">
    <div v-if="toastPesan" class="toast" role="status" aria-live="polite">
      {{ toastPesan }}
    </div>
  </Transition>
</template>

<style scoped>
.toast {
  position: fixed;
  left: 50%;
  bottom: 92px;
  transform: translateX(-50%);
  max-width: calc(100vw - 32px);
  padding: 10px 16px;
  border-radius: var(--radius-control);
  background: var(--text-primary);
  color: var(--text-inverse);
  font-size: 13px;
  font-weight: 600;
  z-index: 60;
  text-align: center;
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
