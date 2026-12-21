<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import RupiahInput from '@/components/RupiahInput.vue'
import { useRouter } from 'vue-router'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCheck,
  Inbox,
  Mail,
  RefreshCw,
  X,
} from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { useToast } from '@/composables/useToast'
import { useTransaksiSheet } from '@/composables/useTransaksiSheet'
import {
  tarikDrafDariServer,
  tebakDompetDraf,
  tebakKategoriDraf,
  terimaDraf,
  terimaSemuaYangYakin,
  tolakDraf,
  type KoreksiDrafInput,
} from '@/services/drafService'
import { formatRupiah, formatTanggalPendek } from '@/utils/format'
import type { AturanInputCepat, Dompet, DrafTransaksi, Kategori } from '@/types/models'

const router = useRouter()
const { tampilkanToast } = useToast()
const { bukaTambah } = useTransaksiSheet()

const { data: semuaDraf } = useLiveQuery<DrafTransaksi[]>(
  () => db.draf.filter((d) => d.deletedAt === null).toArray(),
  [],
)

const { data: daftarDompet } = useLiveQuery<Dompet[]>(
  () => db.dompet.filter((d) => d.deletedAt === null).sortBy('urutan'),
  [],
)

const { data: daftarKategori } = useLiveQuery<Kategori[]>(
  () => db.kategori.filter((k) => k.deletedAt === null).sortBy('urutan'),
  [],
)

const { data: daftarAturan } = useLiveQuery<AturanInputCepat[]>(
  () => db.aturanInputCepat.filter((a) => a.deletedAt === null && a.aktif).toArray(),
  [],
)

interface FormKoreksi {
  dompetId: string
  dompetTujuanId: string
  kategoriId: string
  catatan: string
  biayaAdmin: number
}

const formPerDraf = reactive<Record<string, FormKoreksi>>({})
const sedangAmbil = ref(false)
const sedangProsesMassal = ref(false)
const memprosesId = ref<string | null>(null)
const pesanInfo = ref('')
const pesanError = ref('')

const drafBaru = computed(() =>
  semuaDraf.value
    .filter((d) => d.status === 'baru')
    .sort((a, b) => `${b.tanggal} ${b.waktu || ''}`.localeCompare(`${a.tanggal} ${a.waktu || ''}`)),
)

const drafGagal = computed(() =>
  semuaDraf.value
    .filter((d) => d.status === 'gagal-parse')
    .sort((a, b) => `${b.tanggal} ${b.waktu || ''}`.localeCompare(`${a.tanggal} ${a.waktu || ''}`)),
)

const tebakanMap = computed(() => {
  const map = new Map<string, { kategoriId: string | null; yakin: boolean }>()
  for (const d of drafBaru.value) {
    const form = formPerDraf[d.id]
    const drafEfektif: DrafTransaksi = form
      ? {
          ...d,
          dompetId: form.dompetId || d.dompetId,
          dompetTujuanId: form.dompetTujuanId || d.dompetTujuanId,
          kategoriId: form.kategoriId || d.kategoriId,
          catatan: form.catatan ?? d.catatan,
        }
      : d
    const tebak = tebakKategoriDraf(drafEfektif, daftarKategori.value, daftarAturan.value)
    map.set(d.id, tebak)
  }
  return map
})

watch(
  [drafBaru, daftarDompet, daftarKategori, daftarAturan],
  () => {
    for (const d of drafBaru.value) {
      if (!formPerDraf[d.id]) {
        const dompetTebak = tebakDompetDraf(d, daftarDompet.value) ?? ''
        const katTebak = tebakKategoriDraf(d, daftarKategori.value, daftarAturan.value)
        formPerDraf[d.id] = {
          dompetId: d.dompetId || dompetTebak,
          dompetTujuanId: d.dompetTujuanId || '',
          kategoriId: d.kategoriId || katTebak.kategoriId || '',
          catatan: d.catatan || '',
          biayaAdmin: d.biayaAdmin ?? 0,
        }
      }
    }
  },
  { immediate: true },
)

const jumlahYakin = computed(() => {
  let hitung = 0
  for (const d of drafBaru.value) {
    const form = formPerDraf[d.id]
    const tebak = tebakanMap.value.get(d.id)
    if (!form?.dompetId) continue
    if (d.jenis === 'transfer') {
      if (form.dompetTujuanId && form.dompetTujuanId !== form.dompetId) hitung++
    } else if (tebak?.yakin && (form.kategoriId || tebak.kategoriId)) {
      hitung++
    }
  }
  return hitung
})

function kategoriUntukJenis(jenis: DrafTransaksi['jenis']): Kategori[] {
  const target = jenis === 'pemasukan' ? 'pemasukan' : 'pengeluaran'
  return daftarKategori.value.filter((k) => k.jenis === target)
}

function labelKategori(kat: Kategori): string {
  if (!kat.indukId) return kat.nama
  const induk = daftarKategori.value.find((k) => k.id === kat.indukId)
  return induk ? `${induk.nama} · ${kat.nama}` : kat.nama
}

function labelBank(sumberBank?: string | null): string {
  if (sumberBank === 'bpd') return 'BPD DIY'
  if (sumberBank === 'jago') return 'Bank Jago'
  return 'Gmail'
}

function labelJenis(jenis: DrafTransaksi['jenis']): string {
  if (jenis === 'pemasukan') return 'Pemasukan'
  if (jenis === 'transfer') return 'Transfer'
  return 'Pengeluaran'
}

function ambilKoreksi(draf: DrafTransaksi): KoreksiDrafInput {
  const form = formPerDraf[draf.id]
  if (!form) return {}
  return {
    dompetId: form.dompetId || draf.dompetId,
    dompetTujuanId: draf.jenis === 'transfer' ? form.dompetTujuanId || null : null,
    kategoriId: draf.jenis === 'transfer' ? null : form.kategoriId || null,
    catatan: form.catatan,
    biayaAdmin: draf.jenis === 'transfer' ? Math.max(0, Math.round(Number(form.biayaAdmin) || 0)) : 0,
  }
}

async function handleAmbilDariGmail() {
  sedangAmbil.value = true
  pesanInfo.value = ''
  pesanError.value = ''
  try {
    const hasil = await tarikDrafDariServer({ bacaEmailDulu: true })
    if (hasil.baruDitambahkan > 0) {
      pesanInfo.value = `${hasil.baruDitambahkan} draf baru berhasil diambil dari Gmail.`
      tampilkanToast(`${hasil.baruDitambahkan} draf baru masuk.`, 'info')
    } else {
      pesanInfo.value = 'Belum ada email transaksi baru dari BPD DIY atau Bank Jago.'
    }
  } catch (err) {
    pesanError.value = err instanceof Error ? err.message : 'Gagal mengambil draf dari Gmail.'
  } finally {
    sedangAmbil.value = false
  }
}

async function handleTerima(draf: DrafTransaksi) {
  memprosesId.value = draf.id
  pesanError.value = ''
  try {
    const hasil = await terimaDraf(draf.id, ambilKoreksi(draf))
    delete formPerDraf[draf.id]
    if (hasil.duplikat) {
      tampilkanToast('Transaksi sudah pernah tercatat, draf ditandai selesai.', 'info')
    } else {
      tampilkanToast('Draf diterima dan disimpan ke riwayat.', 'info')
    }
  } catch (err) {
    pesanError.value = err instanceof Error ? err.message : 'Gagal menerima draf.'
  } finally {
    memprosesId.value = null
  }
}

async function handleTolak(draf: DrafTransaksi) {
  memprosesId.value = draf.id
  pesanError.value = ''
  try {
    await tolakDraf(draf.id)
    delete formPerDraf[draf.id]
    tampilkanToast('Draf diabaikan.', 'info')
  } catch (err) {
    pesanError.value = err instanceof Error ? err.message : 'Gagal menolak draf.'
  } finally {
    memprosesId.value = null
  }
}

async function handleTerimaSemuaYakin() {
  sedangProsesMassal.value = true
  pesanError.value = ''
  pesanInfo.value = ''
  try {
    const kandidat = drafBaru.value.map((d) => {
      const form = formPerDraf[d.id]
      const tebak = tebakanMap.value.get(d.id)
      const yakin =
        Boolean(form?.dompetId) &&
        (d.jenis === 'transfer'
          ? Boolean(form?.dompetTujuanId && form.dompetTujuanId !== form.dompetId)
          : Boolean(tebak?.yakin && (form?.kategoriId || tebak.kategoriId)))
      return {
        draf: d,
        yakin,
        koreksi: ambilKoreksi(d),
      }
    })
    const res = await terimaSemuaYangYakin(kandidat)
    pesanInfo.value =
      res.diterima > 0
        ? `${res.diterima} draf yakin berhasil disimpan ke transaksi.`
        : 'Tidak ada draf baru yang perlu disimpan.'
    tampilkanToast(pesanInfo.value, 'info')
  } catch (err) {
    pesanError.value = err instanceof Error ? err.message : 'Gagal menerima draf secara massal.'
  } finally {
    sedangProsesMassal.value = false
  }
}

function handleCatatManual(draf: DrafTransaksi) {
  bukaTambah()
  tampilkanToast(`Catat manual untuk: ${draf.catatan || draf.mentah}`, 'info')
}
</script>

<template>
  <div class="draf-page">
    <header class="page-head">
      <button type="button" class="icon-btn" aria-label="Kembali" @click="router.back()">
        <ArrowLeft :size="20" />
      </button>
      <div class="head-text">
        <h1 class="page-title">Periksa Draf</h1>
        <p class="page-sub">Notifikasi email BPD DIY Syariah &amp; Bank Jago</p>
      </div>
    </header>

    <!-- Panel Aksi Utama -->
    <section class="card action-bar">
      <div class="action-buttons">
        <button
          type="button"
          class="btn btn-primary"
          :disabled="sedangAmbil"
          @click="handleAmbilDariGmail"
        >
          <RefreshCw :size="16" :class="{ spin: sedangAmbil }" />
          <span>{{ sedangAmbil ? 'Mengambil...' : 'Ambil dari Gmail' }}</span>
        </button>

        <button
          type="button"
          class="btn btn-outline"
          :disabled="sedangProsesMassal || jumlahYakin === 0"
          @click="handleTerimaSemuaYakin"
        >
          <CheckCheck :size="16" />
          <span>Terima Yakin ({{ jumlahYakin }})</span>
        </button>
      </div>

      <p v-if="pesanInfo" class="msg-info">{{ pesanInfo }}</p>
      <p v-if="pesanError" class="msg-error">{{ pesanError }}</p>
    </section>

    <!-- Daftar Draf Baru -->
    <section v-if="drafBaru.length > 0" class="draf-section">
      <div class="section-head">
        <h2 class="section-label">Menunggu Konfirmasi ({{ drafBaru.length }})</h2>
      </div>

      <article v-for="draf in drafBaru" :key="draf.id" class="card draf-card">
        <div class="draf-top">
          <div class="badges">
            <span class="badge badge-bank">{{ labelBank(draf.sumberBank) }}</span>
            <span class="badge" :class="`badge-${draf.jenis}`">{{ labelJenis(draf.jenis) }}</span>
            <span
              v-if="tebakanMap.get(draf.id)?.yakin"
              class="badge badge-yakin"
            >
              Yakin
            </span>
          </div>
          <span class="draf-date num-tabular">
            {{ formatTanggalPendek(draf.tanggal) }}<template v-if="draf.waktu"> · {{ draf.waktu }}</template>
          </span>
        </div>

        <div class="draf-amount-row">
          <div class="draf-amount num-tabular" :class="`amount-${draf.jenis}`">
            {{ draf.jenis === 'pemasukan' ? '+' : draf.jenis === 'pengeluaran' ? '-' : ''
            }}{{ formatRupiah(draf.nominal) }}
          </div>
          <span v-if="draf.biayaAdmin && draf.biayaAdmin > 0" class="admin-chip num-tabular">
            Admin {{ formatRupiah(draf.biayaAdmin) }}
          </span>
        </div>

        <div v-if="formPerDraf[draf.id]" class="draf-form">
          <label class="field">
            <span class="field-label">Catatan / Merchant</span>
            <input
              v-model="formPerDraf[draf.id].catatan"
              type="text"
              class="field-input"
              placeholder="Nama merchant atau keterangan"
            />
          </label>

          <div class="field-grid">
            <label class="field">
              <span class="field-label">{{ draf.jenis === 'transfer' ? 'Dompet Asal' : 'Dompet' }}</span>
              <select v-model="formPerDraf[draf.id].dompetId" class="field-input">
                <option value="" disabled>Pilih dompet</option>
                <option v-for="d in daftarDompet" :key="d.id" :value="d.id">
                  {{ d.nama }}
                </option>
              </select>
            </label>

            <label v-if="draf.jenis === 'transfer'" class="field">
              <span class="field-label">Dompet Tujuan</span>
              <select v-model="formPerDraf[draf.id].dompetTujuanId" class="field-input">
                <option value="" disabled>Pilih tujuan</option>
                <option
                  v-for="d in daftarDompet"
                  :key="d.id"
                  :value="d.id"
                  :disabled="d.id === formPerDraf[draf.id].dompetId"
                >
                  {{ d.nama }}
                </option>
              </select>
            </label>

            <label v-else class="field">
              <span class="field-label">Kategori</span>
              <select v-model="formPerDraf[draf.id].kategoriId" class="field-input">
                <option value="" disabled>Pilih kategori</option>
                <option
                  v-for="kat in kategoriUntukJenis(draf.jenis)"
                  :key="kat.id"
                  :value="kat.id"
                >
                  {{ labelKategori(kat) }}
                </option>
              </select>
            </label>
          </div>

          <label v-if="draf.jenis === 'transfer'" class="field">
            <span class="field-label">Biaya Admin (Rp, opsional)</span>
            <RupiahInput
              :model-value="formPerDraf[draf.id].biayaAdmin"
              @update:model-value="(v: string) => (formPerDraf[draf.id].biayaAdmin = Number(v) || 0)"
              class="field-input num-tabular"
            />
          </label>
        </div>

        <div class="card-actions">
          <button
            type="button"
            class="btn btn-ghost-danger"
            :disabled="memprosesId === draf.id"
            @click="handleTolak(draf)"
          >
            <X :size="16" />
            <span>Tolak</span>
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="memprosesId === draf.id"
            @click="handleTerima(draf)"
          >
            <Check :size="16" />
            <span>Terima</span>
          </button>
        </div>
      </article>
    </section>

    <!-- Bagian Gagal Diparse -->
    <section v-if="drafGagal.length > 0" class="draf-section">
      <div class="section-head">
        <h2 class="section-label">Gagal Diparse ({{ drafGagal.length }})</h2>
      </div>

      <article v-for="draf in drafGagal" :key="draf.id" class="card draf-card draf-card-warn">
        <div class="draf-top">
          <div class="badges">
            <span class="badge badge-warn">
              <AlertTriangle :size="12" />
              Perlu Catat Manual
            </span>
            <span class="badge badge-bank">{{ labelBank(draf.sumberBank) }}</span>
          </div>
          <span class="draf-date num-tabular">
            {{ formatTanggalPendek(draf.tanggal) }}<template v-if="draf.waktu"> · {{ draf.waktu }}</template>
          </span>
        </div>

        <p class="warn-text">{{ draf.catatan || draf.mentah || 'Format email tidak dikenali' }}</p>

        <div class="card-actions">
          <button
            type="button"
            class="btn btn-ghost-danger"
            :disabled="memprosesId === draf.id"
            @click="handleTolak(draf)"
          >
            <X :size="16" />
            <span>Abaikan</span>
          </button>
          <button type="button" class="btn btn-outline" @click="handleCatatManual(draf)">
            <Mail :size="16" />
            <span>Catat Manual</span>
          </button>
        </div>
      </article>
    </section>

    <!-- Keadaan Kosong -->
    <section v-if="drafBaru.length === 0 && drafGagal.length === 0" class="card empty-card">
      <div class="empty-icon">
        <Inbox :size="28" />
      </div>
      <h2 class="empty-title">Semua draf sudah bersih</h2>
      <p class="empty-desc">
        Ketuk <strong>Ambil dari Gmail</strong> untuk memeriksa notifikasi transaksi terbaru dari
        BPD DIY Syariah dan Bank Jago.
      </p>
      <RouterLink to="/pengaturan" class="empty-link">Pengaturan Sinkron &amp; Apps Script</RouterLink>
    </section>
  </div>
</template>

<style scoped>
.draf-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.page-head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.icon-btn {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.head-text {
  min-width: 0;
  flex: 1;
}

.page-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

.page-sub {
  margin: 2px 0 0;
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.action-bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
}

.action-buttons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 0.875rem;
  font-weight: 600;
  border: 1px solid transparent;
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn-primary {
  background: var(--accent-primary);
  color: #ffffff;
}

.btn-outline {
  background: var(--bg-surface);
  border-color: var(--border-subtle);
  color: var(--text-primary);
}

.btn-ghost-danger {
  background: transparent;
  border-color: var(--border-subtle);
  color: var(--danger);
}

.msg-info {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--accent-primary);
}

.msg-error {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--danger);
}

.draf-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.draf-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  min-width: 0;
}

.draf-card-warn {
  border-color: var(--warning);
}

.draf-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
}

.badge-bank {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.badge-pengeluaran {
  background: color-mix(in srgb, var(--danger) 14%, transparent);
  color: var(--danger);
}

.badge-pemasukan {
  background: color-mix(in srgb, var(--accent-primary) 14%, transparent);
  color: var(--accent-primary);
}

.badge-transfer {
  background: color-mix(in srgb, #3b82f6 14%, transparent);
  color: #3b82f6;
}

.badge-yakin {
  background: color-mix(in srgb, var(--accent-primary) 18%, transparent);
  color: var(--accent-primary);
}

.badge-warn {
  background: color-mix(in srgb, var(--warning) 18%, transparent);
  color: var(--warning);
}

.draf-date {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.draf-amount-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.draf-amount {
  font-size: 1.25rem;
  font-weight: 700;
}

.amount-pengeluaran {
  color: var(--danger);
}

.amount-pemasukan {
  color: var(--accent-primary);
}

.amount-transfer {
  color: var(--text-primary);
}

.admin-chip {
  font-size: 0.75rem;
  color: var(--text-secondary);
  background: var(--bg-subtle);
  padding: 2px 8px;
  border-radius: 999px;
}

.draf-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.field-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.field-input {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 9px 10px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 0.875rem;
}

.card-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  padding-top: 2px;
}

.warn-text {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-primary);
  word-break: break-word;
}

.empty-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  padding: 28px 18px;
}

.empty-icon {
  width: 52px;
  height: 52px;
  border-radius: 16px;
  background: var(--bg-subtle);
  color: var(--accent-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.empty-title {
  margin: 4px 0 0;
  font-size: 1rem;
  font-weight: 700;
  color: var(--text-primary);
}

.empty-desc {
  margin: 0;
  font-size: 0.85rem;
  color: var(--text-secondary);
  max-width: 320px;
}

.empty-link {
  margin-top: 6px;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--accent);
  text-decoration: none;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>
