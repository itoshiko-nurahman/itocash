<script setup lang="ts">
import { computed, ref } from 'vue'
import RupiahInput from '@/components/RupiahInput.vue'
import { Archive, ArrowDownLeft, ArrowUpRight, Pencil, Plus, X } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import {
  arsipkanTargetTabungan,
  catatSetoranTabungan,
  hitungProgresTarget,
  tambahTargetTabungan,
  ubahTargetTabungan,
} from '@/services/tabunganService'
import { formatRupiah, formatTanggalPendek, getTodayIso } from '@/utils/format'
import type { SetoranTabungan, TargetTabungan } from '@/types/models'

const { data: daftarTarget } = useLiveQuery<TargetTabungan[]>(
  () => db.targetTabungan.filter((t) => t.deletedAt === null).toArray(),
  [],
)

const { data: daftarSetoran } = useLiveQuery<SetoranTabungan[]>(
  () => db.setoranTabungan.filter((s) => s.deletedAt === null).toArray(),
  [],
)

const progresList = computed(() =>
  daftarTarget.value.map((t) => hitungProgresTarget(t, daftarSetoran.value)),
)

const totalTerkumpul = computed(() =>
  progresList.value.reduce((acc, item) => acc + item.terkumpul, 0),
)

// Modal tambah/ubah target
const targetModalOpen = ref(false)
const editingTarget = ref<TargetTabungan | null>(null)
const formNama = ref('')
// type="number" membuat Vue mengubah isi v-model jadi number, jadi ref bertipe string | number
const formNominal = ref<string | number>('')
const formSetoranAwal = ref<string | number>('')
const formTenggat = ref('')
const formWarna = ref('#10C088')
const targetError = ref('')
const konfirmasiArsip = ref(false)

const warnaPilihan = ['#10C088', '#1459D1', '#F59E0B', '#EC4899', '#8B5CF6', '#0EA5E9']

function bukaTambahTarget() {
  editingTarget.value = null
  formNama.value = ''
  formNominal.value = ''
  formSetoranAwal.value = ''
  formTenggat.value = ''
  formWarna.value = '#10C088'
  targetError.value = ''
  konfirmasiArsip.value = false
  targetModalOpen.value = true
}

function bukaUbahTarget(target: TargetTabungan) {
  editingTarget.value = target
  formNama.value = target.nama
  formNominal.value = String(target.targetNominal)
  formTenggat.value = target.tenggat ?? ''
  formWarna.value = target.warna || '#10C088'
  targetError.value = ''
  konfirmasiArsip.value = false
  targetModalOpen.value = true
}

async function handleSimpanTarget() {
  targetError.value = ''
  const nominal = Number(String(formNominal.value).replace(/[^\d]/g, '')) || 0
  try {
    const payload = {
      nama: formNama.value,
      targetNominal: nominal,
      tenggat: formTenggat.value || null,
      warna: formWarna.value,
    }
    if (editingTarget.value) {
      await ubahTargetTabungan(editingTarget.value.id, payload)
    } else {
      await tambahTargetTabungan({
        ...payload,
        setoranAwal: Number(String(formSetoranAwal.value).replace(/[^\d]/g, '')) || 0,
      })
    }
    targetModalOpen.value = false
  } catch (err) {
    targetError.value = err instanceof Error ? err.message : 'Gagal menyimpan target.'
  }
}

async function handleArsipTarget() {
  if (!editingTarget.value) return
  if (!konfirmasiArsip.value) {
    konfirmasiArsip.value = true
    return
  }
  await arsipkanTargetTabungan(editingTarget.value.id)
  targetModalOpen.value = false
}

// Modal setor / tarik
const setoranModalOpen = ref(false)
const setoranTarget = ref<TargetTabungan | null>(null)
const setoranJenis = ref<'setor' | 'tarik'>('setor')
const setoranNominal = ref<string | number>('')
const setoranTanggal = ref(getTodayIso())
const setoranCatatan = ref('')
const setoranError = ref('')

function bukaModalSetoran(target: TargetTabungan, jenis: 'setor' | 'tarik') {
  setoranTarget.value = target
  setoranJenis.value = jenis
  setoranNominal.value = ''
  setoranTanggal.value = getTodayIso()
  setoranCatatan.value = ''
  setoranError.value = ''
  setoranModalOpen.value = true
}

async function handleSimpanSetoran() {
  if (!setoranTarget.value) return
  setoranError.value = ''
  const nominal = Number(String(setoranNominal.value).replace(/[^\d]/g, '')) || 0
  try {
    await catatSetoranTabungan({
      targetId: setoranTarget.value.id,
      jenis: setoranJenis.value,
      nominal,
      tanggal: setoranTanggal.value,
      catatan: setoranCatatan.value,
    })
    setoranModalOpen.value = false
  } catch (err) {
    setoranError.value = err instanceof Error ? err.message : 'Gagal mencatat setoran.'
  }
}

const riwayatTerbukaId = ref<string | null>(null)
function toggleRiwayat(targetId: string) {
  riwayatTerbukaId.value = riwayatTerbukaId.value === targetId ? null : targetId
}
</script>

<template>
  <div class="tabungan-page">
    <div class="page-head">
      <h1 class="page-title">Target Tabungan</h1>
      <button type="button" class="add-btn tap-target" @click="bukaTambahTarget">
        <Plus :size="17" />
        <span>Tambah</span>
      </button>
    </div>

    <section class="card total-card">
      <span class="total-label">Total Dana Tabungan Terkumpul</span>
      <div class="total-value num-tabular">{{ formatRupiah(totalTerkumpul) }}</div>
      <span class="total-note">Uangnya tetap di dompetmu, tapi tidak dihitung sebagai "Bisa dipakai" di Beranda.</span>
    </section>

    <div v-if="progresList.length === 0" class="card empty-card">
      <p class="muted" style="margin: 0; font-size: 13px">
        Belum ada target tabungan. Ketuk <strong>Tambah</strong> untuk membuat target pertamamu.
      </p>
    </div>

    <section v-for="item in progresList" :key="item.target.id" class="card target-card">
      <div class="target-top">
        <div class="target-title-wrap">
          <span class="target-dot" :style="{ backgroundColor: item.target.warna }"></span>
          <div class="target-meta">
            <div class="target-name">{{ item.target.nama }}</div>
            <div class="target-deadline">
              {{
                item.target.tenggat
                  ? `Tenggat ${formatTanggalPendek(item.target.tenggat)}`
                  : 'Tanpa tenggat'
              }}
            </div>
          </div>
        </div>

        <button
          type="button"
          class="mini-btn tap-target"
          :aria-label="`Ubah target ${item.target.nama}`"
          @click="bukaUbahTarget(item.target)"
        >
          <Pencil :size="15" />
        </button>
      </div>

      <div class="target-nums num-tabular">
        <div>
          <strong class="collected">{{ formatRupiah(item.terkumpul) }}</strong>
          <span class="muted"> / {{ formatRupiah(item.target.targetNominal) }}</span>
        </div>
        <span class="pct-pill" :class="{ done: item.tercapai }">{{ item.persen }}%</span>
      </div>

      <div class="bar-track">
        <div
          class="bar-fill"
          :style="{ width: `${item.persen}%`, backgroundColor: item.target.warna }"
        ></div>
      </div>

      <div class="target-foot num-tabular">
        <span v-if="item.tercapai" class="done-text">Target tercapai!</span>
        <span v-else class="muted">Kurang {{ formatRupiah(item.sisaKurang) }}</span>

        <button
          v-if="item.riwayat.length > 0"
          type="button"
          class="history-toggle"
          @click="toggleRiwayat(item.target.id)"
        >
          {{ riwayatTerbukaId === item.target.id ? 'Tutup riwayat' : `Riwayat (${item.riwayat.length})` }}
        </button>
      </div>

      <div class="action-row">
        <button
          type="button"
          class="btn-setor tap-target"
          @click="bukaModalSetoran(item.target, 'setor')"
        >
          <ArrowDownLeft :size="15" />
          <span>Setor</span>
        </button>
        <button
          type="button"
          class="btn-tarik tap-target"
          :disabled="item.terkumpul <= 0"
          @click="bukaModalSetoran(item.target, 'tarik')"
        >
          <ArrowUpRight :size="15" />
          <span>Tarik</span>
        </button>
      </div>

      <div v-if="riwayatTerbukaId === item.target.id" class="setoran-list">
        <div v-for="s in item.riwayat" :key="s.id" class="setoran-row">
          <div class="setoran-info">
            <span class="setoran-date">{{ formatTanggalPendek(s.tanggal) }}</span>
            <span v-if="s.catatan" class="setoran-note">{{ s.catatan }}</span>
          </div>
          <span class="num-tabular setoran-amt" :class="s.nominal >= 0 ? 'amt-in' : 'amt-out'">
            {{ formatRupiah(s.nominal, { tampilkanTanda: true }) }}
          </span>
        </div>
      </div>
    </section>

    <!-- Modal Tambah / Ubah Target -->
    <Teleport to="body">
    <Transition name="sheet">
      <div v-if="targetModalOpen" class="modal-backdrop" @click.self="targetModalOpen = false">
        <div class="modal-panel" role="dialog" aria-modal="true" aria-label="Form Target Tabungan">
          <div class="modal-head">
            <h2 class="modal-title">
              {{ editingTarget ? 'Ubah Target Tabungan' : 'Tambah Target Tabungan' }}
            </h2>
            <button
              type="button"
              class="mini-btn tap-target"
              aria-label="Tutup"
              @click="targetModalOpen = false"
            >
              <X :size="20" />
            </button>
          </div>

          <form class="modal-body" @submit.prevent="handleSimpanTarget">
            <div class="field-group">
              <label class="field-label" for="tgt-nama">Nama Target</label>
              <input
                id="tgt-nama"
                v-model="formNama"
                type="text"
                required
                placeholder="Contoh: Uang Skripsi, Dana Darurat..."
                class="input-ctrl"
              />
            </div>

            <div class="field-group">
              <label class="field-label" for="tgt-nom">Nominal Target (Rp)</label>
              <RupiahInput
                id="tgt-nom"
                v-model="formNominal"
                required
                class="input-ctrl num-tabular"
              />
            </div>

            <div v-if="!editingTarget" class="field-group">
              <label class="field-label" for="tgt-awal">Sudah disisihkan sekarang (Rp, opsional)</label>
              <RupiahInput id="tgt-awal" v-model="formSetoranAwal" class="input-ctrl num-tabular" />
            </div>

            <div class="field-group">
              <label class="field-label" for="tgt-tenggat">Tenggat (opsional)</label>
              <input id="tgt-tenggat" v-model="formTenggat" type="date" class="input-ctrl" />
            </div>

            <div class="field-group">
              <span class="field-label">Warna</span>
              <div class="swatch-row">
                <button
                  v-for="w in warnaPilihan"
                  :key="w"
                  type="button"
                  class="swatch-btn"
                  :class="{ active: formWarna === w }"
                  :style="{ backgroundColor: w }"
                  :aria-label="`Pilih warna ${w}`"
                  @click="formWarna = w"
                ></button>
              </div>
            </div>

            <p v-if="targetError" class="error-msg" role="alert">{{ targetError }}</p>

            <div class="modal-actions">
              <button
                v-if="editingTarget"
                type="button"
                class="btn-danger tap-target"
                @click="handleArsipTarget"
              >
                <Archive :size="16" />
                <span>{{ konfirmasiArsip ? 'Yakin Arsipkan?' : 'Arsipkan' }}</span>
              </button>
              <button type="submit" class="btn-primary tap-target">
                {{ editingTarget ? 'Simpan Perubahan' : 'Simpan Target' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Transition>
    </Teleport>

    <!-- Modal Setor / Tarik -->
    <Teleport to="body">
    <Transition name="sheet">
      <div v-if="setoranModalOpen" class="modal-backdrop" @click.self="setoranModalOpen = false">
        <div class="modal-panel" role="dialog" aria-modal="true" aria-label="Catat Setoran Tabungan">
          <div class="modal-head">
            <h2 class="modal-title">
              {{ setoranJenis === 'setor' ? 'Setor ke' : 'Tarik dari' }} {{ setoranTarget?.nama }}
            </h2>
            <button
              type="button"
              class="mini-btn tap-target"
              aria-label="Tutup"
              @click="setoranModalOpen = false"
            >
              <X :size="20" />
            </button>
          </div>

          <form class="modal-body" @submit.prevent="handleSimpanSetoran">
            <div class="field-group">
              <label class="field-label" for="setor-nom">Nominal (Rp)</label>
              <RupiahInput
                id="setor-nom"
                v-model="setoranNominal"
                required
                class="input-ctrl num-tabular"
              />
            </div>

            <div class="field-group">
              <label class="field-label" for="setor-tgl">Tanggal</label>
              <input id="setor-tgl" v-model="setoranTanggal" type="date" class="input-ctrl" />
            </div>

            <div class="field-group">
              <label class="field-label" for="setor-cat">Catatan (opsional)</label>
              <input
                id="setor-cat"
                v-model="setoranCatatan"
                type="text"
                placeholder="Contoh: Sisihkan honor bulan ini"
                class="input-ctrl"
              />
            </div>

            <p v-if="setoranError" class="error-msg" role="alert">{{ setoranError }}</p>

            <button type="submit" class="btn-primary tap-target">
              {{ setoranJenis === 'setor' ? 'Simpan Setoran' : 'Simpan Penarikan' }}
            </button>
          </form>
        </div>
      </div>
    </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.tabungan-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.add-btn {
  padding: 0 14px;
  border-radius: var(--radius-pill);
  background: var(--accent-primary);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  gap: 6px;
}

.total-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.total-label {
  font-size: 13px;
  color: var(--text-secondary);
  font-weight: 600;
}

.total-value {
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.total-note {
  font-size: 11px;
  color: var(--text-secondary);
}

.empty-card {
  text-align: center;
  padding: 20px 16px;
}

.target-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.target-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.target-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.target-dot {
  width: 10px;
  height: 32px;
  border-radius: 6px;
  flex-shrink: 0;
}

.target-meta {
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.target-name {
  font-size: 15px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.target-deadline {
  font-size: 12px;
  color: var(--text-secondary);
}

.mini-btn {
  min-width: 38px;
  min-height: 38px;
  border-radius: 8px;
  color: var(--text-secondary);
  flex-shrink: 0;
}

.target-nums {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}

.collected {
  font-size: 15px;
  font-weight: 800;
}

.pct-pill {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--bg-subtle);
  font-size: 12px;
  font-weight: 700;
}

.pct-pill.done {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.bar-track {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: var(--bg-subtle);
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.25s ease;
}

.target-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.done-text {
  font-weight: 700;
  color: var(--accent-primary-text);
}

.history-toggle {
  font-size: 12px;
  font-weight: 600;
  color: var(--info);
}

.action-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.btn-setor,
.btn-tarik {
  border-radius: var(--radius-control);
  font-size: 13px;
  font-weight: 700;
  gap: 6px;
}

.btn-setor {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.btn-tarik {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.btn-tarik:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.setoran-list {
  border-top: 1px dashed var(--border-subtle);
  padding-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.setoran-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.setoran-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.setoran-date {
  font-weight: 600;
}

.setoran-note {
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.setoran-amt {
  font-weight: 700;
  flex-shrink: 0;
}

.amt-in {
  color: var(--accent-primary-text);
}

.amt-out {
  color: var(--danger);
}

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
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 8px;
}

.modal-title {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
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

.swatch-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.swatch-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 3px solid transparent;
}

.swatch-btn.active {
  border-color: var(--text-primary);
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
}

.btn-primary {
  flex: 1;
  width: 100%;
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
