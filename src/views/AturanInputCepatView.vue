<script setup lang="ts">
import { computed, ref } from 'vue'
import RupiahInput from '@/components/RupiahInput.vue'
import { ChevronLeft, Pencil, Plus, Trash2, X } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import IkonKategori from '@/components/IkonKategori.vue'
import { hapusAturan, tambahAturan, toggleAktifAturan, ubahAturan } from '@/services/aturanService'
import { formatRupiah } from '@/utils/format'
import type { AturanInputCepat, Kategori } from '@/types/models'

const { data: daftarAturan } = useLiveQuery<AturanInputCepat[]>(
  () => db.aturanInputCepat.filter((a) => a.deletedAt === null).toArray(),
  [],
)

const { data: daftarKategori } = useLiveQuery<Kategori[]>(
  () => db.kategori.filter((k) => k.deletedAt === null && k.jenis === 'pengeluaran').sortBy('urutan'),
  [],
)

const kategoriMap = computed(() => new Map(daftarKategori.value.map((k) => [k.id, k])))

const modalOpen = ref(false)
const editing = ref<AturanInputCepat | null>(null)
const formKataKunci = ref('')
// type="number" membuat Vue mengubah isi v-model jadi number, jadi ref bertipe string | number
const formNominal = ref<string | number>('')
const formKategoriId = ref('')
const errorPesan = ref('')

function bukaTambah() {
  editing.value = null
  formKataKunci.value = ''
  formNominal.value = ''
  formKategoriId.value = daftarKategori.value[0]?.id ?? ''
  errorPesan.value = ''
  modalOpen.value = true
}

function bukaUbah(item: AturanInputCepat) {
  editing.value = item
  formKataKunci.value = item.kataKunci
  formNominal.value = item.nominalDefault ? String(item.nominalDefault) : ''
  formKategoriId.value = item.kategoriId ?? ''
  errorPesan.value = ''
  modalOpen.value = true
}

async function handleSimpan() {
  errorPesan.value = ''
  const nominalVal = String(formNominal.value).trim()
    ? Number(String(formNominal.value).replace(/[^\d]/g, ''))
    : null

  try {
    const payload = {
      kataKunci: formKataKunci.value,
      nominalDefault: nominalVal,
      kategoriId: formKategoriId.value || null,
    }
    if (editing.value) {
      await ubahAturan(editing.value.id, payload)
    } else {
      await tambahAturan(payload)
    }
    modalOpen.value = false
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal menyimpan aturan.'
  }
}

async function handleHapus() {
  if (!editing.value) return
  await hapusAturan(editing.value.id)
  modalOpen.value = false
}
</script>

<template>
  <div class="aturan-page">
    <div class="page-head">
      <div class="head-left">
        <RouterLink to="/pengaturan" class="back-btn tap-target" aria-label="Kembali ke Pengaturan">
          <ChevronLeft :size="20" />
        </RouterLink>
        <h1 class="page-title">Aturan Input Cepat</h1>
      </div>

      <button type="button" class="add-btn tap-target" @click="bukaTambah">
        <Plus :size="17" />
        <span>Tambah</span>
      </button>
    </div>

    <p class="muted desc">
      Jika kata kunci muncul di Input Cepat tanpa nominal (mis. "ada parkir"), nominal bawaan dan kategori ini dipakai otomatis.
    </p>

    <div class="card rule-list">
      <div v-for="item in daftarAturan" :key="item.id" class="rule-row">
        <IkonKategori
          :ikon="kategoriMap.get(item.kategoriId ?? '')?.ikon"
          :warna="kategoriMap.get(item.kategoriId ?? '')?.warna"
        />
        <div class="rule-meta" @click="bukaUbah(item)">
          <div class="rule-kw">"{{ item.kataKunci }}"</div>
          <div class="rule-sub num-tabular">
            {{ kategoriMap.get(item.kategoriId ?? '')?.nama ?? 'Tanpa kategori' }}
            ·
            {{ item.nominalDefault ? formatRupiah(item.nominalDefault) : 'Nominal manual' }}
          </div>
        </div>

        <div class="rule-actions">
          <label class="switch" :aria-label="`Aktifkan aturan ${item.kataKunci}`">
            <input
              type="checkbox"
              :checked="item.aktif"
              @change="toggleAktifAturan(item.id, !item.aktif)"
            />
            <span class="slider"></span>
          </label>
          <button
            type="button"
            class="mini-btn tap-target"
            :aria-label="`Ubah aturan ${item.kataKunci}`"
            @click="bukaUbah(item)"
          >
            <Pencil :size="15" />
          </button>
        </div>
      </div>
    </div>

    <Teleport to="body">
    <Transition name="sheet">
      <div v-if="modalOpen" class="modal-backdrop" @click.self="modalOpen = false">
        <div class="modal-panel" role="dialog" aria-modal="true" aria-label="Form Aturan Input Cepat">
          <div class="modal-head">
            <h2 class="modal-title">{{ editing ? 'Ubah Aturan' : 'Tambah Aturan' }}</h2>
            <button
              type="button"
              class="mini-btn tap-target"
              aria-label="Tutup"
              @click="modalOpen = false"
            >
              <X :size="20" />
            </button>
          </div>

          <form class="modal-body" @submit.prevent="handleSimpan">
            <div class="field-group">
              <label class="field-label" for="rule-kw">Kata Kunci</label>
              <input
                id="rule-kw"
                v-model="formKataKunci"
                type="text"
                required
                placeholder="Contoh: parkir, galon, cafe"
                class="input-ctrl"
              />
            </div>

            <div class="field-group">
              <label class="field-label" for="rule-nom">Nominal Bawaan (opsional, Rp)</label>
              <RupiahInput
                id="rule-nom"
                v-model="formNominal"
                placeholder="Kosongkan jika hanya menebak kategori"
                class="input-ctrl num-tabular"
              />
            </div>

            <div class="field-group">
              <label class="field-label" for="rule-kat">Kategori</label>
              <select id="rule-kat" v-model="formKategoriId" class="input-ctrl">
                <option value="">Tanpa kategori</option>
                <option v-for="k in daftarKategori" :key="k.id" :value="k.id">
                  {{ k.indukId ? `↳ ${k.nama}` : k.nama }}
                </option>
              </select>
            </div>

            <p v-if="errorPesan" class="error-msg" role="alert">{{ errorPesan }}</p>

            <div class="modal-actions">
              <button v-if="editing" type="button" class="btn-danger tap-target" @click="handleHapus">
                <Trash2 :size="16" />
                <span>Hapus</span>
              </button>
              <button type="submit" class="btn-primary tap-target">
                {{ editing ? 'Simpan Perubahan' : 'Tambah Aturan' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.aturan-page {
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

.head-left {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.back-btn {
  border-radius: 10px;
  color: var(--text-secondary);
}

.add-btn {
  padding: 0 14px;
  border-radius: var(--radius-pill);
  background: var(--accent-primary);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  gap: 6px;
  flex-shrink: 0;
}

.desc {
  margin: 0;
  font-size: 13px;
}

.rule-list {
  padding: 4px 12px;
  display: flex;
  flex-direction: column;
}

.rule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 56px;
  min-width: 0;
  padding: 8px 0;
  border-bottom: 1px solid var(--border-subtle);
}

.rule-row:last-child {
  border-bottom: none;
}

.rule-meta {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  cursor: pointer;
}

.rule-kw {
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rule-sub {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rule-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.mini-btn {
  min-width: 38px;
  min-height: 38px;
  border-radius: 8px;
  color: var(--text-secondary);
}

.switch {
  position: relative;
  display: inline-block;
  width: 42px;
  height: 24px;
}

.switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.slider {
  position: absolute;
  inset: 0;
  background: var(--border-subtle);
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.slider::before {
  content: '';
  position: absolute;
  width: 18px;
  height: 18px;
  left: 3px;
  top: 3px;
  border-radius: 50%;
  background: #ffffff;
  transition: transform 0.15s ease;
}

.switch input:checked + .slider {
  background: var(--accent-primary);
}

.switch input:checked + .slider::before {
  transform: translateX(18px);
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
  font-size: 17px;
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
