# ItoCash

Aplikasi web pencatat keuangan pribadi yang ringan, cepat, dan nyaman dipakai di HP. Data tersimpan di perangkatmu sendiri (*offline-first* PWA), dan bisa disinkronkan ke Google Sheets milikmu lewat Google Apps Script. Tidak ada server pihak ketiga.

**Coba langsung:** https://itoshiko-nurahman.github.io/itocash/

Tampilan terinspirasi Spendee, struktur fitur terinspirasi Ollo.

## Fitur

- **Multi-dompet.** Tunai, bank, dan e-wallet (BPD DIY Syariah, Bank Jago, DANA, GoPay, ShopeePay). Mendukung pemasukan, pengeluaran, dan transfer antar dompet, termasuk biaya admin yang dicatat terpisah. Saldo bisa disamakan kapan saja; tiap perubahan tercatat di Riwayat sebagai Penyesuaian Saldo.
- **Input cepat satu baris.** Ketik `ke cafe beli es teh 5k, nasi goreng 10, ada parkir` dan aplikasi memecahnya menjadi tiga transaksi, dengan parkir otomatis Rp2.000. Kata kunci, nominal bawaan, dan kategori bisa diatur sendiri.
- **Kategori dua tingkat.** Ubah nama, ikon, kata kunci tebakan, tambah, dan arsipkan.
- **Anggaran dan target tabungan.** Batas bulanan per kategori dan total, sisa aman per hari, peringatan saat mencapai 80% dan 100%. Target tabungan terpisah dari pengeluaran, dan uang yang disisihkan dikurangkan dari "Bisa dipakai" di Beranda.
- **Hutang dan piutang.** Catat uang yang kamu pinjam dan yang kamu pinjamkan, lengkap dengan jatuh tempo, cicilan bertahap, dan riwayat per orang. Tiap catatan bisa dipilih ikut mengubah saldo dompet atau dicatat terpisah, jadi statistik pengeluaran tidak tercampur.
- **Statistik.** Donat per kategori beserta subkategori, grafik batang bulanan dan harian, tren 6 sampai 12 bulan, heatmap pengeluaran harian, dan selisih dibanding bulan lalu.
- **Sinkron Google Sheets (opsional).** Sinkron dua arah antar perangkat. Jika konflik, catatan dengan `updatedAt` terbaru yang menang.
- **Draf transaksi dari Gmail (opsional).** Membaca email notifikasi BPD DIY Syariah dan Bank Jago, lalu menampilkannya di layar **Periksa Draf** untuk kamu konfirmasi sebelum masuk ke riwayat.
- **PWA.** Bisa dipasang di layar utama, jalan tanpa internet, mode terang dan gelap, serta cadangan lewat ekspor atau impor JSON dan ekspor CSV.

## Teknologi

Vue 3, TypeScript, Vite, Dexie (IndexedDB), Chart.js, `vite-plugin-pwa`, Vitest, dan Google Apps Script untuk sinkron dan pembaca Gmail. Deploy ke GitHub Pages lewat GitHub Actions.

## Menjalankan di Komputer

Butuh Node.js 20 atau lebih baru.

```bash
npm install
npm run dev
```

Perintah lain:

| Perintah | Fungsi |
| --- | --- |
| `npm test` | Menjalankan pengujian unit (Vitest) |
| `npm run build` | Membangun versi produksi, termasuk Service Worker dan manifest PWA |
| `npm run preview` | Mencoba hasil build secara lokal |

## Memasang di HP

1. Buka https://itoshiko-nurahman.github.io/itocash/ di browser HP.
2. **Android (Chrome):** menu titik tiga, lalu **Instal aplikasi** atau **Tambahkan ke layar utama**.
3. **iPhone (Safari):** tombol **Bagikan**, lalu **Tambahkan ke Layar Utama**.

Catatan pembaruan: PWA ini memakai mode pembaruan dengan persetujuan. Bila setelah rilis baru yang tampil masih versi lama, tutup aplikasi sepenuhnya lalu buka lagi, atau muat ulang keras (`Ctrl+Shift+R`) di komputer.

## Sinkron Google Sheets dan Draf Gmail

Fitur ini opsional. Semuanya berjalan di akun Google milikmu sendiri.

1. Buat Google Spreadsheet baru, lalu pasang skrip di folder [`apps-script/`](apps-script/) lewat **Ekstensi, Apps Script**.
2. Simpan token rahasia di **Setelan Project, Properti Skrip** dengan nama `TOKEN`. Gunakan string acak minimal 32 karakter. Jangan pernah menulis token di dalam kode.
3. Terapkan sebagai **Aplikasi web**: dijalankan sebagai akun kamu, akses "Siapa saja" (permintaan tetap ditolak tanpa token yang cocok).
4. Di ItoCash, buka **Pengaturan, Sinkron Google Sheets**. Isi URL aplikasi web dan token, lalu klik **Tes koneksi** dan **Sinkron Sekarang**. Ulangi pengisian ini di setiap perangkat.
5. Untuk draf Gmail, jalankan fungsi `pasangTrigger` sekali agar pembacaan email berjalan tiap jam, atau gunakan tombol **Ambil dari Gmail** di layar **Periksa Draf**.

Panduan lengkap langkah demi langkah ada di [`docs/SETUP-APPS-SCRIPT.md`](docs/SETUP-APPS-SCRIPT.md). Sinkron otomatis berjalan saat aplikasi dibuka, dan bisa dipicu manual kapan saja lewat tombol **Sinkron Sekarang**.

## Privasi dan Keamanan

- Semua data utama tersimpan di **IndexedDB pada browser perangkatmu**. Tidak ada akun, tidak ada server ItoCash, dan tidak ada pelacak.
- URL Apps Script dan token disimpan **lokal di tiap perangkat** dan tidak ikut tersinkron ke Sheet.
- Skrip Gmail hanya membaca email dari dua pengirim notifikasi bank, hanya memberi label `ItoCash/diproses`, dan **tidak pernah menghapus atau mengirim email**. Email promosi diabaikan.
- Teks yang ditulis ke Google Sheets diamankan dari injeksi rumus (nilai yang diawali `=`, `+`, `-`, atau `@` tidak dieksekusi sebagai rumus).
- Repositori ini publik. Jangan pernah mengunggah token, URL Apps Script, tangkapan layar email, atau data keuangan pribadi. Folder `contoh-email/` sudah ada di `.gitignore` untuk tujuan itu.

## Cadangan dan Pemulihan

Buka **Pengaturan, Cadangan dan Ekspor Data**. **Ekspor JSON** menghasilkan cadangan lengkap (simpan di tempat pribadi), dan **Ekspor CSV** untuk membuka daftar transaksi di Excel atau Sheets. Saat impor tersedia dua mode: **Gabungkan (terbaru menang)** dan **Ganti semua data**. Aplikasi mengingatkan bila sudah lebih dari 14 hari sejak cadangan terakhir.

## Deploy

Setiap push ke branch `main` menjalankan [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): `npm ci`, `npm test`, `npm run build`, lalu publikasi folder `dist/` ke GitHub Pages.

## Struktur Proyek

```
src/
  views/        layar aplikasi (Beranda, Dompet, Riwayat, Statistik, Anggaran, Hutang Piutang, Periksa Draf, dst.)
  components/   komponen UI bersama
  composables/  logika reaktif (sinkron, pembaruan PWA, dll.)
  services/     logika bisnis, tanpa UI (transaksi, anggaran, sinkron, parser draf, dll.)
  db/           skema Dexie dan data awal
  types/        definisi tipe
apps-script/    Code.gs (endpoint sinkron) dan parser.js (parser email)
docs/           PRD dan panduan pemasangan Apps Script
```

## Status

Tahap 1 (fitur inti lokal dan PWA), Tahap 2 (sinkron Google Sheets), dan Tahap 3 (draf Gmail) sudah selesai. Parser email dibuat dari pola umum notifikasi bank dan terus disesuaikan dengan email nyata, jadi sebagian email bisa masuk ke bagian **Gagal Diparse**.

## Lisensi

Dirilis dengan [Lisensi MIT](LICENSE). Hak cipta 2026 Itoshiko Nurahman.
