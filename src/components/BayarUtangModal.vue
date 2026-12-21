<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { tambahPembayaran, type StatusUtang } from '@/services/utangService'
import { formatRupiah, getTodayIso } from '@/utils/format'
import type { Dompet } from '@/types/models'

const props = defineProps<{
  open: boolean
  status: StatusUtang | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { data: daftarDompet } = useLiveQuery<Dompet[]>(
  () => db.dompet.filter((d) => d.deletedAt === null).sortBy('urutan'),
  [],
)

// type="number" membuat Vue mengubah isi v-model menjadi number, jadi tipenya bisa string atau number
const nominal = ref<string | number>('')
const tanggal = ref(getTodayIso())
const catatan = ref('')
const pengaruhiSaldo = ref(false)
const dompetId = ref('')
const errorPesan = ref('')
const sedangMenyimpan = ref(false)

const adalahHutang = computed(() => props.status?.utang.jenis === 'hutang')
const judul = computed(() => (adalahHutang.value ? 'Bayar Hutang' : 'Terima Pembayaran'))

watch(
  () => [props.open, props.status],
  () => {
    if (!props.open || !props.status) return
    errorPesan.value = ''
    nominal.value = props.status.sisa
    tanggal.value = getTodayIso()
    catatan.value = ''
    // Mengikuti pilihan saat catatan dibuat, supaya konsisten
    pengaruhiSaldo.value = props.status.utang.pengaruhiSaldo
    dompetId.value = props.status.utang.dompetId ?? ''
  },
  { immediate: true },
)

watch([pengaruhiSaldo, daftarDompet], () => {
  if (pengaruhiSaldo.value && !dompetId.value && daftarDompet.value.length > 0) {
    dompetId.value = daftarDompet.value[0]!.id
  }
})

async function handleSimpan() {
  if (!props.status) return
  errorPesan.value = ''
  const mentah = Number(nominal.value)
  sedangMenyimpan.value = true
  try {
    await tambahPembayaran({
      utangId: props.status.utang.id,
      nominal: Number.isFinite(mentah) ? mentah : 0,
      tanggal: tanggal.value,
      catatan: catatan.value,
      pengaruhiSaldo: pengaruhiSaldo.value,
      dompetId: pengaruhiSaldo.value ? dompetId.value || null : null,
    })
    emit('close')
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal menyimpan pembayaran.'
  } finally {
    sedangMenyimpan.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open && status" class="modal-backdrop" @click.self="emit('close')">
      <div class="modal-panel" role="dialog" aria-modal="true" :aria-label="judul">
        <div class="modal-head">
          <h2 class="modal-title">{{ judul }}</h2>
          <button type="button" class="close-btn tap-target" aria-label="Tutup" @click="emit('close')">
            <X :size="20" />
          </button>
        </div>

        <form class="modal-body" @submit.prevent="handleSimpan">
          <p class="ringkas">
            {{ status.utang.nama }} · sisa
            <strong class="num-tabular">{{ formatRupiah(status.sisa) }}</strong>
            dari {{ formatRupiah(status.utang.nominal) }}
          </p>

          <div class="field-group">
            <label class="field-label" for="bayar-nominal">Nominal (Rp)</label>
            <input
              id="bayar-nominal"
              v-model="nominal"
              type="number"
              inputmode="numeric"
              min="1"
              :max="status.sisa"
              step="1"
              required
              class="input-ctrl num-tabular"
            />
            <span class="field-hint">Boleh dicicil. Isi sebagian untuk pembayaran bertahap.</span>
          </div>

          <div class="field-group">
            <label class="field-label" for="bayar-tanggal">Tanggal</label>
            <input id="bayar-tanggal" v-model="tanggal" type="date" required class="input-ctrl" />
          </div>

          <div class="field-group">
            <label class="field-label" for="bayar-catatan">Catatan (opsional)</label>
            <input id="bayar-catatan" v-model="catatan" type="text" maxlength="200" class="input-ctrl" />
          </div>

          <label class="opsi-saldo">
            <input v-model="pengaruhiSaldo" type="checkbox" />
            <span>Ikut ubah saldo dompet</span>
          </label>

          <div v-if="pengaruhiSaldo" class="field-group">
            <label class="field-label" for="bayar-dompet">Dompet</label>
            <select id="bayar-dompet" v-model="dompetId" class="input-ctrl">
              <option v-for="d in daftarDompet" :key="d.id" :value="d.id">{{ d.nama }}</option>
            </select>
            <span class="field-hint">
              {{
                adalahHutang
                  ? 'Saldo dompet berkurang sebesar nominal.'
                  : 'Saldo dompet bertambah sebesar nominal.'
              }}
            </span>
          </div>

          <p v-if="errorPesan" class="error-msg" role="alert">{{ errorPesan }}</p>

          <div class="modal-actions">
            <button type="submit" class="btn-primary tap-target" :disabled="sedangMenyimpan">
              {{ adalahHutang ? 'Catat Pembayaran' : 'Catat Penerimaan' }}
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

.ringkas {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.ringkas strong {
  color: var(--text-primary);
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
