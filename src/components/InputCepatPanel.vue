<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import RupiahInput from '@/components/RupiahInput.vue'
import { Sparkles, Trash2 } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { useToast } from '@/composables/useToast'
import { cekPeringatanAnggaran } from '@/services/anggaranService'
import { parseInputCepat, type DrafInputCepat } from '@/services/inputCepat'
import { simpanBanyakTransaksi } from '@/services/transaksiService'
import { formatRupiah, getTodayIso } from '@/utils/format'
import type { AturanInputCepat, Dompet, Kategori } from '@/types/models'

const emit = defineEmits<{
  (e: 'saved'): void
}>()

const { tampilkanToast } = useToast()

const { data: daftarDompet } = useLiveQuery<Dompet[]>(
  () => db.dompet.filter((d) => d.deletedAt === null).sortBy('urutan'),
  [],
)

const { data: daftarKategori } = useLiveQuery<Kategori[]>(
  () => db.kategori.filter((k) => k.deletedAt === null).sortBy('urutan'),
  [],
)

const { data: daftarAturan } = useLiveQuery<AturanInputCepat[]>(
  () => db.aturanInputCepat.filter((a) => a.deletedAt === null).toArray(),
  [],
)

const teksInput = ref('')
const drafList = ref<DrafInputCepat[]>([])
const errorPesan = ref('')
const sedangMenyimpan = ref(false)

const kategoriPengeluaran = computed(() => {
  const induk = daftarKategori.value.filter((k) => k.jenis === 'pengeluaran' && k.indukId === null)
  return induk.map((parent) => ({
    induk: parent,
    sub: daftarKategori.value.filter((k) => k.indukId === parent.id),
  }))
})

const totalNominal = computed(() =>
  drafList.value.reduce((acc, d) => acc + (Number(d.nominal) || 0), 0),
)

watch([teksInput, daftarAturan, daftarKategori], () => {
  errorPesan.value = ''
  if (!teksInput.value.trim()) {
    drafList.value = []
    return
  }
  const defaultDompet = daftarDompet.value[0]?.id ?? 'dompet-tunai'
  drafList.value = parseInputCepat(teksInput.value, {
    aturan: daftarAturan.value,
    kategori: daftarKategori.value,
    dompetDefaultId: defaultDompet,
    tanggal: getTodayIso(),
  })
})

function hapusDraf(id: string) {
  drafList.value = drafList.value.filter((d) => d.id !== id)
}

async function simpanSemua() {
  if (drafList.value.length === 0) return
  errorPesan.value = ''
  sedangMenyimpan.value = true
  try {
    const now = new Date()
    const jam = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const tanggalCek = drafList.value[0]?.tanggal ?? getTodayIso()
    const kategoriIds = drafList.value.map((d) => d.kategoriId)
    await simpanBanyakTransaksi(
      drafList.value.map((d) => ({
        jenis: d.jenis,
        nominal: Math.round(Number(d.nominal) || 0),
        tanggal: d.tanggal,
        waktu: jam,
        dompetId: d.dompetId,
        kategoriId: d.kategoriId,
        catatan: d.catatan,
        sumber: 'input-cepat',
      })),
    )
    const peringatan = await cekPeringatanAnggaran(tanggalCek.slice(0, 7), kategoriIds)
    if (peringatan) {
      tampilkanToast(peringatan.pesan, peringatan.status === 'melebihi' ? 'danger' : 'warning')
    }
    teksInput.value = ''
    drafList.value = []
    emit('saved')
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal menyimpan draf input cepat.'
  } finally {
    sedangMenyimpan.value = false
  }
}
</script>

<template>
  <div class="quick-box">
    <div class="quick-head">
      <span class="quick-title">
        <Sparkles :size="15" />
        <span>Input Cepat (1 baris)</span>
      </span>
      <span class="quick-hint">Pisah item pakai koma</span>
    </div>

    <input
      v-model="teksInput"
      type="text"
      class="quick-input"
      placeholder="ke cafe beli es teh 5k, nasi goreng 10, ada parkir"
      aria-label="Input cepat satu baris"
    />

    <p v-if="teksInput.trim() && drafList.length === 0" class="quick-empty">
      Belum ada nominal terdeteksi. Contoh: <em>es teh 5k, nasi goreng 10, ada parkir</em>.
    </p>

    <div v-if="drafList.length > 0" class="draft-list">
      <div v-for="draf in drafList" :key="draf.id" class="draft-card">
        <div class="draft-top">
          <input
            v-model="draf.catatan"
            type="text"
            class="draft-ctrl draft-note"
            aria-label="Catatan draf"
          />
          <button
            type="button"
            class="draft-del tap-target"
            aria-label="Hapus draf"
            @click="hapusDraf(draf.id)"
          >
            <Trash2 :size="15" />
          </button>
        </div>

        <div class="draft-grid">
          <RupiahInput
            :model-value="draf.nominal"
            @update:model-value="(v: string) => (draf.nominal = Number(v) || 0)"
            class="draft-ctrl num-tabular"
            aria-label="Nominal draf"
          />

          <select v-model="draf.dompetId" class="draft-ctrl" aria-label="Dompet draf">
            <option v-for="dompet in daftarDompet" :key="dompet.id" :value="dompet.id">
              {{ dompet.nama }}
            </option>
          </select>
        </div>

        <select v-model="draf.kategoriId" class="draft-ctrl" aria-label="Kategori draf">
          <template v-for="grup in kategoriPengeluaran" :key="grup.induk.id">
            <optgroup v-if="grup.sub.length > 0" :label="grup.induk.nama">
              <option :value="grup.induk.id">{{ grup.induk.nama }} (Umum)</option>
              <option v-for="sub in grup.sub" :key="sub.id" :value="sub.id">
                {{ sub.nama }}
              </option>
            </optgroup>
            <option v-else :value="grup.induk.id">{{ grup.induk.nama }}</option>
          </template>
        </select>
      </div>

      <p v-if="errorPesan" class="error-msg" role="alert">{{ errorPesan }}</p>

      <button
        type="button"
        class="save-all-btn tap-target num-tabular"
        :disabled="sedangMenyimpan"
        @click="simpanSemua"
      >
        Simpan Semua ({{ drafList.length }} item · {{ formatRupiah(totalNominal) }})
      </button>
    </div>
  </div>
</template>

<style scoped>
.quick-box {
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-control);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.quick-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.quick-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 800;
  color: var(--accent-primary-text);
}

.quick-hint {
  font-size: 11px;
  color: var(--text-secondary);
}

.quick-input {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  min-height: 44px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 13px;
}

.quick-empty {
  margin: 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.draft-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.draft-card {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.draft-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.draft-note {
  flex: 1;
  font-weight: 600;
}

.draft-del {
  min-width: 36px;
  min-height: 36px;
  border-radius: 8px;
  color: var(--danger);
  flex-shrink: 0;
}

.draft-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  min-width: 0;
}

.draft-ctrl {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  min-height: 38px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 13px;
}

.save-all-btn {
  width: 100%;
  border-radius: 10px;
  background: var(--accent-primary);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  padding: 0 12px;
}

.save-all-btn:hover {
  background: var(--accent-primary-hover);
}

.error-msg {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--danger-soft);
  color: var(--danger-text);
  font-size: 12px;
  font-weight: 600;
}
</style>
