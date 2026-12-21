<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  AlertTriangle,
  ChevronRight,
  Cloud,
  Download,
  FileSpreadsheet,
  Mail,
  RefreshCw,
  Sparkles,
  Tags,
  Upload,
} from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { useSinkron } from '@/composables/useSinkron'
import { useTheme } from '@/composables/useTheme'
import { useToast } from '@/composables/useToast'
import {
  ambilKonfigurasiSinkron,
  simpanKonfigurasiSinkron,
  tesKoneksiSinkron,
} from '@/services/sinkronService'
import {
  KUNCI_EKSPOR_TERAKHIR,
  eksporSemuaDataJson,
  eksporTransaksiCsv,
  hitungStatusPengingatCadangan,
  imporDataJson,
  unduhBerkas,
  validasiCadanganJson,
  type ModeImporJson,
} from '@/services/eksporImporService'
import { getTodayIso } from '@/utils/format'
import type { ModeTema } from '@/types/models'

const { modeTema, setTema } = useTheme()
const { tampilkanToast } = useToast()

const pilihanTema: { nilai: ModeTema; label: string }[] = [
  { nilai: 'system', label: 'Ikuti Sistem' },
  { nilai: 'light', label: 'Terang' },
  { nilai: 'dark', label: 'Gelap' },
]

const { data: eksporTerakhir } = useLiveQuery<string | null>(async () => {
  const row = await db.pengaturan.get(KUNCI_EKSPOR_TERAKHIR)
  return row?.nilai ?? null
}, null)

const { data: jumlahTransaksi } = useLiveQuery<number>(
  () => db.transaksi.filter((t) => t.deletedAt === null).count(),
  0,
)

const { data: jumlahDrafMenunggu } = useLiveQuery<number>(
  () =>
    db.draf
      .filter((d) => d.deletedAt === null && (d.status === 'baru' || d.status === 'gagal-parse'))
      .count(),
  0,
)

const statusCadangan = computed(() =>
  hitungStatusPengingatCadangan(eksporTerakhir.value, jumlahTransaksi.value),
)

const labelEksporTerakhir = computed(() => {
  if (!eksporTerakhir.value) return 'Belum pernah mencadangkan'
  const d = new Date(eksporTerakhir.value)
  if (Number.isNaN(d.getTime())) return 'Belum pernah mencadangkan'
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
})

const modeImpor = ref<ModeImporJson>('gabung')
const fileInputRef = ref<HTMLInputElement | null>(null)
const pendingJsonText = ref<string | null>(null)
const pendingNamaFile = ref('')
const sedangProses = ref(false)
const pesanImpor = ref('')
const errorImpor = ref('')

async function handleEksporJson() {
  sedangProses.value = true
  errorImpor.value = ''
  pesanImpor.value = ''
  try {
    const { teks } = await eksporSemuaDataJson()
    unduhBerkas(`itocash-cadangan-${getTodayIso()}.json`, teks, 'application/json;charset=utf-8')
    tampilkanToast('Cadangan JSON berhasil diunduh.', 'info')
  } catch (err) {
    errorImpor.value = err instanceof Error ? err.message : 'Gagal mengekspor JSON.'
  } finally {
    sedangProses.value = false
  }
}

async function handleEksporCsv() {
  sedangProses.value = true
  errorImpor.value = ''
  pesanImpor.value = ''
  try {
    const csv = await eksporTransaksiCsv()
    unduhBerkas(`itocash-transaksi-${getTodayIso()}.csv`, csv, 'text/csv;charset=utf-8')
    tampilkanToast('Berkas transaksi CSV berhasil diunduh.', 'info')
  } catch (err) {
    errorImpor.value = err instanceof Error ? err.message : 'Gagal mengekspor CSV.'
  } finally {
    sedangProses.value = false
  }
}

function bukaPemilihFile() {
  errorImpor.value = ''
  pesanImpor.value = ''
  fileInputRef.value?.click()
}

async function handlePilihFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  errorImpor.value = ''
  pesanImpor.value = ''
  pendingJsonText.value = null

  try {
    const text = await file.text()
    // Validasi awal sebelum meminta konfirmasi / menyentuh DB
    validasiCadanganJson(text)

    if (modeImpor.value === 'ganti') {
      pendingJsonText.value = text
      pendingNamaFile.value = file.name
      return
    }

    await jalankanImpor(text, 'gabung')
  } catch (err) {
    errorImpor.value = err instanceof Error ? err.message : 'Berkas cadangan tidak valid.'
  }
}

async function jalankanImpor(text: string, mode: ModeImporJson) {
  sedangProses.value = true
  errorImpor.value = ''
  pesanImpor.value = ''
  try {
    const hasil = await imporDataJson(text, mode)
    pendingJsonText.value = null
    pendingNamaFile.value = ''
    pesanImpor.value =
      mode === 'ganti'
        ? `Berhasil mengganti seluruh data (${hasil.totalDiproses} catatan dipulihkan).`
        : `Berhasil menggabungkan data (${hasil.ditambahkan} baru, ${hasil.diperbarui} diperbarui).`
    tampilkanToast('Impor JSON selesai.', 'info')
  } catch (err) {
    errorImpor.value = err instanceof Error ? err.message : 'Gagal mengimpor berkas.'
  } finally {
    sedangProses.value = false
  }
}

function batalKonfirmasiGanti() {
  pendingJsonText.value = null
  pendingNamaFile.value = ''
}

// --- Sinkron Google Sheets (Tahap 2) ---
const {
  statusSinkron,
  terakhirSinkron,
  pesanGalatSinkron,
  ringkasanKonfirmasi,
  muatStatusAwal,
  sinkronSekarang,
  batalKonfirmasiGabung,
} = useSinkron()

const formSinkronUrl = ref('')
const formSinkronToken = ref('')
const sedangTesKoneksi = ref(false)
const pesanSinkronOk = ref('')
const errorSinkronLokal = ref('')

onMounted(async () => {
  const konf = await ambilKonfigurasiSinkron()
  formSinkronUrl.value = konf.url
  formSinkronToken.value = konf.token
  await muatStatusAwal()
})

const labelSinkronTerakhir = computed(() => {
  if (!terakhirSinkron.value) return 'Belum pernah sinkron'
  const d = new Date(terakhirSinkron.value)
  if (Number.isNaN(d.getTime())) return 'Belum pernah sinkron'
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
})

async function handleTesKoneksi() {
  pesanSinkronOk.value = ''
  errorSinkronLokal.value = ''
  sedangTesKoneksi.value = true
  try {
    await simpanKonfigurasiSinkron(formSinkronUrl.value, formSinkronToken.value)
    await tesKoneksiSinkron(formSinkronUrl.value, formSinkronToken.value)
    await muatStatusAwal()
    pesanSinkronOk.value = 'Koneksi ke Google Sheets berhasil! Konfigurasi tersimpan di perangkat ini.'
  } catch (err) {
    errorSinkronLokal.value = err instanceof Error ? err.message : 'Tes koneksi gagal.'
  } finally {
    sedangTesKoneksi.value = false
  }
}

async function handleSinkronSekarang(paksaGabung = false) {
  pesanSinkronOk.value = ''
  errorSinkronLokal.value = ''
  await simpanKonfigurasiSinkron(formSinkronUrl.value, formSinkronToken.value)
  const ok = await sinkronSekarang(paksaGabung)
  if (ok) {
    pesanSinkronOk.value = 'Sinkronisasi Google Sheets selesai.'
    tampilkanToast('Sinkronisasi selesai.', 'info')
  }
}
</script>

<template>
  <div class="stack">
    <h1 class="page-title">Pengaturan</h1>

    <!-- Pengaturan Tema -->
    <section class="card">
      <h2 class="section-label">Tampilan</h2>
      <div class="theme-group">
        <button
          v-for="item in pilihanTema"
          :key="item.nilai"
          type="button"
          class="theme-btn tap-target"
          :class="{ active: modeTema === item.nilai }"
          @click="setTema(item.nilai)"
        >
          {{ item.label }}
        </button>
      </div>
    </section>

    <!-- Menu Kelola Kategori & Aturan -->
    <section class="card menu-list">
      <RouterLink to="/kategori" class="menu-row">
        <div class="menu-left">
          <span class="menu-icon menu-icon-kat"><Tags :size="18" /></span>
          <div class="menu-meta">
            <div class="menu-title">Kategori 2 Tingkat</div>
            <div class="menu-sub">Ubah nama, ikon, kata kunci tebakan, tambah & arsip</div>
          </div>
        </div>
        <ChevronRight :size="18" class="muted" />
      </RouterLink>

      <RouterLink to="/aturan-input-cepat" class="menu-row">
        <div class="menu-left">
          <span class="menu-icon menu-icon-rule"><Sparkles :size="18" /></span>
          <div class="menu-meta">
            <div class="menu-title">Aturan Input Cepat</div>
            <div class="menu-sub">Kata kunci, nominal bawaan (mis. parkir Rp 2.000), kategori</div>
          </div>
        </div>
        <ChevronRight :size="18" class="muted" />
      </RouterLink>

      <RouterLink to="/periksa-draf" class="menu-row">
        <div class="menu-left">
          <span class="menu-icon menu-icon-kat"><Mail :size="18" /></span>
          <div class="menu-meta">
            <div class="menu-title">Periksa Draf Gmail</div>
            <div class="menu-sub">Konfirmasi notifikasi BPD DIY Syariah &amp; Bank Jago</div>
          </div>
        </div>
        <div class="menu-right">
          <span v-if="jumlahDrafMenunggu > 0" class="sync-badge badge-synced num-tabular">
            {{ jumlahDrafMenunggu }}
          </span>
          <ChevronRight :size="18" class="muted" />
        </div>
      </RouterLink>
    </section>

    <!-- Sinkron Google Sheets (Tahap 2) -->
    <section class="card backup-card">
      <div class="backup-head">
        <div class="sync-head-row">
          <h2 class="section-label" style="margin: 0">Sinkron Google Sheets</h2>
          <span class="sync-badge" :class="`badge-${statusSinkron}`">
            {{ statusSinkron === 'syncing' ? 'Menyinkron...' : statusSinkron === 'synced' ? 'Tersinkron' : statusSinkron === 'offline' ? 'Offline' : statusSinkron === 'error' ? 'Gagal' : 'Belum aktif' }}
          </span>
        </div>
        <span class="backup-last">Terakhir: {{ labelSinkronTerakhir }}</span>
      </div>

      <div class="sync-fields">
        <div class="field-group">
          <label class="field-label" for="sync-url">URL Web App Apps Script</label>
          <input
            id="sync-url"
            v-model="formSinkronUrl"
            type="url"
            placeholder="Tempel URL Web App berakhiran /exec"
            class="input-ctrl"
            autocomplete="off"
          />
        </div>
        <div class="field-group">
          <label class="field-label" for="sync-token">Token Rahasia</label>
          <input
            id="sync-token"
            v-model="formSinkronToken"
            type="password"
            placeholder="Tempel token acak 32+ karakter"
            class="input-ctrl"
            autocomplete="off"
          />
        </div>
      </div>

      <div class="export-grid">
        <button
          type="button"
          class="action-btn btn-subtle tap-target"
          :disabled="sedangTesKoneksi || statusSinkron === 'syncing'"
          @click="handleTesKoneksi"
        >
          <Cloud :size="16" />
          <span>{{ sedangTesKoneksi ? 'Menguji...' : 'Tes Koneksi' }}</span>
        </button>
        <button
          type="button"
          class="action-btn btn-accent tap-target"
          :disabled="sedangTesKoneksi || statusSinkron === 'syncing'"
          @click="handleSinkronSekarang(false)"
        >
          <RefreshCw :size="16" />
          <span>{{ statusSinkron === 'syncing' ? 'Menyinkron...' : 'Sinkron Sekarang' }}</span>
        </button>
      </div>

      <div v-if="ringkasanKonfirmasi" class="confirm-box" role="alertdialog" aria-label="Konfirmasi penggabungan awal">
        <p class="confirm-text">
          Perangkat lokal ({{ ringkasanKonfirmasi.totalLokal }} data) dan Google Sheet ({{ ringkasanKonfirmasi.totalJauh }} data)
          sama-sama berisi. Penggabungan akan menarik <strong>{{ ringkasanKonfirmasi.akanTarikBaru }}</strong> baru,
          memperbarui <strong>{{ ringkasanKonfirmasi.akanPerbaruiLokal }}</strong> lokal, dan mendorong
          <strong>{{ ringkasanKonfirmasi.akanDorongKeJauh }}</strong> ke Sheet (updatedAt terbaru menang).
        </p>
        <div class="confirm-actions">
          <button type="button" class="action-btn btn-subtle tap-target" @click="batalKonfirmasiGabung">Batal</button>
          <button type="button" class="action-btn btn-accent tap-target" @click="handleSinkronSekarang(true)">Gabungkan Sekarang</button>
        </div>
      </div>

      <p v-if="pesanSinkronOk" class="msg-ok" role="status">{{ pesanSinkronOk }}</p>
      <p v-if="errorSinkronLokal || pesanGalatSinkron" class="msg-err" role="alert">
        {{ errorSinkronLokal || pesanGalatSinkron }}
      </p>
      <p class="privacy-note">
        URL dan token hanya disimpan lokal di perangkat ini, tidak ikut disinkronkan ke Sheet.
      </p>
    </section>

    <!-- Cadangan, Ekspor & Impor -->
    <section class="card backup-card">
      <div class="backup-head">
        <h2 class="section-label" style="margin: 0">Cadangan & Ekspor Data</h2>
        <span class="backup-last">Terakhir: {{ labelEksporTerakhir }}</span>
      </div>

      <div v-if="statusCadangan.perluPengingat" class="backup-reminder" role="status">
        <AlertTriangle :size="16" class="reminder-icon" />
        <span>
          <template v-if="statusCadangan.hariSejakEkspor === null">
            Kamu belum pernah mencadangkan data. Simpan berkas JSON secara berkala agar aman.
          </template>
          <template v-else>
            Sudah {{ statusCadangan.hariSejakEkspor }} hari sejak cadangan terakhir. Sebaiknya
            ekspor JSON sekarang.
          </template>
        </span>
      </div>

      <div class="export-grid">
        <button
          type="button"
          class="action-btn btn-accent tap-target"
          :disabled="sedangProses"
          @click="handleEksporJson"
        >
          <Download :size="16" />
          <span>Ekspor JSON</span>
        </button>

        <button
          type="button"
          class="action-btn btn-subtle tap-target"
          :disabled="sedangProses"
          @click="handleEksporCsv"
        >
          <FileSpreadsheet :size="16" />
          <span>Ekspor CSV</span>
        </button>
      </div>

      <div class="import-box">
        <span class="import-title">Impor Cadangan JSON</span>

        <div class="mode-toggle" role="radiogroup" aria-label="Mode impor JSON">
          <button
            type="button"
            class="mode-btn"
            :class="{ active: modeImpor === 'gabung' }"
            @click="modeImpor = 'gabung'; batalKonfirmasiGanti()"
          >
            Gabungkan (terbaru menang)
          </button>
          <button
            type="button"
            class="mode-btn"
            :class="{ active: modeImpor === 'ganti' }"
            @click="modeImpor = 'ganti'"
          >
            Ganti semua data
          </button>
        </div>

        <input
          ref="fileInputRef"
          type="file"
          accept=".json,application/json"
          class="sr-only"
          aria-label="Pilih berkas cadangan JSON"
          @change="handlePilihFile"
        />

        <button
          type="button"
          class="action-btn btn-outline tap-target"
          :disabled="sedangProses"
          @click="bukaPemilihFile"
        >
          <Upload :size="16" />
          <span>Pilih Berkas JSON</span>
        </button>

        <!-- Konfirmasi eksplisit khusus mode Ganti Semua Data -->
        <div v-if="pendingJsonText" class="confirm-box" role="alertdialog" aria-label="Konfirmasi ganti semua data">
          <p class="confirm-text">
            Mode <strong>Ganti semua data</strong> akan menghapus seluruh data saat ini di browser
            dan menggantinya dengan isi <strong>{{ pendingNamaFile }}</strong>. Lanjutkan?
          </p>
          <div class="confirm-actions">
            <button
              type="button"
              class="action-btn btn-subtle tap-target"
              @click="batalKonfirmasiGanti"
            >
              Batal
            </button>
            <button
              type="button"
              class="action-btn btn-danger tap-target"
              :disabled="sedangProses"
              @click="jalankanImpor(pendingJsonText, 'ganti')"
            >
              Ya, Ganti Semua
            </button>
          </div>
        </div>

        <p v-if="pesanImpor" class="msg-ok" role="status">{{ pesanImpor }}</p>
        <p v-if="errorImpor" class="msg-err" role="alert">{{ errorImpor }}</p>
      </div>

      <p class="privacy-note">
        Berkas JSON memuat seluruh catatan keuanganmu secara lengkap. Simpan di tempat pribadi.
      </p>
    </section>
  </div>
</template>

<style scoped>
.stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.theme-group {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.theme-btn {
  border-radius: var(--radius-control);
  background: var(--bg-subtle);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.theme-btn.active {
  background: var(--accent-primary);
  color: #ffffff;
}

.menu-list {
  padding: 4px 12px;
  display: flex;
  flex-direction: column;
}

.menu-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 60px;
  min-width: 0;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-subtle);
}

.menu-row:last-child {
  border-bottom: none;
}

.menu-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.menu-icon {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.menu-icon-kat {
  background: var(--info-soft);
  color: var(--info);
}

.menu-icon-rule {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.menu-meta {
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.menu-title {
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.menu-sub {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.menu-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.backup-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.sync-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sync-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  flex-shrink: 0;
}

.badge-synced {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.badge-syncing,
.badge-idle {
  background: var(--info-soft);
  color: var(--info);
}

.badge-offline,
.badge-unconfigured {
  background: var(--bg-subtle);
  color: var(--text-secondary);
}

.badge-error {
  background: var(--danger-soft);
  color: var(--danger-text);
}

.sync-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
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
  min-height: 42px;
  padding: 8px 10px;
  border-radius: var(--radius-control);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 13px;
}

.backup-head {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.backup-last {
  font-size: 12px;
  color: var(--text-secondary);
}

.backup-reminder {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--radius-control);
  background: var(--warning-soft);
  color: var(--warning-text);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
}

.reminder-icon {
  flex-shrink: 0;
  margin-top: 1px;
}

.export-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}

.action-btn {
  width: 100%;
  min-width: 0;
  border-radius: var(--radius-control);
  font-size: 13px;
  font-weight: 700;
  gap: 6px;
  padding: 0 12px;
}

.btn-accent {
  background: var(--accent-primary);
  color: #ffffff;
}

.btn-accent:hover {
  background: var(--accent-primary-hover);
}

.btn-subtle {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.btn-outline {
  background: var(--bg-surface);
  color: var(--text-primary);
  border: 1px solid var(--border-subtle);
}

.btn-danger {
  background: var(--danger);
  color: #ffffff;
}

.import-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle);
  min-width: 0;
}

.import-title {
  font-size: 13px;
  font-weight: 700;
}

.mode-toggle {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  min-width: 0;
}

.mode-btn {
  min-height: 38px;
  padding: 6px 8px;
  border-radius: 10px;
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  border: 1px solid transparent;
  line-height: 1.25;
}

.mode-btn.active {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  border-color: var(--accent-primary);
}

.confirm-box {
  padding: 10px 12px;
  border-radius: var(--radius-control);
  background: var(--danger-soft);
  border: 1px solid var(--danger);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.confirm-text {
  margin: 0;
  font-size: 12px;
  color: var(--danger-text);
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.confirm-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.msg-ok {
  margin: 0;
  padding: 9px 12px;
  border-radius: var(--radius-control);
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  font-size: 12px;
  font-weight: 600;
}

.msg-err {
  margin: 0;
  padding: 9px 12px;
  border-radius: var(--radius-control);
  background: var(--danger-soft);
  color: var(--danger-text);
  font-size: 12px;
  font-weight: 600;
}

.privacy-note {
  margin: 0;
  font-size: 11px;
  color: var(--text-secondary);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
