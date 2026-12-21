<script setup lang="ts">
import AppShell from '@/components/AppShell.vue'
import TransaksiSheet from '@/components/TransaksiSheet.vue'
import { useTheme } from '@/composables/useTheme'
import { useTransaksiSheet } from '@/composables/useTransaksiSheet'

useTheme()

const { bukaTambah } = useTransaksiSheet()
</script>

<template>
  <AppShell @open-input="bukaTambah('pengeluaran')">
    <RouterView />
  </AppShell>

  <TransaksiSheet />
</template>
