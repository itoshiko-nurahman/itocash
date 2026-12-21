import { ref } from 'vue'

export type ToastTipe = 'info' | 'warning' | 'danger'

export interface ToastItem {
  pesan: string
  tipe: ToastTipe
}

const toastAktif = ref<ToastItem | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null

/**
 * Toast ringan di dalam aplikasi untuk peringatan anggaran (80% / 100%)
 * dan umpan balik singkat lainnya (bukan push notification).
 */
export function useToast() {
  function tampilkanToast(pesan: string, tipe: ToastTipe = 'info', durasiMs = 4200) {
    toastAktif.value = { pesan, tipe }
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      toastAktif.value = null
    }, durasiMs)
  }

  function tutupToast() {
    toastAktif.value = null
    if (timer) clearTimeout(timer)
  }

  return {
    toastAktif,
    tampilkanToast,
    tutupToast,
  }
}
