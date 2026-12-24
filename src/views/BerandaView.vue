<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  HandCoins,
  Mail,
  PiggyBank,
  Scale,
  Wallet,
} from 'lucide-vue-next'
import { db } from '@/db/database'
import { useAngkaAnimasi } from '@/composables/useAngkaAnimasi'
import { useLiveQuery } from '@/composables/useLiveQuery'
import IkonKategori from '@/components/IkonKategori.vue'
import { useTransaksiSheet } from '@/composables/useTransaksiSheet'
import { hitungRingkasanBulan, hitungSaldoDompet } from '@/services/dompetService'
import { hitungTotalDisisihkan } from '@/services/tabunganService'
import { hitungRingkasanUtang } from '@/services/utangService'
import {
  formatBulanTahun,
  formatRupiah,
  formatTanggalPendek,
  getCurrentMonthIso,
  getTodayIso,
} from '@/utils/format'
import type {
  Dompet,
  Kategori,
  PembayaranUtang,
  SetoranTabungan,
  TargetTabungan,
  Transaksi,
  Utang,
} from '@/types/models'

const bulanIni = getCurrentMonthIso()
const { bukaUbah } = useTransaksiSheet()

const { data: daftarDompet } = useLiveQuery<Dompet[]>(
  () => db.dompet.filter((d) => d.deletedAt === null).sortBy('urutan'),
  [],
)

const { data: transaksiAktif } = useLiveQuery<Transaksi[]>(
  () => db.transaksi.filter((t) => t.deletedAt === null).toArray(),
  [],
)

const { data: daftarKategori } = useLiveQuery<Kategori[]>(
  () => db.kategori.filter((k) => k.deletedAt === null).toArray(),
  [],
)

const { data: daftarTarget } = useLiveQuery<TargetTabungan[]>(
  () => db.targetTabungan.filter((t) => t.deletedAt === null).toArray(),
  [],
)

const { data: daftarSetoran } = useLiveQuery<SetoranTabungan[]>(
  () => db.setoranTabungan.filter((s) => s.deletedAt === null).toArray(),
  [],
)

// Daftar dompet bisa disembunyikan; pilihan diingat per perangkat
const KUNCI_DOMPET_TERTUTUP = 'itocash:beranda-dompet-tertutup'

function bacaDompetTertutup(): boolean {
  try {
    return localStorage.getItem(KUNCI_DOMPET_TERTUTUP) === '1'
  } catch {
    return false
  }
}

const dompetTertutup = ref(bacaDompetTertutup())

watch(dompetTertutup, (nilai) => {
  try {
    localStorage.setItem(KUNCI_DOMPET_TERTUTUP, nilai ? '1' : '0')
  } catch {
    // penyimpanan tidak tersedia: pilihan hanya berlaku selama sesi ini
  }
})

const { data: utangAktif } = useLiveQuery<Utang[]>(
  () => db.utang.filter((u) => u.deletedAt === null).toArray(),
  [],
)

const { data: pembayaranUtangAktif } = useLiveQuery<PembayaranUtang[]>(
  () => db.pembayaranUtang.filter((p) => p.deletedAt === null).toArray(),
  [],
)

const ringkasanUtang = computed(() =>
  hitungRingkasanUtang(utangAktif.value, pembayaranUtangAktif.value, getTodayIso()),
)

const { data: jumlahDrafMenunggu } = useLiveQuery<number>(
  () =>
    db.draf
      .filter((d) => d.deletedAt === null && (d.status === 'baru' || d.status === 'gagal-parse'))
      .count(),
  0,
)

const dompetMap = computed(() => new Map(daftarDompet.value.map((d) => [d.id, d])))
const kategoriMap = computed(() => new Map(daftarKategori.value.map((k) => [k.id, k])))

const dompetDenganSaldo = computed(() =>
  daftarDompet.value.map((d) => ({
    dompet: d,
    saldo: hitungSaldoDompet(d, transaksiAktif.value, utangAktif.value, pembayaranUtangAktif.value),
  })),
)

const totalSaldo = computed(() =>
  dompetDenganSaldo.value.reduce((acc, item) => acc + item.saldo, 0),
)

const totalSaldoTampil = useAngkaAnimasi(() => totalSaldo.value)

const totalDisisihkan = computed(() =>
  hitungTotalDisisihkan(daftarTarget.value, daftarSetoran.value),
)
const bisaDipakai = computed(() => totalSaldo.value - totalDisisihkan.value)

const ringkasanBulan = computed(() => hitungRingkasanBulan(transaksiAktif.value, bulanIni))

const transaksiTerbaru = computed(() =>
  [...transaksiAktif.value]
    .sort((a, b) => {
      const cmpTgl = b.tanggal.localeCompare(a.tanggal)
      if (cmpTgl !== 0) return cmpTgl
      return (b.waktu || '').localeCompare(a.waktu || '') || b.createdAt.localeCompare(a.createdAt)
    })
    .slice(0, 5),
)

function judulTransaksi(trx: Transaksi): string {
  if (trx.jenis === 'transfer') {
    const asal = dompetMap.value.get(trx.dompetId)?.nama ?? 'Dompet'
    const tujuan = dompetMap.value.get(trx.dompetTujuanId ?? '')?.nama ?? 'Dompet'
    return `${asal} → ${tujuan}`
  }
  if (trx.jenis === 'penyesuaian') return 'Penyesuaian Saldo'
  return kategoriMap.value.get(trx.kategoriId ?? '')?.nama ?? 'Tanpa Kategori'
}

function subjudulTransaksi(trx: Transaksi): string {
  const bagian: string[] = [formatTanggalPendek(trx.tanggal)]
  if (trx.jenis !== 'transfer') {
    const namaDompet = dompetMap.value.get(trx.dompetId)?.nama
    if (namaDompet) bagian.push(namaDompet)
  }
  if (trx.catatan) bagian.push(trx.catatan)
  return bagian.join(' · ')
}
</script>

<template>
  <div class="beranda">
    <div class="beranda-kolom">
    <!-- Kartu Utama: Total Saldo + Pil Pemasukan & Pengeluaran + Selisih Bulan Lalu -->
    <section class="card hero-card">
      <div class="hero-top">
        <span class="hero-label">Total Saldo</span>
        <span class="hero-month">{{ formatBulanTahun(bulanIni) }}</span>
      </div>

      <div class="hero-balance num-tabular">{{ formatRupiah(totalSaldoTampil) }}</div>

      <RouterLink v-if="totalDisisihkan > 0" to="/target-tabungan" class="hero-sisih num-tabular">
        <span>
          Bisa dipakai
          <strong>{{ formatRupiah(Math.max(0, bisaDipakai)) }}</strong>
        </span>
        <span>
          Disisihkan
          <strong>{{ formatRupiah(totalDisisihkan) }}</strong>
        </span>
      </RouterLink>
      <p v-if="totalDisisihkan > 0 && bisaDipakai < 0" class="hero-terpakai num-tabular" role="status">
        Uang yang disisihkan sudah terpakai {{ formatRupiah(-bisaDipakai) }}.
      </p>

      <div class="cashflow-pills">
        <div class="pill pill-income num-tabular">
          <ArrowDownLeft :size="15" />
          <span>{{ formatRupiah(ringkasanBulan.pemasukan) }}</span>
        </div>
        <div class="pill pill-expense num-tabular">
          <ArrowUpRight :size="15" />
          <span>{{ formatRupiah(ringkasanBulan.pengeluaran) }}</span>
        </div>
      </div>

      <p class="hero-diff num-tabular">
        Selisih pengeluaran vs bulan lalu:
        <strong>
          {{
            formatRupiah(ringkasanBulan.selisihPengeluaranBulanLalu, {
              tampilkanTanda: true,
            })
          }}
        </strong>
      </p>
    </section>

    <!-- Akses 1 Ketukan: Dompet & Target Tabungan -->
    <section class="quick-grid" aria-label="Akses cepat">
      <RouterLink to="/dompet" class="card quick-tile">
        <div class="tile-icon tile-icon-wallet">
          <Wallet :size="20" />
        </div>
        <div class="tile-body">
          <span class="tile-title">Dompet</span>
          <span class="tile-sub num-tabular">{{ daftarDompet.length }} akun aktif</span>
        </div>
        <ChevronRight :size="18" class="muted" />
      </RouterLink>

      <RouterLink to="/target-tabungan" class="card quick-tile">
        <div class="tile-icon tile-icon-saving">
          <PiggyBank :size="20" />
        </div>
        <div class="tile-body">
          <span class="tile-title">Target Tabungan</span>
          <span class="tile-sub num-tabular">{{ daftarTarget.length }} target aktif</span>
        </div>
        <ChevronRight :size="18" class="muted" />
      </RouterLink>

      <RouterLink to="/hutang-piutang" class="card quick-tile quick-tile-lebar">
        <div class="tile-icon tile-icon-utang">
          <HandCoins :size="20" />
        </div>
        <div class="tile-body">
          <span class="tile-title">Hutang Piutang</span>
          <span class="tile-sub num-tabular">
            Hutang {{ formatRupiah(ringkasanUtang.totalHutang) }} · Piutang
            {{ formatRupiah(ringkasanUtang.totalPiutang) }}
          </span>
        </div>
        <ChevronRight :size="18" class="muted" />
      </RouterLink>
    </section>

    <!-- Banner Draf Gmail Menunggu Konfirmasi -->
    <RouterLink v-if="jumlahDrafMenunggu > 0" to="/periksa-draf" class="card draf-banner">
      <div class="tile-icon tile-icon-draf">
        <Mail :size="18" />
      </div>
      <div class="tile-body">
        <span class="tile-title">Periksa Draf Gmail</span>
        <span class="tile-sub num-tabular">
          {{ jumlahDrafMenunggu }} transaksi menunggu konfirmasi
        </span>
      </div>
      <span class="draf-pill num-tabular">{{ jumlahDrafMenunggu }}</span>
      <ChevronRight :size="18" class="muted" />
    </RouterLink>
    </div>

    <div class="beranda-kolom">
    <!-- Daftar Dompet dengan Saldo Terhitung -->
    <section>
      <div class="section-head">
        <h2 class="section-label">Daftar Dompet</h2>
        <div class="section-actions">
          <button
            type="button"
            class="section-toggle"
            :aria-expanded="!dompetTertutup"
            aria-controls="daftar-dompet"
            @click="dompetTertutup = !dompetTertutup"
          >
            {{ dompetTertutup ? 'Tampilkan' : 'Sembunyikan' }}
            <ChevronDown :size="14" class="toggle-chevron" :class="{ 'toggle-chevron-tutup': dompetTertutup }" />
          </button>
          <RouterLink to="/dompet" class="section-link">Kelola</RouterLink>
        </div>
      </div>

      <div v-show="!dompetTertutup" id="daftar-dompet" class="card wallet-list">
        <RouterLink
          v-for="item in dompetDenganSaldo"
          :key="item.dompet.id"
          to="/dompet"
          class="wallet-row"
        >
          <div class="wallet-left">
            <span class="wallet-swatch" :style="{ backgroundColor: item.dompet.warna }"></span>
            <div>
              <div class="wallet-name">{{ item.dompet.nama }}</div>
              <div class="wallet-type">
                {{
                  item.dompet.jenis === 'tunai'
                    ? 'Tunai'
                    : item.dompet.jenis === 'bank'
                      ? 'Bank'
                      : item.dompet.jenis === 'ewallet'
                        ? 'E-Wallet'
                        : 'Lainnya'
                }}
              </div>
            </div>
          </div>
          <div class="wallet-balance num-tabular">{{ formatRupiah(item.saldo) }}</div>
        </RouterLink>
      </div>
    </section>

    <!-- Transaksi Terbaru -->
    <section>
      <div class="section-head">
        <h2 class="section-label">Transaksi Terbaru</h2>
        <RouterLink to="/riwayat" class="section-link">Lihat semua</RouterLink>
      </div>

      <div v-if="transaksiTerbaru.length === 0" class="card empty-card">
        <p class="muted" style="margin: 0; font-size: 13px">
          Belum ada transaksi. Ketuk tombol <strong>+</strong> hijau untuk mulai mencatat.
        </p>
      </div>

      <div v-else class="card trx-list">
        <button
          v-for="trx in transaksiTerbaru"
          :key="trx.id"
          type="button"
          class="trx-row"
          @click="bukaUbah(trx)"
        >
          <div class="trx-left">
            <span v-if="trx.jenis === 'transfer'" class="trx-icon trx-icon-trf">
              <ArrowLeftRight :size="16" />
            </span>
            <span v-else-if="trx.jenis === 'penyesuaian'" class="trx-icon trx-icon-trf">
              <Scale :size="16" />
            </span>
            <IkonKategori
              v-else
              :ikon="kategoriMap.get(trx.kategoriId ?? '')?.ikon"
              :warna="kategoriMap.get(trx.kategoriId ?? '')?.warna"
            />
            <div class="trx-meta">
              <div class="trx-title">{{ judulTransaksi(trx) }}</div>
              <div class="trx-sub">{{ subjudulTransaksi(trx) }}</div>
            </div>
          </div>

          <span
            class="trx-amount num-tabular"
            :class="{
              'amt-in': trx.jenis === 'pemasukan',
              'amt-out': trx.jenis === 'pengeluaran',
              'amt-trf': trx.jenis === 'transfer',
            }"
          >
            {{
              trx.jenis === 'pemasukan'
                ? `+${formatRupiah(trx.nominal)}`
                : trx.jenis === 'pengeluaran'
                  ? `-${formatRupiah(trx.nominal)}`
                  : formatRupiah(trx.nominal, { tampilkanTanda: trx.jenis === 'penyesuaian' })
            }}
          </span>
        </button>
      </div>
    </section>
    </div>
  </div>
</template>

<style scoped>
.beranda {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  min-width: 0;
}

.beranda-kolom {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  align-content: start;
}

/* Layar lebar: dua kolom, ringkasan di kiri, dompet dan transaksi di kanan */
@media (min-width: 1280px) {
  .beranda {
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    gap: 24px;
    align-items: start;
  }
}

.section-actions {
  display: flex;
  align-items: center;
  gap: 14px;
}

.section-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  cursor: pointer;
}

.section-toggle:hover {
  color: var(--text-primary);
}

.toggle-chevron {
  transition: transform 0.2s ease;
}

.toggle-chevron-tutup {
  transform: rotate(-90deg);
}

.hero-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hero-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
}

.hero-label {
  font-weight: 600;
}

.hero-balance {
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
}

.hero-sisih {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--radius-control);
  background: var(--bg-subtle);
  font-size: 12px;
  color: var(--text-secondary);
}

.hero-sisih strong {
  display: block;
  font-size: 15px;
  color: var(--text-primary);
  overflow-wrap: anywhere;
}

.hero-terpakai {
  margin: 0;
  padding: 8px 12px;
  border-radius: var(--radius-control);
  background: var(--danger-soft);
  color: var(--danger-text);
  font-size: 13px;
  font-weight: 600;
}

.cashflow-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.hero-diff {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.hero-diff strong {
  color: var(--text-primary);
}

.quick-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  min-width: 0;
}

.quick-tile {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 10px;
  min-height: 62px;
  min-width: 0;
  overflow: hidden;
  transition: border-color 0.15s ease;
}

.quick-tile :deep(svg) {
  flex-shrink: 0;
}

.quick-tile:hover {
  border-color: var(--accent-primary);
}

.tile-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tile-icon-wallet {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.quick-tile-lebar {
  grid-column: 1 / -1;
}

.tile-icon-utang {
  background: var(--danger-soft);
  color: var(--danger-text);
}

.tile-icon-saving {
  background: var(--info-soft);
  color: var(--info);
}

.draf-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  min-width: 0;
  border-color: var(--accent-primary);
}

.tile-icon-draf {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
}

.draf-pill {
  background: var(--accent-primary);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  flex-shrink: 0;
}

.tile-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.tile-title {
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tile-sub {
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.section-head .section-label {
  margin: 0;
}

.section-link {
  font-size: 13px;
  font-weight: 600;
  color: var(--accent-primary-text);
}

.wallet-list,
.trx-list {
  padding: 4px 14px;
  display: flex;
  flex-direction: column;
}

.wallet-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 54px;
  min-width: 0;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-subtle);
}

.wallet-row:last-child {
  border-bottom: none;
}

.wallet-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.wallet-left > div {
  min-width: 0;
  overflow: hidden;
}

.wallet-swatch {
  width: 12px;
  height: 32px;
  border-radius: 6px;
  flex-shrink: 0;
}

.wallet-name {
  font-weight: 600;
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wallet-type {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wallet-balance {
  font-weight: 700;
  font-size: 14px;
  flex-shrink: 0;
}

.trx-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 58px;
  min-width: 0;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
}

.trx-row:last-child {
  border-bottom: none;
}

.trx-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.trx-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.trx-icon-trf {
  background: var(--info-soft);
  color: var(--info);
}

.trx-meta {
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.trx-title {
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.trx-sub {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.trx-amount {
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}

.amt-in {
  color: var(--accent-primary-text);
}

.amt-out {
  color: var(--danger);
}

.amt-trf {
  color: var(--info);
}

.empty-card {
  text-align: center;
  padding: 20px 16px;
}
</style>
