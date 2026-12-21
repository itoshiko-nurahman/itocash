import { ref } from 'vue'
import {
  ambilKonfigurasiSinkron,
  jalankanSinkron,
  type DataSinkron,
  type RingkasanRencanaSinkron,
} from '@/services/sinkronService'

export type StatusSinkronUi = 'unconfigured' | 'idle' | 'syncing' | 'synced' | 'offline' | 'error'

const statusSinkron = ref<StatusSinkronUi>('unconfigured')
const terakhirSinkron = ref<string | null>(null)
const pesanGalatSinkron = ref('')
const ringkasanKonfirmasi = ref<RingkasanRencanaSinkron | null>(null)
const dataJauhTertunda = ref<DataSinkron | null>(null)

let listenerTerpasang = false

function cekOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

export function useSinkron() {
  if (!listenerTerpasang && typeof window !== 'undefined') {
    listenerTerpasang = true
    window.addEventListener('offline', () => {
      if (statusSinkron.value !== 'unconfigured') {
        statusSinkron.value = 'offline'
      }
    })
    window.addEventListener('online', () => {
      if (statusSinkron.value === 'offline') {
        statusSinkron.value = 'idle'
      }
    })
  }

  async function muatStatusAwal() {
    const konf = await ambilKonfigurasiSinkron()
    terakhirSinkron.value = konf.terakhirSinkron
    if (!konf.url || !konf.token) {
      statusSinkron.value = 'unconfigured'
    } else if (!cekOnline()) {
      statusSinkron.value = 'offline'
    } else if (statusSinkron.value === 'unconfigured') {
      statusSinkron.value = konf.terakhirSinkron ? 'synced' : 'idle'
    }
  }

  async function sinkronSekarang(paksaGabung = false) {
    pesanGalatSinkron.value = ''
    const konf = await ambilKonfigurasiSinkron()
    if (!konf.url || !konf.token) {
      statusSinkron.value = 'unconfigured'
      pesanGalatSinkron.value = 'URL Apps Script dan token rahasia belum diisi.'
      return false
    }

    if (!cekOnline()) {
      statusSinkron.value = 'offline'
      pesanGalatSinkron.value = 'Perangkat sedang offline. Data tetap tersimpan aman di lokal.'
      return false
    }

    statusSinkron.value = 'syncing'
    try {
      const hasil = await jalankanSinkron({
        paksaGabung,
        dataJauhSudahDitarik: paksaGabung ? (dataJauhTertunda.value ?? undefined) : undefined,
      })

      if (hasil.status === 'butuh-konfirmasi') {
        ringkasanKonfirmasi.value = hasil.ringkasan
        dataJauhTertunda.value = hasil.dataJauhMentah ?? null
        statusSinkron.value = 'idle'
        return false
      }

      ringkasanKonfirmasi.value = null
      dataJauhTertunda.value = null
      terakhirSinkron.value = hasil.serverTime ?? new Date().toISOString()
      statusSinkron.value = 'synced'
      return true
    } catch (err) {
      statusSinkron.value = 'error'
      pesanGalatSinkron.value =
        err instanceof Error ? err.message : 'Sinkronisasi gagal. Data lokal tetap aman.'
      return false
    }
  }

  function batalKonfirmasiGabung() {
    ringkasanKonfirmasi.value = null
    dataJauhTertunda.value = null
  }

  /** Sinkron otomatis ringan saat aplikasi dibuka jika sudah dikonfigurasi & online */
  async function sinkronOtomatisRingan() {
    await muatStatusAwal()
    if (statusSinkron.value === 'unconfigured' || !cekOnline()) return
    await sinkronSekarang(false)
  }

  return {
    statusSinkron,
    terakhirSinkron,
    pesanGalatSinkron,
    ringkasanKonfirmasi,
    muatStatusAwal,
    sinkronSekarang,
    batalKonfirmasiGabung,
    sinkronOtomatisRingan,
  }
}
