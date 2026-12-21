import { ref } from 'vue'
import type { JenisTransaksi, Transaksi } from '@/types/models'

const isOpen = ref(false)
const editingTransaksi = ref<Transaksi | null>(null)
const initialJenis = ref<JenisTransaksi>('pengeluaran')

/**
 * Composable global ringan untuk membuka/menutup sheet "Catat Transaksi"
 * baik untuk tambah baru (tombol +) maupun ubah/hapus transaksi yang sudah ada.
 */
export function useTransaksiSheet() {
  function bukaTambah(jenis: JenisTransaksi = 'pengeluaran') {
    editingTransaksi.value = null
    initialJenis.value = jenis
    isOpen.value = true
  }

  function bukaUbah(transaksi: Transaksi) {
    editingTransaksi.value = transaksi
    initialJenis.value = transaksi.jenis
    isOpen.value = true
  }

  function tutup() {
    isOpen.value = false
    editingTransaksi.value = null
  }

  return {
    isOpen,
    editingTransaksi,
    initialJenis,
    bukaTambah,
    bukaUbah,
    tutup,
  }
}
