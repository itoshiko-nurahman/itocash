<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Trash2, X } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { hapusUtang, tambahUtang, ubahUtang } from '@/services/utangService'
import { getTodayIso } from '@/utils/format'
import type { Dompet, JenisUtang, Utang } from '@/types/models'

const props = defineProps<{
  open: boolean
  /** Catatan yang diubah; null untuk catatan baru */
  utang: Utang | null
  /** Nama awal untuk catatan baru (mis. dari kartu orang) */
  namaAwal?: string
  /** Daftar nama orang yang sudah pernah dicatat, untuk saran pengisian */
  saranNama?: string[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { data: daftarDompet } = useLiveQuery<Dompet[]>(
  () => db.dompet.filter((d) => d.deletedAt === null).sortBy('urutan'),
  [],
)

const jenis = ref<JenisUtang>('hutang')
const nama = ref('')
// type="number" membuat Vue mengubah isi v-model menjadi number, jadi tipenya bisa string atau number
const nominal = ref<string | number>('')
const tanggal = ref(getTodayIso())
const jatuhTempo = ref('')
const catatan = ref('')
const pengaruhiSaldo = ref(false)
const dompetId = ref('')
const errorPesan = ref('')
const konfirmasiHapus = ref(false)
const sedangMenyimpan = ref(false)

watch(
  () => [props.open, props.utang],
  () => {
    if (!props.open) return
    errorPesan.value = ''
    konfirmasiHapus.value = false
    if (props.utang) {
      jenis.value = props.utang.jenis
      nama.value = props.utang.nama
      nominal.value = props.utang.nominal
      tanggal.value = props.utang.tanggal
      jatuhTempo.value = props.utang.jatuhTempo ?? ''
      catatan.value = props.utang.catatan
      pengaruhiSaldo.value = props.utang.pengaruhiSaldo
      dompetId.value = props.utang.dompetId ?? ''
    } else {
      jenis.value = 'hutang'
      nama.value = props.namaAwal ?? ''
      nominal.value = ''
      tanggal.value = getTodayIso()
      jatuhTempo.value = ''
      catatan.value = ''
      pengaruhiSaldo.value = false
      dompetId.value = ''
    }
  },
  { immediate: true },
)

// Saat opsi saldo dinyalakan dan belum ada dompet terpilih, pilih dompet pertama (biasanya Tunai)
watch([pengaruhiSaldo, daftarDompet], () => {
  if (pengaruhiSaldo.value && !dompetId.value && daftarDompet.value.length > 0) {
    dompetId.value = daftarDompet.value[0]!.id
  }
})

const petunjukSaldo = computed(() =>
  jenis.value === 'hutang'
    ? 'Saldo dompet bertambah sebesar nominal (uang pinjaman masuk).'
    : 'Saldo dompet berkurang sebesar nominal (uang dipinjamkan keluar).',
)

async function handleSimpan() {
  errorPesan.value = ''
  const mentah = Number(nominal.value)
  sedangMenyimpan.value = true
  try {
    const payload = {
      jenis: jenis.value,
      nama: nama.value,
      nominal: Number.isFinite(mentah) ? mentah : 0,
      tanggal: tanggal.value,
      jatuhTempo: jatuhTempo.value || null,
      catatan: catatan.value,
      pengaruhiSaldo: pengaruhiSaldo.value,
      dompetId: pengaruhiSaldo.value ? dompetId.value || null : null,
    }
    if (props.utang) await ubahUtang(props.utang.id, payload)
    else await tambahUtang(payload)
    emit('close')
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal menyimpan catatan.'
  } finally {
    sedangMenyimpan.value = false
  }
}

async function handleHapus() {
  if (!props.utang) return
  if (!konfirmasiHapus.value) {
    konfirmasiHapus.value = true
    return
  }
  sedangMenyimpan.value = true
  try {
    await hapusUtang(props.utang.id)
    emit('close')
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal menghapus catatan.'
  } finally {
    sedangMenyimpan.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="modal-backdrop" @click.self="emit('close')">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-label="Form Hutang Piutang">
        <div class="modal-head">
          <h2 class="modal-title">{{ utang ? 'Ubah Catatan' : 'Catat Hutang Piutang' }}</h2>
          <button type="button" class="close-btn tap-target" aria-label="Tutup" @click="emit('close')">
            <X :size="20" />
          </button>
        </div>

        <form class="modal-body" @submit.prevent="handleSimpan">
          <div class="segmen" role="tablist" aria-label="Jenis catatan">
            <button
              type="button"
              class="segmen-btn"
              :class="{ aktif: jenis === 'hutang' }"
              @click="jenis = 'hutang'"
            >
              Hutang saya
            </button>
            <button
              type="button"
              class="segmen-btn"
              :class="{ aktif: jenis === 'piutang' }"
              @click="jenis = 'piutang'"
            >
              Piutang saya
            </button>
          </div>
          <p class="field-hint">
            {{
              jenis === 'hutang'
                ? 'Hutang: uang yang kamu pinjam dari orang lain.'
                : 'Piutang: uang yang kamu pinjamkan ke orang lain.'
            }}
          </p>

          <div class="field-group">
            <label class="field-label" for="utang-nama">Nama orang</label>
            <input
              id="utang-nama"
              v-model="nama"
              type="text"
              required
              maxlength="80"
              list="utang-saran-nama"
              placeholder="Contoh: Budi, Ibu Kos, Koperasi"
              class="input-ctrl"
            />
            <datalist id="utang-saran-nama">
              <option v-for="n in saranNama ?? []" :key="n" :value="n" />
            </datalist>
          </div>

          <div class="field-group">
            <label class="field-label" for="utang-nominal">Nominal (Rp)</label>
            <input
              id="utang-nominal"
              v-model="nominal"
              type="number"
              inputmode="numeric"
              min="1"
              step="1"
              required
              class="input-ctrl num-tabular"
            />
          </div>

          <div class="baris-dua">
            <div class="field-group">
              <label class="field-label" for="utang-tanggal">Tanggal</label>
              <input id="utang-tanggal" v-model="tanggal" type="date" required class="input-ctrl" />
            </div>
            <div class="field-group">
              <label class="field-label" for="utang-tempo">Jatuh tempo (opsional)</label>
              <input id="utang-tempo" v-model="jatuhTempo" type="date" class="input-ctrl" />
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="utang-catatan">Catatan (opsional)</label>
            <input
              id="utang-catatan"
              v-model="catatan"
              type="text"
              maxlength="200"
              placeholder="Contoh: pinjam buat bayar kos"
              class="input-ctrl"
            />
          </div>

          <label class="opsi-saldo">
            <input v-model="pengaruhiSaldo" type="checkbox" />
            <span>Ikut ubah saldo dompet</span>
          </label>

          <div v-if="pengaruhiSaldo" class="field-group">
            <label class="field-label" for="utang-dompet">Dompet</label>
            <select id="utang-dompet" v-model="dompetId" class="input-ctrl">
              <option v-for="d in daftarDompet" :key="d.id" :value="d.id">{{ d.nama }}</option>
            </select>
            <span class="field-hint">{{ petunjukSaldo }}</span>
          </div>
          <p v-else class="field-hint">Tanpa opsi ini, catatan hanya mengingatkan dan saldo dompet tidak berubah.</p>

          <p v-if="errorPesan" class="error-msg" role="alert">{{ errorPesan }}</p>

          <div class="modal-actions">
            <button
              v-if="utang"
              type="button"
              class="btn-danger tap-target"
              :disabled="sedangMenyimpan"
              @click="handleHapus"
            >
              <Trash2 :size="17" />
              <span>{{ konfirmasiHapus ? 'Yakin Hapus?' : 'Hapus' }}</span>
            </button>
            <button type="submit" class="btn-primary tap-target" :disabled="sedangMenyimpan">
              {{ utang ? 'Simpan Perubahan' : 'Simpan Catatan' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.52);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  z-index: 80;
}

.modal-panel {
  width: 100%;
  max-width: var(--container-max);
  max-height: 92vh;
  overflow-y: auto;
  background: var(--bg-surface);
  border-radius: 20px 20px 0 0;
  border-top: 1px solid var(--border-subtle);
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 8px;
}

.modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
}

.close-btn {
  border-radius: 10px;
  color: var(--text-secondary);
}

.modal-body {
  padding: 4px 16px calc(16px + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.segmen {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 4px;
  border-radius: var(--radius-control);
  background: var(--bg-subtle);
}

.segmen-btn {
  min-height: 40px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-secondary);
}

.segmen-btn.aktif {
  background: var(--accent-primary);
  color: #ffffff;
}

.baris-dua {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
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
  margin: 0;
  font-size: 11px;
  color: var(--text-secondary);
}

.input-ctrl {
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border-radius: var(--radius-control);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 14px;
}

.opsi-saldo {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  font-weight: 600;
  min-height: 44px;
}

.opsi-saldo input {
  width: 18px;
  height: 18px;
  accent-color: var(--accent-primary);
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

.modal-actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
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
  .modal-backdrop {
    align-items: center;
    padding: 16px;
  }

  .modal-panel {
    border-radius: 20px;
    border: 1px solid var(--border-subtle);
  }
}
</style>
