<script setup lang="ts">
import { ref, watch } from 'vue'
import RupiahInput from '@/components/RupiahInput.vue'
import { Archive, X } from 'lucide-vue-next'
import { arsipkanDompet, sesuaikanSaldoDompet, tambahDompet, ubahDompet } from '@/services/dompetService'
import type { Dompet, JenisDompet } from '@/types/models'

const props = defineProps<{
  open: boolean
  dompet: Dompet | null
  /** Saldo terhitung dompet yang sedang diubah */
  saldo: number
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const warnaPilihan = [
  '#10C088',
  '#1459D1',
  '#F59E0B',
  '#0EA5E9',
  '#00AED6',
  '#EE4D2D',
  '#8B5CF6',
  '#EC4899',
  '#64748B',
]

const nama = ref('')
const jenis = ref<JenisDompet>('bank')
const warna = ref('#10C088')
// type="number" membuat Vue mengubah isi v-model menjadi number, jadi tipenya bisa string atau number
// Mode tambah: saldo awal. Mode ubah: saldo sekarang, perubahannya dicatat sebagai penyesuaian.
const saldoText = ref<string | number>('0')
let saldoSaatDibuka = 0
const errorPesan = ref('')
const konfirmasiArsip = ref(false)
const sedangMenyimpan = ref(false)

watch(
  () => [props.open, props.dompet],
  () => {
    if (!props.open) return
    errorPesan.value = ''
    konfirmasiArsip.value = false
    if (props.dompet) {
      nama.value = props.dompet.nama
      jenis.value = props.dompet.jenis
      warna.value = props.dompet.warna
      saldoSaatDibuka = props.saldo
      saldoText.value = String(props.saldo)
    } else {
      nama.value = ''
      jenis.value = 'bank'
      warna.value = '#10C088'
      saldoText.value = '0'
    }
  },
  { immediate: true },
)

async function handleSimpan() {
  errorPesan.value = ''
  if (props.dompet && String(saldoText.value).trim() === '') {
    errorPesan.value = 'Saldo sekarang wajib diisi.'
    return
  }
  const saldoMentah = Number(saldoText.value)
  const parsedSaldo = Number.isFinite(saldoMentah) ? saldoMentah : 0

  sedangMenyimpan.value = true
  try {
    const payload = {
      nama: nama.value,
      jenis: jenis.value,
      warna: warna.value,
      saldoAwal: props.dompet ? props.dompet.saldoAwal : Math.round(parsedSaldo),
    }

    if (props.dompet) {
      await ubahDompet(props.dompet.id, payload)
      if (parsedSaldo !== saldoSaatDibuka) await sesuaikanSaldoDompet(props.dompet.id, parsedSaldo)
    } else {
      await tambahDompet(payload)
    }
    emit('close')
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal menyimpan dompet.'
  } finally {
    sedangMenyimpan.value = false
  }
}

async function handleArsip() {
  if (!props.dompet || props.dompet.permanen) return
  if (!konfirmasiArsip.value) {
    konfirmasiArsip.value = true
    return
  }

  sedangMenyimpan.value = true
  try {
    await arsipkanDompet(props.dompet.id)
    emit('close')
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal mengarsipkan dompet.'
  } finally {
    sedangMenyimpan.value = false
  }
}
</script>

<template>
  <Teleport to="body">
  <Transition name="sheet">
    <div v-if="open" class="modal-backdrop" @click.self="emit('close')">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-label="Form Dompet">
        <div class="modal-head">
          <h2 class="modal-title">{{ dompet ? 'Ubah Dompet' : 'Tambah Dompet' }}</h2>
          <button type="button" class="close-btn tap-target" aria-label="Tutup" @click="emit('close')">
            <X :size="20" />
          </button>
        </div>

        <form class="modal-body" @submit.prevent="handleSimpan">
          <div class="field-group">
            <label class="field-label" for="dompet-nama">Nama Dompet</label>
            <input
              id="dompet-nama"
              v-model="nama"
              type="text"
              required
              placeholder="Contoh: BCA, OVO, Celengan..."
              class="input-ctrl"
            />
          </div>

          <div class="field-group">
            <label class="field-label" for="dompet-jenis">Jenis</label>
            <select
              id="dompet-jenis"
              v-model="jenis"
              class="input-ctrl"
              :disabled="Boolean(dompet?.permanen)"
            >
              <option value="tunai">Tunai</option>
              <option value="bank">Bank</option>
              <option value="ewallet">E-Wallet</option>
              <option value="lainnya">Lainnya</option>
            </select>
          </div>

          <div class="field-group">
            <label class="field-label" for="dompet-saldo">
              {{ dompet ? 'Saldo Sekarang (Rp)' : 'Saldo Awal (Rp)' }}
            </label>
            <RupiahInput
              id="dompet-saldo"
              v-model="saldoText"
              class="input-ctrl num-tabular"
              allow-negative
            />
            <span class="field-hint">
              {{
                dompet
                  ? 'Perubahan saldo dicatat di Riwayat sebagai Penyesuaian Saldo, bukan pemasukan atau pengeluaran.'
                  : 'Uang yang ada di dompet ini saat mulai dicatat.'
              }}
            </span>
          </div>

          <div class="field-group">
            <span class="field-label">Warna</span>
            <div class="swatch-row">
              <button
                v-for="w in warnaPilihan"
                :key="w"
                type="button"
                class="swatch-btn"
                :class="{ active: warna === w }"
                :style="{ backgroundColor: w }"
                :aria-label="`Pilih warna ${w}`"
                @click="warna = w"
              ></button>
            </div>
          </div>

          <p v-if="dompet?.permanen" class="field-hint">
            Dompet Tunai bersifat permanen sehingga tidak dapat dihapus atau diarsipkan.
          </p>

          <p v-if="errorPesan" class="error-msg" role="alert">{{ errorPesan }}</p>

          <div class="modal-actions">
            <button
              v-if="dompet && !dompet.permanen"
              type="button"
              class="btn-danger tap-target"
              :disabled="sedangMenyimpan"
              @click="handleArsip"
            >
              <Archive :size="17" />
              <span>{{ konfirmasiArsip ? 'Yakin Arsipkan?' : 'Arsipkan' }}</span>
            </button>

            <button type="submit" class="btn-primary tap-target" :disabled="sedangMenyimpan">
              {{ dompet ? 'Simpan Perubahan' : 'Tambah Dompet' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Transition>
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
  background: var(--bg-surface);
  border-radius: 20px 20px 0 0;
  border-top: 1px solid var(--border-subtle);
  overflow: hidden;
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

.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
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

.swatch-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.swatch-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 3px solid transparent;
}

.swatch-btn.active {
  border-color: var(--text-primary);
  transform: scale(1.08);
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
