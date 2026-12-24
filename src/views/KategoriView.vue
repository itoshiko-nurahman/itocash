<script setup lang="ts">
import { computed, ref } from 'vue'
import { Archive, ChevronLeft, Pencil, Plus, X } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import IkonKategori from '@/components/IkonKategori.vue'
import { arsipkanKategori, tambahKategori, ubahKategori } from '@/services/kategoriService'
import { KATEGORI_BIAYA_ADMIN_ID } from '@/services/transaksiService'
import type { JenisKategori, Kategori } from '@/types/models'
import { IKON_KATEGORI } from '@/utils/ikonKategori'

const { data: semuaKategori } = useLiveQuery<Kategori[]>(
  () => db.kategori.filter((k) => k.deletedAt === null).sortBy('urutan'),
  [],
)

const tabJenis = ref<JenisKategori>('pengeluaran')

const kategoriIndukList = computed(() =>
  semuaKategori.value.filter((k) => k.jenis === tabJenis.value && k.indukId === null),
)

function subDariInduk(indukId: string): Kategori[] {
  return semuaKategori.value.filter((k) => k.indukId === indukId)
}

const warnaPilihan = [
  '#10C088',
  '#F97316',
  '#6366F1',
  '#EC4899',
  '#0EA5E9',
  '#8B5CF6',
  '#EF4444',
  '#14B8A6',
  '#64748B',
]

const modalOpen = ref(false)
const editing = ref<Kategori | null>(null)
const formNama = ref('')
const formIndukId = ref<string>('')
const formIkon = ref('tag')
const formWarna = ref('#10C088')
const formKataKunci = ref('')
const errorPesan = ref('')
const konfirmasiArsip = ref(false)

function bukaTambah(indukId = '') {
  editing.value = null
  formNama.value = ''
  formIndukId.value = indukId
  formIkon.value = 'tag'
  formWarna.value = '#10C088'
  formKataKunci.value = ''
  errorPesan.value = ''
  konfirmasiArsip.value = false
  modalOpen.value = true
}

function bukaUbah(kat: Kategori) {
  editing.value = kat
  formNama.value = kat.nama
  formIndukId.value = kat.indukId ?? ''
  formIkon.value = kat.ikon || 'tag'
  formWarna.value = kat.warna || '#10C088'
  formKataKunci.value = (kat.kataKunci ?? []).join(', ')
  errorPesan.value = ''
  konfirmasiArsip.value = false
  modalOpen.value = true
}

function bisaDiarsipkan(kat: Kategori | null): boolean {
  if (!kat) return false
  return kat.id !== KATEGORI_BIAYA_ADMIN_ID
}

async function handleSimpan() {
  errorPesan.value = ''
  const kataKunci = formKataKunci.value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  try {
    if (editing.value) {
      await ubahKategori(editing.value.id, {
        nama: formNama.value,
        ikon: formIkon.value,
        warna: formWarna.value,
        kataKunci,
      })
    } else {
      await tambahKategori({
        nama: formNama.value,
        jenis: tabJenis.value,
        indukId: formIndukId.value || null,
        ikon: formIkon.value,
        warna: formWarna.value,
        kataKunci,
      })
    }
    modalOpen.value = false
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal menyimpan kategori.'
  }
}

async function handleArsip() {
  if (!editing.value || !bisaDiarsipkan(editing.value)) return
  if (!konfirmasiArsip.value) {
    konfirmasiArsip.value = true
    return
  }

  try {
    await arsipkanKategori(editing.value.id)
    modalOpen.value = false
  } catch (err) {
    errorPesan.value = err instanceof Error ? err.message : 'Gagal mengarsipkan kategori.'
  }
}
</script>

<template>
  <div class="kat-page">
    <div class="page-head">
      <div class="head-left">
        <RouterLink to="/pengaturan" class="back-btn tap-target" aria-label="Kembali ke Pengaturan">
          <ChevronLeft :size="20" />
        </RouterLink>
        <h1 class="page-title">Kategori</h1>
      </div>

      <button type="button" class="add-btn tap-target" @click="bukaTambah('')">
        <Plus :size="17" />
        <span>Tambah</span>
      </button>
    </div>

    <div class="tab-bar">
      <button
        type="button"
        class="tab-btn"
        :class="{ active: tabJenis === 'pengeluaran' }"
        @click="tabJenis = 'pengeluaran'"
      >
        Pengeluaran
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: tabJenis === 'pemasukan' }"
        @click="tabJenis = 'pemasukan'"
      >
        Pemasukan
      </button>
    </div>

    <div class="kat-groups">
      <section v-for="induk in kategoriIndukList" :key="induk.id" class="card group-card">
        <div class="kat-row" @click="bukaUbah(induk)">
          <div class="kat-left">
            <IkonKategori :ikon="induk.ikon" :warna="induk.warna" />
            <div class="kat-meta">
              <div class="kat-name-line">
                <span class="kat-name">{{ induk.nama }}</span>
                <span v-if="induk.id === KATEGORI_BIAYA_ADMIN_ID" class="badge">Wajib</span>
              </div>
              <div v-if="(induk.kataKunci?.length ?? 0) > 0" class="kat-kw">
                {{ induk.kataKunci?.join(', ') }}
              </div>
            </div>
          </div>

          <div class="kat-actions">
            <button
              v-if="tabJenis === 'pengeluaran' && induk.id !== KATEGORI_BIAYA_ADMIN_ID"
              type="button"
              class="mini-btn tap-target"
              :aria-label="`Tambah subkategori di ${induk.nama}`"
              @click.stop="bukaTambah(induk.id)"
            >
              <Plus :size="16" />
            </button>
            <button
              type="button"
              class="mini-btn tap-target"
              :aria-label="`Ubah ${induk.nama}`"
              @click.stop="bukaUbah(induk)"
            >
              <Pencil :size="15" />
            </button>
          </div>
        </div>

        <div v-if="subDariInduk(induk.id).length > 0" class="sub-list">
          <div
            v-for="sub in subDariInduk(induk.id)"
            :key="sub.id"
            class="sub-row"
            @click="bukaUbah(sub)"
          >
            <IkonKategori :ikon="sub.ikon" :warna="sub.warna" :ukuran="28" />
            <div class="kat-meta">
              <div class="sub-name">{{ sub.nama }}</div>
              <div v-if="(sub.kataKunci?.length ?? 0) > 0" class="kat-kw">
                {{ sub.kataKunci?.join(', ') }}
              </div>
            </div>
            <button
              type="button"
              class="mini-btn tap-target"
              :aria-label="`Ubah ${sub.nama}`"
              @click.stop="bukaUbah(sub)"
            >
              <Pencil :size="14" />
            </button>
          </div>
        </div>
      </section>
    </div>

    <Teleport to="body">
    <Transition name="sheet">
      <div v-if="modalOpen" class="modal-backdrop" @click.self="modalOpen = false">
        <div class="modal-panel" role="dialog" aria-modal="true" aria-label="Form Kategori">
          <div class="modal-head">
            <h2 class="modal-title">{{ editing ? 'Ubah Kategori' : 'Tambah Kategori' }}</h2>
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
              <label class="field-label" for="kat-nama">Nama Kategori</label>
              <input
                id="kat-nama"
                v-model="formNama"
                type="text"
                required
                placeholder="Contoh: Laundry, Kopi..."
                class="input-ctrl"
              />
            </div>

            <div v-if="!editing && tabJenis === 'pengeluaran'" class="field-group">
              <label class="field-label" for="kat-induk">Kategori Utama (opsional)</label>
              <select id="kat-induk" v-model="formIndukId" class="input-ctrl">
                <option value="">Jadikan Kategori Utama</option>
                <option v-for="induk in kategoriIndukList" :key="induk.id" :value="induk.id">
                  Subkategori dari {{ induk.nama }}
                </option>
              </select>
            </div>

            <div class="field-group">
              <span class="field-label">Ikon</span>
              <div class="ikon-grid">
                <button
                  v-for="(_, nama) in IKON_KATEGORI"
                  :key="nama"
                  type="button"
                  class="ikon-btn"
                  :class="{ active: formIkon === nama }"
                  :aria-label="`Pilih ikon ${nama}`"
                  :aria-pressed="formIkon === nama"
                  @click="formIkon = nama"
                >
                  <IkonKategori :ikon="nama" :warna="formWarna" />
                </button>
              </div>
            </div>

            <div class="field-group">
              <label class="field-label" for="kat-kw">Kata Kunci Tebakan (pisah koma)</label>
              <input
                id="kat-kw"
                v-model="formKataKunci"
                type="text"
                placeholder="Contoh: galon, aqua, air minum"
                class="input-ctrl"
              />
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

            <p v-if="editing?.id === KATEGORI_BIAYA_ADMIN_ID" class="hint-text">
              Biaya Admin dipakai otomatis oleh fitur transfer sehingga tidak dapat diarsipkan.
            </p>
            <p v-else-if="editing?.bawaan" class="hint-text">
              Kategori bawaan hanya diarsipkan (soft-delete), tidak dihapus permanen.
            </p>

            <p v-if="errorPesan" class="error-msg" role="alert">{{ errorPesan }}</p>

            <div class="modal-actions">
              <button
                v-if="bisaDiarsipkan(editing)"
                type="button"
                class="btn-danger tap-target"
                @click="handleArsip"
              >
                <Archive :size="16" />
                <span>{{ konfirmasiArsip ? 'Yakin Arsipkan?' : 'Arsipkan' }}</span>
              </button>

              <button type="submit" class="btn-primary tap-target">
                {{ editing ? 'Simpan Perubahan' : 'Tambah Kategori' }}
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
.kat-page {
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
}

.tab-bar {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.tab-btn {
  min-height: 42px;
  border-radius: var(--radius-control);
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 700;
}

.tab-btn.active {
  background: var(--accent-primary);
  color: #ffffff;
}

.kat-groups {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.group-card {
  padding: 8px 12px;
}

.kat-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 48px;
  min-width: 0;
  cursor: pointer;
}

.kat-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.kat-meta {
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.kat-name-line {
  display: flex;
  align-items: center;
  gap: 6px;
}

.kat-name {
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.badge {
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  font-weight: 700;
  flex-shrink: 0;
}

.kat-kw {
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.kat-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.mini-btn {
  min-width: 38px;
  min-height: 38px;
  border-radius: 8px;
  color: var(--text-secondary);
}

.sub-list {
  margin-top: 6px;
  padding-top: 4px;
  padding-left: 20px;
  border-top: 1px dashed var(--border-subtle);
  display: flex;
  flex-direction: column;
}

.sub-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 44px;
  min-width: 0;
  cursor: pointer;
}

.sub-name {
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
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
  max-height: 90dvh;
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
  min-width: 0;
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

.ikon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
  gap: 4px;
  max-height: 188px;
  overflow-y: auto;
}

.ikon-btn {
  min-height: 44px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  border: 2px solid transparent;
}

.ikon-btn.active {
  border-color: var(--text-primary);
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

.hint-text {
  margin: 0;
  font-size: 11px;
  color: var(--text-secondary);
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
