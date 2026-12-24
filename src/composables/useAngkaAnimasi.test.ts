import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useAngkaAnimasi } from '@/composables/useAngkaAnimasi'

function siapkan(kurangiGerak: boolean) {
  let berikut: FrameRequestCallback | null = null
  vi.stubGlobal('matchMedia', () => ({ matches: kurangiGerak }))
  vi.stubGlobal('cancelAnimationFrame', () => (berikut = null))
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => ((berikut = cb), 1))
  vi.spyOn(performance, 'now').mockReturnValue(0)
  return (kini: number) => {
    const cb = berikut
    berikut = null
    cb?.(kini)
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('useAngkaAnimasi', () => {
  it('bergerak dengan bilangan bulat dan berakhir tepat, juga saat nilai berubah di tengah jalan', async () => {
    const maju = siapkan(false)
    const scope = effectScope()
    const saldo = ref(0)
    const tampil = scope.run(() => useAngkaAnimasi(() => saldo.value))!

    saldo.value = 1_234_567
    await nextTick()
    maju(200)
    expect(tampil.value).toBeGreaterThan(0)
    expect(tampil.value).toBeLessThan(1_234_567)
    expect(Number.isInteger(tampil.value)).toBe(true)

    saldo.value = -5_001
    await nextTick()
    maju(300)
    maju(600)
    expect(tampil.value).toBe(-5_001)
    scope.stop()
  })

  it('langsung ke nilai akhir jika pengguna meminta gerak dikurangi', async () => {
    siapkan(true)
    const scope = effectScope()
    const saldo = ref(0)
    const tampil = scope.run(() => useAngkaAnimasi(() => saldo.value))!
    saldo.value = 9_999
    await nextTick()
    expect(tampil.value).toBe(9_999)
    scope.stop()
  })
})
