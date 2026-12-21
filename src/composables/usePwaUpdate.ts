import { ref } from 'vue'
import { registerSW } from 'virtual:pwa-register'

const perluPerbarui = ref(false)
let updateSwFn: ((reloadPage?: boolean) => Promise<void>) | null = null
let terdaftar = false

/**
 * Mendaftarkan Service Worker PWA dan menampilkan notifikasi ringan saat versi baru tersedia.
 */
export function usePwaUpdate() {
  if (!terdaftar && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    terdaftar = true
    updateSwFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        perluPerbarui.value = true
      },
    })
  }

  async function terapkanPembaruan() {
    perluPerbarui.value = false
    if (updateSwFn) {
      await updateSwFn(true)
    }
  }

  function tutupPemberitahuan() {
    perluPerbarui.value = false
  }

  return {
    perluPerbarui,
    terapkanPembaruan,
    tutupPemberitahuan,
  }
}
