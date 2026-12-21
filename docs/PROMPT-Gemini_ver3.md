# Prompt untuk Gemini (ver3)

Lampirkan saat mengirim: `PRD-ItoCash_ver3.md`, `referensi-ui/spendee-acuan-tampilan.png`, semua gambar di `referensi-ui/ollo/`, dan (untuk tahap 3 nanti) semua gambar di `contoh-email/`.

Salin semua yang ada di dalam blok di bawah ini.

```
Kamu adalah developer frontend senior. Bantu aku membuat aplikasi web pengatur keuangan pribadi bernama ItoCash. Jawab dan beri komentar kode dalam bahasa Indonesia. File PRD-ItoCash_ver3.md terlampir adalah acuan utama; kalau ada yang bertentangan dengan prompt ini, tanyakan dulu padaku.

## Tujuan
Aplikasi pribadi (satu pengguna), dibuka di HP dan laptop lewat browser, di-host gratis di GitHub Pages, bisa di-install sebagai PWA dan jalan offline. Fiturnya mirip aplikasi Ollo, tampilannya mirip Spendee (screenshot terlampir).

## Stack (sudah diputuskan)
- Vite + Vue 3 (Composition API, script setup). Boleh TypeScript.
- Data disimpan di IndexedDB (Dexie atau idb). Tidak ada server di tahap 1.
- Grafik: Chart.js atau ECharts (pilih yang lebih ringan dan jelaskan alasannya).
- PWA: vite-plugin-pwa. Deploy: GitHub Actions ke GitHub Pages (atur base sesuai nama repo).
- Uji: Vitest.

## Tugas riset (lakukan sendiri dengan pencarian web sebelum menulis kode)
1. Cari dan pelajari tampilan Spendee, Ollo, dan aplikasi pengatur keuangan lain dengan UI bagus yang mirip. Cari juga contoh web/PWA open source berbasis Vue untuk pencatat keuangan.
2. Cari praktik terbaik: Vue 3 + Dexie, PWA offline-first, deploy Vite ke GitHub Pages, dan memformat rupiah.
3. Pelajari tangkapan layar Ollo di folder referensi-ui/ollo (terlampir): statistik, dompet, riwayat dan filter, beranda, anggaran, target tabungan, dan sheet input transaksi. Ollo adalah acuan fitur dan struktur layar; Spendee adalah acuan gaya visual.
4. Rangkum temuanmu dalam daftar pendek: referensi yang kamu pilih, komponen UI yang akan ditiru, dan token desain (warna, tipografi, radius, bayangan, mode gelap dan terang). Sebut sumbernya (URL).
Berhenti di situ dan tunggu persetujuanku sebelum menulis kode.

## Dompet
Tunai (selalu ada), BPD DIY Syariah, Bank Jago, DANA, GoPay, ShopeePay. Bisa tambah dompet sendiri, ada saldo awal.

## Fitur tahap 1 (dibuat sekarang)
- Transaksi: pemasukan, pengeluaran, transfer antar dompet. Field: nominal (bilangan bulat rupiah, tanpa desimal), kategori, dompet, tanggal, catatan. Ubah dan hapus.
- Transfer punya biaya admin opsional yang selalu kuisi manual tiap transfer (tidak ada nominal bawaan per rute). Biaya admin dicatat sebagai pengeluaran terpisah berkategori "Biaya Admin" dan ikut mengurangi saldo dompet asal. Transfer sendiri tidak dihitung sebagai pengeluaran.
- Input cepat satu baris, beberapa item dipisah koma. Contoh: "ke cafe beli es teh 5k, nasi goreng 10, ada parkir" harus menjadi 3 draf: es teh Rp 5.000, nasi goreng Rp 10.000, parkir Rp 2.000. Aturan:
  - Kenali k, rb, ribu, jt. Angka tanpa satuan di bawah 1.000 dianggap ribuan (10 = Rp 10.000).
  - Aturan otomatis: kata "parkir" tanpa nominal menambah Rp 2.000 berkategori Parkir. Aturan ini bisa ditambah, diubah, dimatikan di Pengaturan (kata kunci, nominal bawaan, kategori).
  - Kata "cafe" memberi tebakan kategori Kafe & Kopi untuk makanan/minuman.
  - Tiap item tampil sebagai draf yang bisa diubah sebelum disimpan.
- Kategori dua tingkat: kategori utama dan subkategori (field indukId; kosong untuk kategori utama). Bisa ganti nama, ikon, tambah sendiri, dan punya kata kunci untuk tebakan. Grafik donat dan anggaran memakai kategori utama (seperti Ollo); subkategori dipakai untuk rincian dan tebakan dari input cepat. Bawaan:
  - Rumah & Tagihan: Kos, Galon & Air, Langganan, Paket Data, Perlengkapan Rumah
  - Makan & Minum: Kafe & Kopi, Makan Harian, Sayur & Bahan Dapur
  - Belanja: Belanja Bulanan, Perlengkapan, Gadget & Aksesori
  - Transportasi: Bensin, Parkir, Ojol & Angkutan Umum
  - Belajar: Buku & Kursus, Keperluan Kuliah
  - Kesehatan: Obat & Vitamin, Periksa
  - Hiburan: Nongkrong & Jalan, Game
  - Tanpa subkategori: Biaya Admin, Donasi, Lainnya
  - Pemasukan: Beasiswa, Honor, Kiriman, Lainnya
  Contoh kata kunci: "galon" ke Galon & Air, "bensin" ke Bensin, "parkir" ke Parkir, "kos" ke Kos, "paketan" ke Paket Data, "jas hujan" ke Perlengkapan, "dongle" ke Gadget & Aksesori.
- Anggaran per kategori per bulan: progres, peringatan mendekati batas, sisa aman per hari (sisa anggaran dibagi sisa hari bulan itu).
- Target tabungan: nominal, tenggat, setoran, progres.
- Statistik: pie per kategori, batang pemasukan vs pengeluaran per bulan, tren, heatmap, selisih dengan bulan lalu dalam rupiah.
- Riwayat per hari dengan pencarian dan filter (periode, kategori, dompet).
- Mode gelap dan terang, streak mencatat harian.
- Ekspor dan impor CSV dan JSON. Impor hasil ekspor harus mengembalikan data yang sama persis.

## Tidak dibuat
Catat pakai suara, pengingat tagihan dan push notification, scan struk AI.

## Disiapkan untuk tahap 2 dan 3 (jangan dikerjakan sekarang, tapi rancang model datanya supaya siap)
- Tahap 2: sinkron ke Google Sheets lewat Google Apps Script. Setiap catatan punya id, updatedAt, dan penanda dihapus (soft delete). IndexedDB tetap sumber utama; konflik diselesaikan dengan updatedAt terbaru menang.
- Tahap 3: draf transaksi otomatis dari email notifikasi di Gmail (Apps Script membaca Gmail tiap jam). Transaksi punya field sumber (manual, cepat, gmail) dan refId (nomor referensi atau resi, untuk mencegah dobel). Ada entitas Draf dengan status (baru, diterima, ditolak, gagal parse) dan layar "Periksa draf".
  Email yang sudah kuperiksa (lihat gambar di folder contoh-email):
  - mbanking@bpddiy.co.id: "Notifikasi Transaksi QRPAY" (no. resi, waktu, merchant, nominal, tip, jumlah bayar), "Notifikasi Transfer BPD DIY" dan "Transfer BI Fast" (no. referensi, keterangan, jumlah, biaya admin), "Notifikasi Pembelian DANA/GO-PAY" dan "Top Up GO-PAY".
  - noreply@jago.com: "Kamu telah melakukan transaksi melalui GoPay" (mitra, jumlah, tanggal dan jam WIB), "Kamu telah menerima uang di Jago dari GoPay" (jumlah saja), "Kamu telah membayar ke ...", transfer, dan top up e-Wallet.
  Aturan parser: saring dengan pola subjek karena pengirim yang sama juga mengirim promosi; satu transfer antar dompet sendiri bisa menghasilkan dua email (keluar dan masuk) sehingga harus dipasangkan jadi satu transfer lewat nominal dan waktu berdekatan; top up e-wallet dari bank adalah transfer ke dompet e-wallet, bukan pengeluaran; DANA, GoPay, dan ShopeePay tidak mengirim email sama sekali, jadi hanya email BPD DIY Syariah dan Bank Jago yang diparser dan pembayaran dari saldo e-wallet lewat input cepat; jangan simpan nomor rekening, PAN, atau nama pemilik.

## Tampilan (mengikuti screenshot Spendee)
Deretan kategori berbingkai cincin progres di atas, angka arus kas bulan ini dengan pil hijau (pemasukan) dan merah (pengeluaran), grafik batang pemasukan vs pengeluaran per bulan, daftar transaksi dikelompokkan per hari, tombol Tambah hijau mengambang di kanan bawah, navigasi bawah: Beranda, Dompet, Ringkasan, Anggaran, Lainnya. Struktur layar mengikuti Ollo: Beranda dengan kartu total saldo (pemasukan dan pengeluaran bulan ini) dan daftar dompet; sheet tambah transaksi dengan tab Pengeluaran, Pemasukan, Transfer, ikon kategori, nominal dengan numpad kalkulator, catatan, dan pilih dompet; riwayat dengan filter waktu, jenis, kategori, dompet, rentang nominal. Tagihan, pengingat, Reimburse, Split Bill, dan CC/Paylater yang ada di Ollo tidak dibuat. Mobile-first (360 sampai 430 px, area ketuk minimal 44 px), tetap rapi di laptop. Bahasa Indonesia, format rupiah "Rp 1.264.000". Kontras teks cukup dan tidak bergantung pada warna saja.

## Cara kerja
Kerjakan bertahap, jangan sekaligus. Urutan tahap 1:
1. Kerangka proyek Vite + Vue 3, skema data, penyimpanan IndexedDB.
2. Dompet dan transaksi, termasuk transfer dan biaya admin.
3. Input cepat dan kategori dengan kata kunci.
4. Anggaran, sisa aman per hari, target tabungan.
5. Statistik dan perbandingan dengan bulan lalu.
6. PWA, mode gelap, ekspor/impor, deploy ke GitHub Pages.
Setelah tiap langkah: tampilkan struktur folder dan kode lengkap file yang berubah, jelaskan cara menjalankan dan mengujinya, lalu tunggu aku bilang lanjut. Tulis tes Vitest untuk parser input cepat (termasuk contoh di atas) dan perhitungan saldo (termasuk biaya admin). Kode harus modular, aman, mudah dirawat, dengan komentar singkat per modul. Jangan menambah fitur di luar daftar ini tanpa bertanya.
```

Catatan keamanan: screenshot di `contoh-email/` memuat namamu dan sebagian nomor rekening. Simpan hanya di komputermu atau kirim ke Gemini, jangan di-commit ke repo GitHub Pages yang publik.

## Warna dan logo
- Warna aksen: hijau seperti di tangkapan layar Spendee (referensi-ui/spendee-acuan-warna-aksen.png): tombol Tambah mengambang, pil pemasukan, dan cincin progres kategori. Pengeluaran merah lembut. Latar terang dengan kartu putih berbayang tipis, sediakan juga mode gelap.
- Logo: buatkan sendiri (ikon sederhana bertema huruf I atau koin, selaras dengan hijau aksen) dalam bentuk SVG, termasuk ikon PWA 192 dan 512 px.
