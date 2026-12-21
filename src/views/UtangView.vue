<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, ChevronRight, HandCoins, Pencil, Plus, X } from 'lucide-vue-next'
import { db } from '@/db/database'
import { useLiveQuery } from '@/composables/useLiveQuery'
import UtangFormModal from '@/components/UtangFormModal.vue'
import BayarUtangModal from '@/components/BayarUtangModal.vue'
import {
  hapusPembayaran,
  hitungRingkasanUtang,
  kelompokkanPerOrang,
  type KelompokOrang,
  type StatusUtang,
} from '@/services/utangService'
import { formatRupiah, formatTanggalPendek, getTodayIso } from '@/utils/format'
import type { PembayaranUtang, Utang } from '@/types/models'

type Filter = 'semua' | 'hutang' | 'piutang'

const { data: utangAktif } = useLiveQuery<Utang[]>(
  () => db.utang.filter((u) => u.deletedAt === null).toArray(),
  [],
)
const { data: pembayaranAktif } = useLiveQuery<PembayaranUtang[]>(
  () => db.pembayaranUtang.filter((p) => p.deletedAt === null).toArray(),
  [],
)

const hariIni = getTodayIso()
const filter = ref<Filter>('semua')
const tampilkanLunas = ref(false)
const terbuka = ref<Set<string>>(new Set())
const hapusBayarKonfirmasi = ref<string | null>(null)

const ringkasan = computed(() => hitungRingkasanUtang(utangAktif.value, pembayaranAktif.value, hariIni))

const kelompok = computed<KelompokOrang[]>(() => {
  const semua = kelompokkanPerOrang(utangAktif.value, pembayaranAktif.value, hariIni)
  const hasil: KelompokOrang[] = []
  for (const k of semua) {
    const daftar = k.daftar.filter(
      (s) =>
        (filter.value === 'semua' || s.utang.jenis === filter.value) &&
        (tampilkanLunas.value || !s.lunas),
    )
    if (daftar.length > 0) hasil.push({ ...k, daftar })
  }
  return hasil
})

const jumlahLunasTersembunyi = computed(() => {
  if (tampilkanLunas.value) return 0
  return kelompokkanPerOrang(utangAktif.value, pembayaranAktif.value, hariIni).reduce(
    (acc, k) => acc + k.daftar.filter((s) => s.lunas).length,
    0,
  )
})

const saranNama = computed(() =>
  [...new Set(utangAktif.value.map((u) => u.nama))].sort((a, b) => a.localeCompare(b)),
)

function labelBersih(k: KelompokOrang): string {
  if (k.bersih > 0) return `${k.nama} berhutang ke kamu ${formatRupiah(k.bersih)}`
  if (k.bersih < 0) return `Kamu berhutang ke ${k.nama} ${formatRupiah(-k.bersih)}`
  return k.hutangSisa === 0 && k.piutangSisa === 0 ? 'Semua lunas' : 'Impas (saling hutang sama besar)'
}

function kelasBersih(k: KelompokOrang): string {
  if (k.bersih > 0) return 'positif'
  if (k.bersih < 0) return 'negatif'
  return 'netral'
}

function labelJatuhTempo(s: StatusUtang): { teks: string; telat: boolean } | null {
  const selisih = s.selisihHariJatuhTempo
  if (selisih === null) return null
  if (selisih > 0) return { teks: `Terlambat ${selisih} hari`, telat: true }
  if (selisih === 0) return { teks: 'Jatuh tempo hari ini', telat: true }
  return { teks: `${-selisih} hari lagi`, telat: false }
}

function toggleKelompok(kunci: string) {
  const baru = new Set(terbuka.value)
  if (baru.has(kunci)) baru.delete(kunci)
  else baru.add(kunci)
  terbuka.value = baru
}

const formTerbuka = ref(false)
const utangDiedit = ref<Utang | null>(null)
const namaAwal = ref('')

function bukaTambah(nama = '') {
  utangDiedit.value = null
  namaAwal.value = nama
  formTerbuka.value = true
}

function bukaUbah(u: Utang) {
  utangDiedit.value = u
  namaAwal.value = ''
  formTerbuka.value = true
}

const bayarTerbuka = ref(false)
const statusBayar = ref<StatusUtang | null>(null)

function bukaBayar(s: StatusUtang) {
  statusBayar.value = s
  bayarTerbuka.value = true
}

async function klikHapusPembayaran(id: string) {
  if (hapusBayarKonfirmasi.value !== id) {
    hapusBayarKonfirmasi.value = id
    return
  }
  hapusBayarKonfirmasi.value = null
  await hapusPembayaran(id)
}
</script>

<template>
  <div class="utang-page">
    <div class="page-head">
      <h1 class="page-title">Hutang Piutang</h1>
      <button type="button" class="add-btn tap-target" @click="bukaTambah()">
        <Plus :size="18" />
        <span>Catat</span>
      </button>
    </div>

    <section class="ringkasan" aria-label="Ringkasan">
      <div class="card sum-card sum-hutang">
        <span class="sum-label">Hutang saya</span>
        <strong class="sum-value num-tabular">{{ formatRupiah(ringkasan.totalHutang) }}</strong>
      </div>
      <div class="card sum-card sum-piutang">
        <span class="sum-label">Piutang saya</span>
        <strong class="sum-value num-tabular">{{ formatRupiah(ringkasan.totalPiutang) }}</strong>
      </div>
    </section>

    <div class="filter-row" role="tablist" aria-label="Filter jenis">
      <button
        v-for="f in ['semua', 'hutang', 'piutang'] as Filter[]"
        :key="f"
        type="button"
        class="chip"
        :class="{ aktif: filter === f }"
        @click="filter = f"
      >
        {{ f === 'semua' ? 'Semua' : f === 'hutang' ? 'Hutang' : 'Piutang' }}
      </button>
      <label class="lunas-toggle">
        <input v-model="tampilkanLunas" type="checkbox" />
        <span>Tampilkan lunas</span>
      </label>
    </div>

    <section v-if="kelompok.length === 0" class="card kosong">
      <HandCoins :size="28" />
      <p v-if="utangAktif.length === 0">
        Belum ada catatan. Ketuk <strong>Catat</strong> untuk menambah hutang atau piutang.
      </p>
      <p v-else>
        Tidak ada catatan yang cocok dengan filter.
        <span v-if="jumlahLunasTersembunyi > 0">
          {{ jumlahLunasTersembunyi }} catatan lunas disembunyikan.
        </span>
      </p>
    </section>

    <section v-for="k in kelompok" :key="k.kunci" class="card orang">
      <button
        type="button"
        class="orang-head"
        :aria-expanded="terbuka.has(k.kunci)"
        @click="toggleKelompok(k.kunci)"
      >
        <div class="orang-meta">
          <span class="orang-nama">{{ k.nama }}</span>
          <span class="orang-bersih" :class="kelasBersih(k)">{{ labelBersih(k) }}</span>
        </div>
        <ChevronDown v-if="terbuka.has(k.kunci)" :size="18" class="muted" />
        <ChevronRight v-else :size="18" class="muted" />
      </button>

      <div v-if="terbuka.has(k.kunci)" class="orang-isi">
        <article v-for="s in k.daftar" :key="s.utang.id" class="rekaman">
          <div class="rek-head">
            <span class="badge" :class="s.utang.jenis">
              {{ s.utang.jenis === 'hutang' ? 'Hutang' : 'Piutang' }}
            </span>
            <span class="rek-tanggal">{{ formatTanggalPendek(s.utang.tanggal) }}</span>
            <span v-if="s.lunas" class="badge lunas">Lunas</span>
            <span
              v-else-if="labelJatuhTempo(s)"
              class="badge tempo"
              :class="{ telat: labelJatuhTempo(s)?.telat }"
            >
              {{ labelJatuhTempo(s)?.teks }}
            </span>
            <button
              type="button"
              class="icon-btn tap-target"
              :aria-label="`Ubah catatan ${s.utang.nama}`"
              @click="bukaUbah(s.utang)"
            >
              <Pencil :size="15" />
            </button>
          </div>

          <div class="rek-angka num-tabular">
            <span>Sisa <strong>{{ formatRupiah(s.sisa) }}</strong></span>
            <span class="muted">dari {{ formatRupiah(s.utang.nominal) }}</span>
          </div>

          <div class="progres" role="progressbar" :aria-valuenow="s.persen" aria-valuemin="0" aria-valuemax="100">
            <div class="progres-isi" :class="s.utang.jenis" :style="{ width: `${s.persen}%` }"></div>
          </div>

          <p v-if="s.utang.catatan" class="rek-catatan">{{ s.utang.catatan }}</p>
          <p v-if="s.utang.pengaruhiSaldo" class="rek-catatan">Ikut mengubah saldo dompet</p>

          <ul v-if="s.pembayaran.length" class="bayar-list">
            <li v-for="p in s.pembayaran" :key="p.id" class="bayar-item">
              <span class="bayar-info num-tabular">
                {{ formatTanggalPendek(p.tanggal) }} · {{ formatRupiah(p.nominal) }}
                <span v-if="p.catatan" class="muted"> · {{ p.catatan }}</span>
              </span>
              <button
                type="button"
                class="hapus-bayar"
                :aria-label="`Hapus pembayaran ${formatRupiah(p.nominal)}`"
                @click="klikHapusPembayaran(p.id)"
              >
                <template v-if="hapusBayarKonfirmasi === p.id">Yakin?</template>
                <X v-else :size="14" />
              </button>
            </li>
          </ul>

          <button
            v-if="!s.lunas"
            type="button"
            class="btn-bayar tap-target"
            @click="bukaBayar(s)"
          >
            {{ s.utang.jenis === 'hutang' ? 'Bayar' : 'Terima pembayaran' }}
          </button>
        </article>

        <button type="button" class="btn-tambah-orang tap-target" @click="bukaTambah(k.nama)">
          <Plus :size="16" />
          <span>Catat baru untuk {{ k.nama }}</span>
        </button>
      </div>
    </section>

    <UtangFormModal
      :open="formTerbuka"
      :utang="utangDiedit"
      :nama-awal="namaAwal"
      :saran-nama="saranNama"
      @close="formTerbuka = false"
    />
    <BayarUtangModal :open="bayarTerbuka" :status="statusBayar" @close="bayarTerbuka = false" />
  </div>
</template>

<style scoped>
.utang-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.page-title {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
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

.ringkasan {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.sum-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.sum-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.sum-value {
  font-size: 18px;
  font-weight: 800;
  overflow-wrap: anywhere;
}

.sum-hutang .sum-value {
  color: var(--danger-text);
}

.sum-piutang .sum-value {
  color: var(--accent-primary-text);
}

.filter-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  min-height: 36px;
  padding: 0 14px;
  border-radius: var(--radius-pill);
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 700;
}

.chip.aktif {
  background: var(--accent-primary);
  color: #ffffff;
}

.lunas-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  font-size: 12px;
  color: var(--text-secondary);
}

.lunas-toggle input {
  accent-color: var(--accent-primary);
}

.kosong {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
  color: var(--text-secondary);
  font-size: 13px;
}

.kosong p {
  margin: 0;
}

.orang {
  padding: 4px 12px;
  min-width: 0;
}

.orang-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 58px;
  text-align: left;
}

.orang-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.orang-nama {
  font-weight: 800;
  font-size: 15px;
  overflow-wrap: anywhere;
}

.orang-bersih {
  font-size: 12px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.orang-bersih.positif {
  color: var(--accent-primary-text);
}

.orang-bersih.negatif {
  color: var(--danger-text);
}

.orang-bersih.netral {
  color: var(--text-secondary);
}

.muted {
  color: var(--text-secondary);
}

.orang-isi {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 0 12px;
}

.rekaman {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-control);
  min-width: 0;
}

.rek-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.rek-tanggal {
  font-size: 12px;
  color: var(--text-secondary);
}

.icon-btn {
  margin-left: auto;
  border-radius: 10px;
  color: var(--text-secondary);
}

.badge {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 700;
}

.badge.hutang {
  background: var(--danger-soft);
  color: var(--danger-text);
}

.badge.piutang,
.badge.lunas {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.badge.tempo {
  background: var(--bg-subtle);
  color: var(--text-secondary);
}

.badge.tempo.telat {
  background: var(--danger-soft);
  color: var(--danger-text);
}

.rek-angka {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 14px;
}

.progres {
  height: 6px;
  border-radius: 999px;
  background: var(--bg-subtle);
  overflow: hidden;
}

.progres-isi {
  height: 100%;
  border-radius: 999px;
}

.progres-isi.hutang {
  background: var(--danger-text);
}

.progres-isi.piutang {
  background: var(--accent-primary);
}

.rek-catatan {
  margin: 0;
  font-size: 12px;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.bayar-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.bayar-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.bayar-info {
  min-width: 0;
  overflow-wrap: anywhere;
}

.hapus-bayar {
  min-width: 30px;
  min-height: 30px;
  padding: 0 6px;
  border-radius: 8px;
  color: var(--danger-text);
  font-size: 11px;
  font-weight: 700;
}

.btn-bayar {
  border-radius: var(--radius-control);
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  font-weight: 700;
  font-size: 13px;
}

.btn-tambah-orang {
  gap: 6px;
  border-radius: var(--radius-control);
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 700;
}
</style>
