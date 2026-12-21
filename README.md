# ItoCash

Aplikasi web pencatat keuangan pribadi (*offline-first* PWA) yang ringan, cepat, dan ramah ponsel (360–430 px) dengan tampilan bersih terinspirasi Spendee dan struktur fitur Ollo.

## Tujuan

- Mencatat pengeluaran, pemasukan, dan transfer antar dompet secara cepat (termasuk input cepat satu baris) tanpa perlu server atau login di Tahap 1.
- Menyimpan seluruh data secara lokal di browser menggunakan IndexedDB (`Dexie.js`), siap diekspor/impor (CSV & JSON) dan disiapkan untuk sinkronisasi Google Sheets (Tahap 2) serta parser email Gmail (Tahap 3).

## Cara Menjalankan

Pastikan Node.js (v20+) dan npm sudah terpasang, lalu jalankan di folder proyek:

```bash
npm install
npm run dev
```

Perintah lainnya:

- Menjalankan pengujian unit (Vitest):
  ```bash
  npm test
  ```
- Membangun versi produksi (termasuk Service Worker & manifest PWA):
  ```bash
  npm run build
  ```

## Status Tahap

- **Tahap 1 — Langkah 1 (Selesai)**: Fondasi Vite + Vue 3 + TypeScript, skema IndexedDB (`Dexie.js`), seed dompet & kategori 2 tingkat bawaan, token desain mode terang/gelap, dan cangkang navigasi mobile-first.
- **Tahap 1 — Langkah 2–6 (Berikutnya)**: Pengelolaan dompet & transaksi + biaya admin, input cepat satu baris, anggaran & target tabungan, statistik & riwayat berfilter, serta ekspor/impor & deploy GitHub Pages.
