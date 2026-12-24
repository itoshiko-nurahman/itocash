<script setup lang="ts">
import { computed } from 'vue'
import { IKON_KATEGORI } from '@/utils/ikonKategori'

const props = withDefaults(defineProps<{ ikon?: string; warna?: string; ukuran?: number }>(), {
  ikon: 'tag',
  warna: '#94A3B8',
  ukuran: 34,
})

const komponen = computed(() => IKON_KATEGORI[props.ikon] ?? IKON_KATEGORI.tag)
</script>

<template>
  <span
    class="ikon-kategori"
    aria-hidden="true"
    :style="{ '--warna': warna, width: `${ukuran}px`, height: `${ukuran}px` }"
  >
    <component :is="komponen" :size="Math.round(ukuran * 0.54)" />
  </span>
</template>

<style scoped>
.ikon-kategori {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: 30%;
  background: color-mix(in srgb, var(--warna) 16%, transparent);
  /* Dicampur warna teks supaya tetap terbaca di tema terang dan gelap */
  color: color-mix(in srgb, var(--warna) 78%, var(--text-primary));
}
</style>
