import { ref } from 'vue'
import { registerSW } from 'virtual:pwa-register'

const perluPerbarui = ref(false)
let updateSwFn: ((reloadPage?: boolean) => Promise<void>) | null = null
let terdaftar = false

/**
 * Mendaftarkan Service Worker PWA. Mode autoUpdate memasang versi baru otomatis; notifikasi hanya muncul jika browser tidak bisa memuat ulang sendiri.
 */
export function usePwaUpdate() {
  if (!terdaftar && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    terdaftar = true
    updateSwFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        perluPerbarui.value = true
      },
      onRegisteredSW(_urlSw, registrasi) {
        if (!registrasi) return
        // Cek versi baru setiap kali aplikasi kembali dibuka/difokuskan dan tiap 30 menit.
        // Dengan mode autoUpdate, versi baru langsung dipasang dan halaman dimuat ulang.
        const cekPembaruan = () => {
          if (navigator.onLine) void registrasi.update().catch(() => undefined)
        }
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') cekPembaruan()
        })
        window.setInterval(cekPembaruan, 30 * 60 * 1000)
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
