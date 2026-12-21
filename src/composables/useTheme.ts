import { ref, watchEffect } from 'vue'
import { db } from '@/db/database'
import type { ModeTema } from '@/types/models'

const STORAGE_KEY = 'itocash_tema'

const modeTema = ref<ModeTema>(
  (typeof localStorage !== 'undefined' && (localStorage.getItem(STORAGE_KEY) as ModeTema)) || 'system',
)
const temaAktif = ref<'light' | 'dark'>('light')

let initialized = false

function applyThemeToDom(mode: ModeTema) {
  if (typeof document === 'undefined') return
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches

  const resolved = mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode
  temaAktif.value = resolved
  document.documentElement.setAttribute('data-theme', resolved)

  const themeMeta = document.querySelector('meta[name="theme-color"]')
  if (themeMeta) {
    themeMeta.setAttribute('content', resolved === 'dark' ? '#0F1419' : '#10C088')
  }
}

export function useTheme() {
  if (!initialized && typeof window !== 'undefined') {
    initialized = true

    watchEffect(() => {
      applyThemeToDom(modeTema.value)
    })

    // Sinkronkan preferensi awal dari IndexedDB jika tersedia
    db.pengaturan
      .get('tema')
      .then((item) => {
        if (item && (item.nilai === 'light' || item.nilai === 'dark' || item.nilai === 'system')) {
          modeTema.value = item.nilai
          localStorage.setItem(STORAGE_KEY, item.nilai)
        }
      })
      .catch(() => {
        // Abaikan jika IndexedDB belum siap
      })

    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (modeTema.value === 'system') {
        applyThemeToDom('system')
      }
    })
  }

  async function setTema(baru: ModeTema) {
    modeTema.value = baru
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, baru)
    }
    await db.pengaturan.put({
      kunci: 'tema',
      nilai: baru,
      updatedAt: new Date().toISOString(),
    })
  }

  function toggleTema() {
    const currentAttr =
      typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') : 'light'
    return setTema(currentAttr === 'dark' ? 'light' : 'dark')
  }

  return {
    modeTema,
    temaAktif,
    setTema,
    toggleTema,
  }
}
