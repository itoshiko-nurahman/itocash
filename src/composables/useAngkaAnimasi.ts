import { onScopeDispose, ref, watch, type Ref } from 'vue'

/** Angka tampilan yang bergerak halus menuju nilai sumber. Selalu bilangan bulat dan berakhir tepat di nilai sumber. */
export function useAngkaAnimasi(sumber: () => number, durasiMs = 600): Ref<number> {
  const tampil = ref(sumber())
  let frame = 0

  watch(sumber, (tujuan) => {
    cancelAnimationFrame(frame)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      tampil.value = tujuan
      return
    }
    const awal = tampil.value
    const mulai = performance.now()
    const langkah = (kini: number) => {
      const p = Math.min(1, Math.max(0, (kini - mulai) / durasiMs))
      tampil.value = Math.round(awal + (tujuan - awal) * (1 - (1 - p) ** 3))
      if (p < 1) frame = requestAnimationFrame(langkah)
    }
    frame = requestAnimationFrame(langkah)
  })

  onScopeDispose(() => cancelAnimationFrame(frame))
  return tampil
}
