# ItoCash

Aplikasi web pencatat keuangan pribadi (*offline-first* PWA) yang ringan, cepat, dan ramah ponsel (360–430 px) dengan tampilan bersih terinspirasi Spendee dan struktur fitur Ollo.

## Tujuan & Fitur Tahap 1

- **Multi-dompet & Transaksi**: Pengelolaan dompet (Tunai, bank, e-wallet), pemasukan, pengeluaran, transfer antar dompet, dan biaya admin terpisah.
- **Input Cepat Satu Baris & Kategori 2 Tingkat**: Catat banyak item sekaligus (contoh: `ke cafe beli es teh 5k, nasi goreng 10, ada parkir`) lengkap dengan aturan otomatis dan kata kunci kategori.
- **Anggaran & Target Tabungan**: Batas bulanan per kategori utama & total, sisa aman per hari, peringatan toast (80% & 100%), serta target tabungan terpisah dari pengeluaran.
- **Statistik & Perbandingan Bulan Lalu**: Grafik donat kategori utama + rincian subkategori, batang Bulanan/Harian, tren 6–12 bulan, heatmap pengeluaran harian, dan selisih vs bulan lalu.
- **Offline PWA, Mode Gelap & Cadangan**: Berjalan penuh tanpa internet, tema tersimpan tanpa kilatan warna, streak harian, serta ekspor/impor JSON dan ekspor CSV.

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
- Menguji hasil build produksi secara lokal:
  ```bash
  npm run preview
  ```

## Cara Pasang ke Layar Utama HP (PWA)

1. Buka alamat GitHub Pages ItoCash di browser HP setelah proses deploy selesai.
2. **Android (Chrome)**: Ketuk menu titik tiga di kanan atas → pilih **Tambahkan ke layar utama** / **Instal aplikasi**.
3. **iPhone (Safari)**: Ketuk tombol **Bagikan** (ikon kotak dengan panah ke atas) → pilih **Tambahkan ke Layar Utama**.
4. Setelah terpasang, ItoCash dapat dibuka layaknya aplikasi mandiri dan tetap berjalan normal tanpa koneksi internet.

## Cara Cadangan & Pemulihan Data

Seluruh data Tahap 1 tersimpan lokal di browser perangkatmu (`IndexedDB`), bukan di server.

1. Buka menu **Pengaturan** → bagian **Cadangan & Ekspor Data**.
2. Ketuk **Ekspor JSON** untuk mengunduh cadangan penuh seluruh tabel (simpan berkas JSON di tempat pribadi karena berisi catatan keuanganmu), atau **Ekspor CSV** untuk membuka daftar transaksi di Excel/Sheets.
3. Untuk memulihkan atau memindahkan data ke perangkat lain, pilih mode impor:
   - **Gabungkan (terbaru menang)**: Menambahkan data baru dan memperbarui catatan dengan `updatedAt` lebih baru tanpa menghapus data lain.
   - **Ganti semua data**: Menghapus data lokal saat ini (dengan konfirmasi) lalu menggantinya persis sesuai berkas cadangan JSON.
4. ItoCash akan menampilkan pengingat ringan di Pengaturan bila sudah lebih dari **14 hari** sejak cadangan terakhir.

## Deploy Otomatis

Push ke branch `main` akan menjalankan `.github/workflows/deploy.yml` (`npm ci`, `npm test`, `npm run build`) lalu memublikasikan folder `dist/` ke GitHub Pages.

## Status Tahap

- **Tahap 1 — Langkah 1 s.d. 6 (Selesai)**: Seluruh fitur inti lokal (F1–F10), PWA offline, ekspor/impor JSON & CSV, pengujian Vitest, dan workflow deploy GitHub Pages selesai.
- **Tahap 2 & 3 (Berikutnya)**: Sinkronisasi Google Sheets via Apps Script dan draf otomatis dari email bukti bayar Gmail.
