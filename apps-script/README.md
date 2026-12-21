# ItoCash Apps Script (Tahap 2 & 3)

Folder ini berisi skrip Google Apps Script yang dipasang di Google Spreadsheet milikmu sendiri sebagai penghubung sinkronisasi antar perangkat (Tahap 2) dan pembaca draf email transaksi Gmail (Tahap 3).

## Isi Folder

- `Code.gs` — Web app endpoint (`doPost` dengan `text/plain` JSON) untuk aksi `ping`, `pull`, dan `push` ke Google Sheets dengan `LockService`, batas batch 500 catatan, dan perbandingan token waktu-konstan.
- *(Tahap 3)* `parser.js` — Parser email murni (BPD DIY Syariah & Bank Jago) yang dipakai bersama oleh Apps Script dan pengujian Vitest.

## Izin yang Diminta Google

- **Tahap 2 (Sinkron Sheets)**: Hanya akses membaca dan menulis Google Spreadsheet tempat skrip dipasang (`SpreadsheetApp`).
- **Tahap 3 (Draf Gmail)**: Tambahan izin membaca email (`GmailApp.search`) khusus pengirim terpilih dan membuat/memberi label `ItoCash/diproses`. Skrip tidak pernah menghapus email atau mengirim email.

## Keamanan

- Simpan token rahasia **hanya** di **Project Settings → Script Properties** dengan kunci `TOKEN` (jangan pernah tulis token di dalam kode).
- Lihat panduan lengkap langkah demi langkah di `docs/SETUP-APPS-SCRIPT.md`.
