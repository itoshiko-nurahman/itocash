<script setup lang="ts">
import { ref, watch } from 'vue'
import { Delete } from 'lucide-vue-next'

const props = defineProps<{
  modelValue: number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: number): void
}>()

const ekspresi = ref(props.modelValue > 0 ? String(Math.round(props.modelValue)) : '')

watch(
  () => props.modelValue,
  (baru) => {
    const hasilSaatIni = evaluasiEkspresi(ekspresi.value)
    if (Math.round(baru) !== hasilSaatIni) {
      ekspresi.value = baru > 0 ? String(Math.round(baru)) : ''
    }
  },
)

/**
 * Parser aritmetika sederhana tanpa eval() untuk +, -, ×, ÷.
 * Selalu mengembalikan bilangan bulat Rupiah >= 0.
 */
function evaluasiEkspresi(raw: string): number {
  const bersih = raw.replace(/\s+/g, '').replace(/[+\-×÷]+$/g, '')
  if (!bersih) return 0

  const tokens = bersih.match(/\d+|[+\-×÷]/g)
  if (!tokens || tokens.length === 0) return 0

  // Langkah 1: proses × dan ÷ terlebih dahulu
  const tahap1: (number | string)[] = []
  let i = 0
  while (i < tokens.length) {
    const t = tokens[i]
    if ((t === '×' || t === '÷') && tahap1.length > 0 && i + 1 < tokens.length) {
      const kiri = Number(tahap1.pop())
      const kanan = Number(tokens[i + 1])
      if (t === '×') {
        tahap1.push(kiri * kanan)
      } else {
        tahap1.push(kanan === 0 ? 0 : kiri / kanan)
      }
      i += 2
    } else if (t === '+' || t === '-') {
      tahap1.push(t)
      i += 1
    } else {
      tahap1.push(Number(t))
      i += 1
    }
  }

  // Langkah 2: proses + dan -
  let total = typeof tahap1[0] === 'number' ? tahap1[0] : 0
  for (let j = 1; j < tahap1.length; j += 2) {
    const op = tahap1[j]
    const val = Number(tahap1[j + 1] ?? 0)
    if (op === '+') total += val
    else if (op === '-') total -= val
  }

  if (!Number.isFinite(total)) return 0
  return Math.max(0, Math.round(total))
}

function sinkronkan() {
  emit('update:modelValue', evaluasiEkspresi(ekspresi.value))
}

function tekanAngka(digit: string) {
  if (ekspresi.value.length >= 24) return
  if (ekspresi.value === '' && (digit === '0' || digit === '000')) return
  ekspresi.value += digit
  sinkronkan()
}

function tekanOperator(op: '+' | '-' | '×' | '÷') {
  if (!ekspresi.value) return
  if (/[+\-×÷]$/.test(ekspresi.value)) {
    ekspresi.value = ekspresi.value.slice(0, -1) + op
  } else {
    ekspresi.value += op
  }
}

function tekanHapus() {
  ekspresi.value = ekspresi.value.slice(0, -1)
  sinkronkan()
}

function tekanBersihkan() {
  ekspresi.value = ''
  emit('update:modelValue', 0)
}

function tekanSamaDengan() {
  const hasil = evaluasiEkspresi(ekspresi.value)
  ekspresi.value = hasil > 0 ? String(hasil) : ''
  emit('update:modelValue', hasil)
}
</script>

<template>
  <div class="numpad-wrap">
    <div v-if="/[+\-×÷]/.test(ekspresi)" class="expr-bar num-tabular">
      {{ ekspresi }}
    </div>

    <div class="numpad-grid">
      <button type="button" class="key key-util" @click="tekanBersihkan">C</button>
      <button type="button" class="key key-op" @click="tekanOperator('÷')">÷</button>
      <button type="button" class="key key-op" @click="tekanOperator('×')">×</button>
      <button type="button" class="key key-util" aria-label="Hapus digit" @click="tekanHapus">
        <Delete :size="18" />
      </button>

      <button type="button" class="key" @click="tekanAngka('7')">7</button>
      <button type="button" class="key" @click="tekanAngka('8')">8</button>
      <button type="button" class="key" @click="tekanAngka('9')">9</button>
      <button type="button" class="key key-op" @click="tekanOperator('-')">−</button>

      <button type="button" class="key" @click="tekanAngka('4')">4</button>
      <button type="button" class="key" @click="tekanAngka('5')">5</button>
      <button type="button" class="key" @click="tekanAngka('6')">6</button>
      <button type="button" class="key key-op" @click="tekanOperator('+')">+</button>

      <button type="button" class="key" @click="tekanAngka('1')">1</button>
      <button type="button" class="key" @click="tekanAngka('2')">2</button>
      <button type="button" class="key" @click="tekanAngka('3')">3</button>
      <button type="button" class="key key-eq" @click="tekanSamaDengan">=</button>

      <button type="button" class="key key-zero" @click="tekanAngka('0')">0</button>
      <button type="button" class="key" @click="tekanAngka('000')">000</button>
    </div>
  </div>
</template>

<style scoped>
.numpad-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.expr-bar {
  text-align: right;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  padding: 2px 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.numpad-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.key {
  min-height: 44px;
  border-radius: 10px;
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.12s ease, transform 0.08s ease;
}

.key:active {
  transform: scale(0.97);
}

.key-op {
  background: var(--accent-primary-soft);
  color: var(--accent-primary-text);
  font-size: 18px;
}

.key-util {
  color: var(--text-secondary);
}

.key-eq {
  grid-row: span 2;
  background: var(--accent-primary);
  color: #ffffff;
  font-size: 20px;
}

.key-zero {
  grid-column: span 2;
}
</style>
