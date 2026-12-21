import { onUnmounted, ref, watch, type Ref } from 'vue'
import { liveQuery } from 'dexie'

/**
 * Composable ringan untuk menghubungkan Dexie liveQuery ke Vue 3 reactivity.
 * Otomatis berhenti berlangganan saat komponen di-unmount.
 */
export function useLiveQuery<T>(
  querier: () => Promise<T> | T,
  initialValue: T,
  deps?: Ref<unknown>[],
): { data: Ref<T>; loading: Ref<boolean>; error: Ref<unknown> } {
  const data = ref<T>(initialValue) as Ref<T>
  const loading = ref(true)
  const error = ref<unknown>(null)

  let subscription: { unsubscribe: () => void } | null = null

  const subscribe = () => {
    subscription?.unsubscribe()
    loading.value = true
    error.value = null

    const observable = liveQuery(querier)
    subscription = observable.subscribe({
      next(value) {
        data.value = value
        loading.value = false
      },
      error(err) {
        error.value = err
        loading.value = false
      },
    })
  }

  subscribe()

  if (deps && deps.length > 0) {
    watch(deps, () => {
      subscribe()
    })
  }

  onUnmounted(() => {
    subscription?.unsubscribe()
  })

  return { data, loading, error }
}
