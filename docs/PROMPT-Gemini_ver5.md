# Prompt Gemini ver5: perbaikan setelah review Tahap 2 dan 3

Review kode commit 8c200c0 dan 580d086 menemukan hal berikut. Perbaiki semuanya, tambahkan tes untuk tiap perbaikan, jalankan `npm test` dan `npm run build`, lalu commit terpisah per poin. Jangan push.

## 1. (Penting) Formula injection di Google Sheets
Di Code.gs, `serialisasiSel_` menulis string apa adanya lewat `setValues`. Sheets menganggap string berawalan `=`, `+`, `-`, atau `@` sebagai rumus. Nama merchant dari email (diisi pihak lain) dan catatan transaksi bisa berisi rumus seperti `=IMPORTXML(...)` atau `=HYPERLINK(...)` yang berjalan di Spreadsheet milikku.
- Di `serialisasiSel_`: untuk nilai string yang berawalan `=`, `+`, `-`, atau `@` (kecuali kolom angka yang memang bilangan), awali dengan tanda petik tunggal `'` agar tersimpan sebagai teks.
- Di `deserialisasiSel_`: buang satu `'` di depan bila ada, supaya data kembali persis seperti aslinya (round trip sama).
- Selain itu, set format kolom teks (catatan, mentah, nama, nilai) ke teks biasa (`@`) saat sheet dibuat.
- Di `bersihkanTeksPrivasi` (parser.js): buang karakter `=+-@` di awal hasil.
- Tes: catatan `=1+1`, `@SUM(A1)`, `-5`, `+62812` melakukan push lalu pull dan hasilnya identik; merchant berawalan `=` dari email sintetis menjadi teks aman.

## 2. ID dompet yang ditulis hardcode
Code.gs mengisi `dompetId` dengan `dompet-bpd-diy` atau `dompet-jago`, dan parser mengisi `petunjukDompetTujuan` dengan `dompet-gopay`, `dompet-dana`, `dompet-shopeepay`, `dompet-jago`, `dompet-bpd-diy`. `tebakDompetDraf` sudah punya cadangan lewat nama, tetapi `dompetTujuanId` belum.
- Periksa ID asli dompet yang dibuat seed di aplikasi. Bila berbeda dari nama di atas, samakan.
- Buat `dompetTujuanId` punya cadangan yang sama seperti `tebakDompetDraf`: bila ID tidak ada, cari dompet aktif yang namanya mengandung gopay, dana, shopeepay, jago, atau bpd. Bila tetap tidak ketemu, biarkan kosong dan tandai draf "perlu dipilih" (tidak boleh diterima otomatis lewat "Terima semua yang yakin").
- Tes: ID dompet berbeda dari bawaan, dompet dihapus, dan nama dompet diubah pengguna.

## 3. Pasangan transfer yang terpisah antar jam
`pasangkanTransferInternal` hanya memasangkan email dalam satu kali proses `bacaEmail`. Bila email keluar terbaca jam 10.00 dan email masuk terbaca jam 11.00, keluar menjadi draf keluar dan masuk menjadi draf pemasukan terpisah, jadi saldo tercatat salah.
- Saat `bacaEmail` menyimpan draf, sertakan juga draf berstatus `baru` yang dibuat 30 menit terakhir sebagai kandidat pasangan. Bila ada pasangan, perbarui draf lama menjadi transfer dan jangan buat draf baru untuk email masuk (refId email masuk tetap dicatat agar tidak diproses ulang).
- Di layar Periksa Draf, beri peringatan kecil bila ada draf keluar dan masuk bernominal sama dalam 30 menit yang belum dipasangkan.
- Tes: dua email terpisah satu proses, dan terpisah dua proses.

## 4. Kekokohan parser terhadap email asli
Parser dibuat dari format di PRD tanpa email asli, jadi pola subjek bisa meleset.
- Pastikan email yang tidak cocok pola subjek namun berasal dari dua pengirim itu dan mengandung kata "transaksi", "pembayaran", "transfer", "top up", atau "menerima" masuk sebagai `gagal-parse` (bukan diabaikan diam-diam), kecuali mengandung kata promo. Subjek yang disimpan tetap sudah dibersihkan.
- Tambahkan di layar Periksa Draf bagian "Gagal Diparse" tombol "Salin subjek" (hanya subjek yang sudah dibersihkan), supaya pola bisa disesuaikan kemudian tanpa membuka isi email.
- Tes: subjek tak dikenal tapi bukan promo menjadi gagal-parse; promo tetap diabaikan.

## 5. Kebersihan kecil
- `KATA_PROMO` berisi "poin" dan "spesial": pastikan tidak membuang email transaksi sah (misal merchant bernama "Poin Kopi"). Cocokkan kata promo hanya pada subjek, dan jangan pakai kata sependek itu tanpa batas kata.
- Tambahkan batas panjang tiap string saat push (misal 500 karakter) dan tolak batch yang berisi nilai di luar skema kolom.

## Setelah selesai
Laporkan daftar commit, hasil `npm test` dan `npm run build`, dan konfirmasi bahwa tidak ada token, URL pribadi, atau isi email di repo.
