<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import RupiahInput from '@/components/RupiahInput.vue'
import { Trash2, X, Calculator } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { useToast } from '@/composables/useToast'
import { useTransaksiSheet } from '@/composables/useTransaksiSheet'
import InputCepatPanel from '@/components/InputCepatPanel.vue'
import IkonKategori from '@/components/IkonKategori.vue'
import NumpadKalkulator from '@/components/NumpadKalkulator.vue'
import { cekPeringatanAnggaran } from '@/services/anggaranService'
import {
  KATEGORI_BIAYA_ADMIN_ID,
  cariPasanganBiayaAdmin,
  hapusTransaksi,
  tambahTransaksi,
  ubahTransaksi,
} from '@/services/transaksiService'
import { formatRupiah, getTodayIso } from '@/utils/format'
import type { Dompet, JenisTransaksi, Kategori, Transaksi } from '@/types/models'

const { isOpen, editingTransaksi, initialJenis, tutup } = useTransaksiSheet()
const { tampilkanToast } = useToast()

const { data: daftarDompet } = useLiveQuery<Dompet[]>(
  () => db.dompet.filter((d) => d.deletedAt === null).sortBy('urutan'),
  [],
)

const { data: daftarKategori } = useLiveQuery<Kategori[]>(
  () => db.kategori.filter((k) => k.deletedAt === null).sortBy('urutan'),
  [],
)

const { data: semuaTransaksi } = useLiveQuery<Transaksi[]>(
  () => db.transaksi.filter((t) => t.deletedAt === null).toArray(),
  [],
)

const jenis = ref<JenisTransaksi>('pengeluaran')
const nominal = ref(0)
const dompetId = ref('dompet-tunai')
const dompetTujuanId = ref('')
// type="number" membuat Vue mengubah isi v-model jadi number, jadi ref bertipe string | number
const biayaAdminText = ref<string | number>('')
const indukKategoriId = ref<string | null>(null)
const kategoriId = ref<string | null>(null)
const tanggal = ref(getTodayIso())
const waktu = ref('')
const catatan = ref('')
const tampilNumpad = ref(true)
const errorPesan = ref('')
const konfirmasiHapus = ref(false)
const sedangMenyimpan = ref(false)

// Penyesuaian saldo dibuat dari menu Dompet; di sini hanya bisa dilihat dan dihapus
const penyesuaian = computed(() =>
  editingTransaksi.value?.jenis === 'penyesuaian' ? editingTransaksi.value : null,
)

function jamSekarang(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

const kategoriInduk = computed(() =>
  daftarKategori.value.filter((k) => k.jenis === jenis.value && k.indukId === null),
)

const subKategori = computed(() => {
  if (!indukKategoriId.value) return []
  return daftarKategori.value.filter((k) => k.indukId === indukKategoriId.value)
})

function pilihIndukKategori(induk: Kategori) {
  indukKategoriId.value = induk.id
  const anak = daftarKategori.value.filter((k) => k.indukId === induk.id)
  if (anak.length === 0) {
    kategoriId.value = induk.id
  } else {
    kategoriId.value = anak[0].id
  }
}

function muatForm() {
  errorPesan.value = ''
  konfirmasiHapus.value = false
  tampilNumpad.value = true

  const edit = editingTransaksi.value
  if (edit?.jenis === 'penyesuaian') return
  if (edit) {
    jenis.value = edit.jenis
    nominal.value = edit.nominal
    dompetId.value = edit.dompetId
    dompetTujuanId.value = edit.dompetTujuanId ?? ''
    tanggal.value = edit.tanggal
    waktu.value = edit.waktu ?? ''
    catatan.value = edit.catatan

    if (edit.jenis === 'transfer') {
      const pasangan = cariPasanganBiayaAdmin(edit, semuaTransaksi.value)
      biayaAdminText.value = pasangan ? String(pasangan.nominal) : ''
      indukKategoriId.value = null
      kategoriId.value = null
    } else {
      biayaAdminText.value = ''
      const kat = daftarKategori.value.find((k) => k.id === edit.kategoriId)
      if (kat) {
        indukKategoriId.value = kat.indukId ?? kat.id
        kategoriId.value = kat.id
      } else {
        indukKategoriId.value = null
        kategoriId.value = null
      }
    }
    return
  }

  // Mode tambah baru
  jenis.value = initialJenis.value
  nominal.value = 0
  tanggal.value = getTodayIso()
  waktu.value = jamSekarang()
  catatan.value = ''
  biayaAdminText.value = ''

  const dompetAktif = daftarDompet.value
  dompetId.value = dompetAktif[0]?.id ?? 'dompet-tunai'
  dompetTujuanId.value = dompetAktif[1]?.id ?? ''

  if (jenis.value !== 'transfer') {
    const pertama = kategoriInduk.value[0]
    if (pertama) {
      pilihIndukKategori(pertama)
    } else {
      indukKategoriId.value = null
      kategoriId.value = null
    }
  } else {
    indukKategoriId.value = null
    kategoriId.value = null
  }
}

watch(isOpen, (buka) => {
  if (buka) muatForm()
})

watch(jenis, (baru) => {
  errorPesan.value = ''
  if (baru === 'transfer') {
    indukKategoriId.value = null
    kategoriId.value = null
    if (!dompetTujuanId.value || dompetTujuanId.value === dompetId.value) {
      const lain = daftarDompet.value.find((d) => d.id !== dompetId.value)
      dompetTujuanId.value = lain?.id ?? ''
    }
  } else {
    const cocok = daftarKategori.value.find((k) => k.id === kategoriId.value && k.jenis === baru)
    if (!cocok) {
      const pertama = kategoriInduk.value[0]
      if (pertama) pilihIndukKategori(pertama)
    }
  }
})

async function handleSimpan() {
  errorPesan.value = ''
  const biayaAdmin =
    jenis.value === 'transfer' && String(biayaAdminText.value).trim() !== ''
      ? Number(String(biayaAdminText.value).replace(/[^\d]/g, ''))
      : 0

  sedangMenyimpan.value = true
  try {
    const payload = {
      jenis: jenis.value,
      nominal: nominal.value,
      tanggal: tanggal.value,
      waktu: waktu.value || undefined,
      dompetId: dompetId.value,
      dompetTujuanId: jenis.value === 'transfer' ? dompetTujuanId.value : null,
      kategoriId: jenis.value === 'transfer' ? null : kategoriId.value,
      catatan: catatan.value,
      biayaAdmin,
    }

    if (editingTransaksi.value) {
      await ubahTransaksi(editingTransaksi.value.id, payload)
    } else {
      await tambahTransaksi(payload)
    }

    const kategoriTerdampak: (string | null)[] = []
    if (jenis.value === 'pengeluaran' && kategoriId.value) {
      kategoriTerdampak.push(kategoriId.value)
    } else if (jenis.value === 'transfer' && biayaAdmin > 0) {
      kategoriTerdampak.push(KATEGORI_BIAYA_ADMIN_ID)
    }
    if (kategoriTerdampak.length > 0) {
      const peringatan = await cekPeringatanAnggaran(tanggal.value.slice(0, 7), kategoriTerdampak)
      if (peringatan) {
        tampilkanToast(peringatan.pesan, peringatan.status === 'melebihi' ? 'danger' : 'warning')
      }
    }

    tutup()
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal menyimpan transaksi.'
  } finally {
    sedangMenyimpan.value = false
  }
}

async function handleHapus() {
  if (!editingTransaksi.value) return
  if (!konfirmasiHapus.value) {
    konfirmasiHapus.value = true
    return
  }

  sedangMenyimpan.value = true
  try {
    await hapusTransaksi(editingTransaksi.value.id)
    tutup()
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal menghapus transaksi.'
  } finally {
    sedangMenyimpan.value = false
  }
}
</script>

<template>
  <Teleport to="body">
  <Transition name="sheet">
    <div v-if="isOpen" class="sheet-backdrop" @click.self="tutup">
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="Catat Transaksi">
        <div class="sheet-header">
          <h2 class="sheet-title">
            {{
              penyesuaian
                ? 'Penyesuaian Saldo'
                : editingTransaksi
                  ? 'Ubah Transaksi'
                  : 'Catat Transaksi'
            }}
          </h2>
          <button type="button" class="close-btn tap-target" aria-label="Tutup" @click="tutup">
            <X :size="20" />
          </button>
        </div>

        <!-- Tab 3 Jenis Transaksi -->
        <div v-if="!penyesuaian" class="tab-bar" role="tablist">
          <button
            type="button"
            role="tab"
            class="tab-btn"
            :class="{ active: jenis === 'pengeluaran', expense: jenis === 'pengeluaran' }"
            @click="jenis = 'pengeluaran'"
          >
            Pengeluaran
          </button>
          <button
            type="button"
            role="tab"
            class="tab-btn"
            :class="{ active: jenis === 'pemasukan', income: jenis === 'pemasukan' }"
            @click="jenis = 'pemasukan'"
          >
            Pemasukan
          </button>
          <button
            type="button"
            role="tab"
            class="tab-btn"
            :class="{ active: jenis === 'transfer', transfer: jenis === 'transfer' }"
            @click="jenis = 'transfer'"
          >
            Transfer
          </button>
        </div>

        <div v-if="penyesuaian" class="sheet-body">
          <div class="nominal-value num-tabular">
            {{ formatRupiah(penyesuaian.nominal, { tampilkanTanda: true }) }}
          </div>
          <span class="num-tabular">
            {{ daftarDompet.find((d) => d.id === penyesuaian?.dompetId)?.nama ?? 'Dompet' }}:
            {{ penyesuaian.catatan }}
          </span>
          <span class="field-hint">
            Menghapus catatan ini mengembalikan saldo dompet sebesar selisih di atas.
          </span>
          <p v-if="errorPesan" class="error-msg" role="alert">{{ errorPesan }}</p>
        </div>

        <div v-else class="sheet-body">
          <!-- Kolom Input Cepat satu baris (khusus mode tambah) -->
          <InputCepatPanel v-if="!editingTransaksi" @saved="tutup" />

          <!-- Tampilan Nominal -->
          <div class="nominal-box" @click="tampilNumpad = !tampilNumpad">
            <div>
              <span class="field-label">Nominal</span>
              <div
                class="nominal-value num-tabular"
                :class="{
                  'text-expense': jenis === 'pengeluaran',
                  'text-income': jenis === 'pemasukan',
                  'text-transfer': jenis === 'transfer',
                }"
              >
                {{ formatRupiah(nominal) }}
              </div>
            </div>
            <button
              type="button"
              class="numpad-toggle tap-target"
              :aria-label="tampilNumpad ? 'Sembunyikan numpad' : 'Tampilkan numpad'"
            >
              <Calculator :size="18" />
            </button>
          </div>

          <NumpadKalkulator v-if="tampilNumpad" v-model="nominal" />

          <!-- Dompet (Pengeluaran / Pemasukan) -->
          <template v-if="jenis !== 'transfer'">
            <div class="field-group">
              <label class="field-label" for="trx-dompet">Dompet</label>
              <select id="trx-dompet" v-model="dompetId" class="input-ctrl">
                <option v-for="d in daftarDompet" :key="d.id" :value="d.id">
                  {{ d.nama }}
                </option>
              </select>
            </div>

            <!-- Pilih Kategori Induk lalu Subkategori -->
            <div class="field-group">
              <span class="field-label">Kategori Utama</span>
              <div class="chip-grid">
                <button
                  v-for="induk in kategoriInduk"
                  :key="induk.id"
                  type="button"
                  class="chip"
                  :class="{ active: indukKategoriId === induk.id }"
                  @click="pilihIndukKategori(induk)"
                >
                  <IkonKategori :ikon="induk.ikon" :warna="induk.warna" :ukuran="24" />
                  <span class="chip-text">{{ induk.nama }}</span>
                </button>
              </div>
            </div>

            <div v-if="subKategori.length > 0" class="field-group">
              <span class="field-label">Subkategori</span>
              <div class="chip-grid">
                <button
                  v-for="sub in subKategori"
                  :key="sub.id"
                  type="button"
                  class="chip chip-sub"
                  :class="{ active: kategoriId === sub.id }"
                  @click="kategoriId = sub.id"
                >
                  <IkonKategori :ikon="sub.ikon" :warna="sub.warna" :ukuran="24" />
                  <span class="chip-text">{{ sub.nama }}</span>
                </button>
              </div>
            </div>
          </template>

          <!-- Form Khusus Transfer -->
          <template v-else>
            <div class="two-col">
              <div class="field-group">
                <label class="field-label" for="trx-asal">Dompet Asal</label>
                <select id="trx-asal" v-model="dompetId" class="input-ctrl">
                  <option v-for="d in daftarDompet" :key="d.id" :value="d.id">
                    {{ d.nama }}
                  </option>
                </select>
              </div>

              <div class="field-group">
                <label class="field-label" for="trx-tujuan">Dompet Tujuan</label>
                <select id="trx-tujuan" v-model="dompetTujuanId" class="input-ctrl">
                  <option v-for="d in daftarDompet" :key="d.id" :value="d.id">
                    {{ d.nama }}
                  </option>
                </select>
              </div>
            </div>

            <div class="field-group">
              <label class="field-label" for="trx-admin">Biaya Admin (opsional, Rp)</label>
              <RupiahInput
                id="trx-admin"
                v-model="biayaAdminText"
                placeholder="Kosongkan jika gratis, mis. 2500"
                class="input-ctrl num-tabular"
              />
              <span class="field-hint">
                Dicatat sebagai pengeluaran terpisah berkategori Biaya Admin dari dompet asal.
              </span>
            </div>
          </template>

          <!-- Tanggal & Jam -->
          <div class="two-col">
            <div class="field-group">
              <label class="field-label" for="trx-tanggal">Tanggal</label>
              <input id="trx-tanggal" v-model="tanggal" type="date" class="input-ctrl" />
            </div>

            <div class="field-group">
              <label class="field-label" for="trx-waktu">Jam</label>
              <input id="trx-waktu" v-model="waktu" type="time" class="input-ctrl" />
            </div>
          </div>

          <!-- Catatan -->
          <div class="field-group">
            <label class="field-label" for="trx-catatan">Catatan</label>
            <input
              id="trx-catatan"
              v-model="catatan"
              type="text"
              placeholder="Contoh: Kopi susu, top up GoPay..."
              class="input-ctrl"
            />
          </div>

          <p v-if="errorPesan" class="error-msg" role="alert">{{ errorPesan }}</p>
        </div>

        <div class="sheet-footer">
          <button
            v-if="editingTransaksi"
            type="button"
            class="btn-danger tap-target"
            :disabled="sedangMenyimpan"
            @click="handleHapus"
          >
            <Trash2 :size="17" />
            <span>{{ konfirmasiHapus ? 'Yakin Hapus?' : 'Hapus' }}</span>
          </button>

          <button
            v-if="!penyesuaian"
            type="button"
            class="btn-primary tap-target"
            :disabled="sedangMenyimpan"
            @click="handleSimpan"
          >
            {{ editingTransaksi ? 'Simpan Perubahan' : 'Simpan Transaksi' }}
          </button>
        </div>
      </div>
    </div>
  </Transition>
  </Teleport>
</template>

<style scoped>
.sheet-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.52);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  z-index: 80;
}

.sheet-panel {
  width: 100%;
  max-width: var(--container-max);
  max-height: 92dvh;
  background: var(--bg-surface);
  border-radius: 20px 20px 0 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-top: 1px solid var(--border-subtle);
}

.sheet-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 8px;
}

.sheet-title {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
}

.close-btn {
  border-radius: 10px;
  color: var(--text-secondary);
}

.tab-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  padding: 0 16px 10px;
}

.tab-btn {
  min-height: 40px;
  border-radius: 10px;
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 700;
}

.tab-btn.active.expense {
  background: var(--danger-soft);
  color: var(--danger-text);
}

.tab-btn.active.income {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.tab-btn.active.transfer {
  background: var(--info-soft);
  color: var(--info);
}

.sheet-body {
  flex: 1;
  overflow-y: auto;
  padding: 4px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.nominal-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-radius: var(--radius-control);
  background: var(--bg-subtle);
  cursor: pointer;
}

.nominal-value {
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.text-expense {
  color: var(--danger);
}

.text-income {
  color: var(--accent-primary);
}

.text-transfer {
  color: var(--info);
}

.numpad-toggle {
  border-radius: 10px;
  background: var(--bg-surface);
  color: var(--text-secondary);
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.field-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
}

.field-hint {
  font-size: 11px;
  color: var(--text-secondary);
}

.input-ctrl {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  min-height: 44px;
  padding: 8px 10px;
  border-radius: var(--radius-control);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 14px;
}

.two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  min-width: 0;
}

.chip-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  min-height: 36px;
  max-width: 100%;
  padding: 5px 11px 5px 6px;
  border-radius: var(--radius-pill);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid transparent;
}

.chip.active {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  border-color: var(--accent-primary);
}

.chip-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.error-msg {
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--radius-control);
  background: var(--danger-soft);
  color: var(--danger-text);
  font-size: 13px;
  font-weight: 600;
}

.sheet-footer {
  display: flex;
  gap: 8px;
  padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--border-subtle);
  background: var(--bg-surface);
}

.btn-primary {
  flex: 1;
  border-radius: var(--radius-control);
  background: var(--accent-primary);
  color: #ffffff;
  font-weight: 700;
  font-size: 14px;
  padding: 0 16px;
}

.btn-primary:hover {
  background: var(--accent-primary-hover);
}

.btn-danger {
  border-radius: var(--radius-control);
  background: var(--danger-soft);
  color: var(--danger-text);
  font-weight: 700;
  font-size: 13px;
  padding: 0 14px;
  gap: 6px;
}

@media (min-width: 640px) {
  .sheet-backdrop {
    align-items: center;
    padding: 16px;
  }

  .sheet-panel {
    border-radius: 20px;
    border: 1px solid var(--border-subtle);
  }
}
</style>
