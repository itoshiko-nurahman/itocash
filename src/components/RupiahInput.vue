<script setup lang="ts">
import { computed, nextTick, ref, useAttrs, watch } from 'vue'

/**
 * Kolom nominal uang: awalan "Rp" tetap terlihat, angka diberi titik ribuan saat diketik.
 * Nilai yang dikirim ke v-model selalu teks berisi digit saja (boleh diawali "-" bila
 * allowNegative aktif), jadi parser lama yang membuang karakter non-digit tetap berfungsi.
 */
defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    modelValue: string | number | null | undefined
    allowNegative?: boolean
  }>(),
  { allowNegative: false },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const inputEl = ref<HTMLInputElement | null>(null)
const atributMasuk = useAttrs()
// Semua atribut kecuali class dan style (sudah dipakai pembungkus) diteruskan ke input
const atributInput = computed(() => {
  const { class: _kelas, style: _gaya, ...sisa } = atributMasuk
  return sisa
})

/** Mengubah teks bebas menjadi digit murni (dengan tanda minus opsional di depan) */
function bersihkan(teks: string): string {
  const negatif = props.allowNegative && teks.trim().startsWith('-')
  const digit = teks.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  return negatif ? `-${digit}` : digit
}

/** Tanda minus tunggal (belum ada angka) dianggap kosong agar tidak terhapus saat sinkron dengan induk */
function nilaiBaku(teks: string): string {
  const hasil = bersihkan(teks)
  return hasil === '-' ? '' : hasil
}

function format(nilai: string | number | null | undefined): string {
  const mentah = bersihkan(String(nilai ?? ''))
  if (mentah === '' || mentah === '-') return mentah
  const negatif = mentah.startsWith('-')
  const digit = negatif ? mentah.slice(1) : mentah
  const berformat = digit.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return negatif ? `-${berformat}` : berformat
}

const tampil = ref(format(props.modelValue))

watch(
  () => props.modelValue,
  (baru) => {
    // Sinkronkan hanya bila nilai dari luar berbeda dari yang sedang diketik
    if (nilaiBaku(String(baru ?? '')) !== nilaiBaku(tampil.value)) {
      tampil.value = format(baru)
    }
  },
)

async function saatMengetik(e: Event) {
  const el = e.target as HTMLInputElement
  const posisi = el.selectionStart ?? el.value.length
  const digitSebelumKursor = el.value.slice(0, posisi).replace(/\D/g, '').length

  const mentah = bersihkan(el.value)
  tampil.value = format(mentah)
  el.value = tampil.value
  emit('update:modelValue', mentah === '-' ? '' : mentah)

  // Kembalikan kursor ke digit yang sama setelah titik ribuan disisipkan
  await nextTick()
  let hitung = 0
  let posisiBaru = tampil.value.length
  if (digitSebelumKursor === 0) {
    posisiBaru = tampil.value.startsWith('-') ? 1 : 0
  } else {
    for (let i = 0; i < tampil.value.length; i++) {
      if (/\d/.test(tampil.value[i]!)) hitung++
      if (hitung === digitSebelumKursor) {
        posisiBaru = i + 1
        break
      }
    }
  }
  el.setSelectionRange(posisiBaru, posisiBaru)
}
</script>

<template>
  <!-- Kelas dari induk dipasang di pembungkus agar gaya input induk (bingkai, tinggi) ikut berlaku -->
  <div class="rupiah-wrap" :class="$attrs.class">
    <span class="rupiah-prefix" aria-hidden="true">Rp</span>
    <input
      v-bind="atributInput"
      ref="inputEl"
      class="rupiah-field"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      :value="tampil"
      @input="saatMengetik"
    />
  </div>
</template>

<style scoped>
.rupiah-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.rupiah-wrap:focus-within {
  border-color: var(--accent-primary);
}

.rupiah-prefix {
  flex: none;
  font-weight: 600;
  color: var(--text-secondary);
}

.rupiah-field {
  flex: 1;
  min-width: 0;
  width: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-variant-numeric: inherit;
}

.rupiah-field::placeholder {
  color: var(--text-tertiary, var(--text-secondary));
  font-weight: 400;
}
</style>
