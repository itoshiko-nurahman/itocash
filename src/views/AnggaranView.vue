<template>
  <div class="stack">
    <div class="head">
      <h1 class="page-title">Anggaran</h1>
      <RouterLink to="/target-tabungan" class="pill pill-info">Target Tabungan</RouterLink>
    </div>
    <div class="card">
      <p class="muted" style="margin: 0">
        Anggaran bulanan per kategori induk, peringatan mendekati batas, dan sisa aman per hari akan dibangun di Langkah 4.
      </p>
    </div>
  </div>
</template>

<style scoped>
.stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
