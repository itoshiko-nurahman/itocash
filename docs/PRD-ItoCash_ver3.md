# PRD ItoCash: aplikasi pengatur keuangan pribadi

Dec 22, 2026 · @Itoshiko Nurahman

## Ringkasan dan tujuan

ItoCash adalah aplikasi web pengatur keuangan pribadi yang dibuat sendiri, di-host di GitHub Pages, dibuka lewat browser HP dan laptop, dan bisa di-install sebagai PWA. Pengguna mencatat pemasukan dan pengeluaran dengan sedikit ketikan, lalu melihat satu angka yang jelas: pengeluaran bulan ini dan sisa yang aman dipakai per hari.

Tujuan produk:

- Mencatat transaksi harian dengan cepat, termasuk input satu baris seperti “kopi 25k”.
- Mengatur dompet, anggaran per kategori, dan target tabungan di satu tempat.
- Menyinkronkan data antar perangkat lewat Google Sheets tanpa server sendiri.
- Mengisi draf transaksi otomatis dari email bukti bayar di Gmail.
- Jadi proyek belajar yang kodenya bisa dirawat dan dikembangkan sendiri.

## Latar belakang dan inspirasi

Pengguna sudah memakai [Ollo](https://www.ollowithyou.xyz/) dan menilainya bagus dan lengkap. Ollo adalah aplikasi mobile buatan Underbed Labs dengan multi-dompet, anggaran per kategori, target tabungan, statistik, dan input cepat. Aplikasi ini tidak punya versi web, jadi pengguna ingin membuat versi sendiri yang bisa dibuka di browser dan disesuaikan.

Sistem pencatatan otomatis dari Gmail terinspirasi [Oyenza](https://oyenza.com/id/), yang membaca bukti bayar bank dan e-wallet di Gmail lalu mencatatnya sendiri.

Keputusan awal: fitur catat pakai suara, pengingat tagihan, dan scan struk AI tidak dibuat, karena butuh izin perangkat, push notification, atau API key berbayar yang sulit dijalankan di hosting statis.

## Target pengguna dan skenario

Pengguna tunggal: pemilik aplikasi, di Indonesia, yang membayar lewat QRIS, e-wallet, transfer bank, dan tunai. HP adalah perangkat utama, laptop dipakai sesekali.

Skenario utama:

1. Bayar kopi lewat QRIS. Email bukti bayar masuk Gmail, draf transaksi muncul di aplikasi, pengguna mengonfirmasi.
2. Bayar tunai di warung. Pengguna mengetik “nasi padang 18k” dan transaksi tersimpan di dompet Tunai.
3. Pertengahan bulan, pengguna membuka Beranda untuk melihat sisa anggaran aman per hari.
4. Akhir bulan, pengguna membuka Laporan untuk membandingkan pengeluaran dengan bulan lalu.
5. Pengguna membuka aplikasi di laptop dan datanya sama dengan di HP.

## Ruang lingkup

Termasuk: pencatatan manual dan input cepat, dompet, kategori, anggaran, target tabungan, statistik, ekspor dan impor data, PWA offline, sinkron lewat Apps Script dan Sheets, serta draf otomatis dari Gmail.

Tidak termasuk (keputusan pengguna):

- Catat pakai suara
- Pengingat tagihan dan push notification
- Scan struk dengan AI

Ditunda, bukan bagian versi awal:

- Impor mutasi rekening dari CSV
- Ruang bersama untuk pasangan atau keluarga
- Pelacakan kekayaan (saham, kripto, emas), langganan, dan barang
- Asisten percakapan berbasis AI

## Kebutuhan fungsional

Tiga tahap, dikerjakan berurutan. Tahap 1 sudah bisa dipakai penuh tanpa tahap lain.

### Tahap 1: inti lokal (IndexedDB + PWA)

| ID | Kebutuhan | Kriteria diterima |
| --- | --- | --- |
| F1 | Dompet: Tunai (selalu ada), BPD DIY Syariah, Bank Jago, DANA, GoPay, ShopeePay, dengan saldo awal | Saldo dompet sama dengan saldo awal ditambah total transaksinya |
| F2 | Transaksi: pemasukan, pengeluaran, transfer; nominal, kategori, dompet, tanggal, catatan; biaya admin opsional pada transfer; ubah dan hapus | Transfer memindahkan saldo antar dompet tanpa menambah pengeluaran; biaya admin dicatat sebagai pengeluaran kategori Biaya Admin dan ikut mengurangi dompet asal |
| F3 | Input cepat satu baris, beberapa item dipisah koma, misalnya “ke cafe beli es teh 5k, nasi goreng 10, ada parkir” | Mengenali k, rb, ribu, jt; angka tanpa satuan di bawah 1.000 dianggap ribuan (10 = Rp 10.000); tiap item jadi draf terpisah yang bisa diubah sebelum disimpan; aturan otomatis menambah item (lihat di bawah tabel) |
| F4 | Kategori dua tingkat (utama dan subkategori); bawaan mengikuti Ollo dan kebiasaan belanja pengguna, ganti nama dan ikon, tambah sendiri, kata kunci untuk tebakan kategori | Kata kunci “galon” mengarah ke kategori Galon & Air |
| F5 | Riwayat per hari dengan pencarian dan filter periode, kategori, dompet | Hasil filter cocok dengan total di Laporan |
| F6 | Anggaran per kategori per bulan dengan progres, peringatan mendekati batas, dan sisa aman per hari | Sisa aman per hari sama dengan sisa anggaran dibagi sisa hari bulan itu |
| F7 | Target tabungan: nominal, tenggat, setoran, progres | Progres bertambah saat setoran dicatat |
| F8 | Statistik: pie per kategori, batang harian, tren bulanan, heatmap, selisih dengan bulan lalu dalam rupiah | Total grafik sama dengan total di Riwayat untuk periode yang sama |
| F9 | Mode gelap dan terang, streak mencatat harian | Pilihan tema tersimpan |
| F10 | Ekspor dan impor CSV dan JSON; berjalan offline sebagai PWA | Impor hasil ekspor mengembalikan data yang sama persis |

Aturan otomatis di input cepat: tiap aturan berisi kata kunci, nominal bawaan, dan kategori. Aturan bawaan: kata “parkir” tanpa nominal menambah Rp 2.000 berkategori Parkir. Contoh di atas jadi tiga draf (es teh Rp 5.000, nasi goreng Rp 10.000, parkir Rp 2.000) dan kata “cafe” memberi tebakan kategori Kafe & Kopi untuk makanan dan minuman. Aturan bisa ditambah, diubah, atau dimatikan di Pengaturan.

Kategori bawaan: tujuh kategori utama mengikuti Ollo (Rumah & Tagihan, Makan & Minum, Belanja, Transportasi, Belajar, Kesehatan, Hiburan), ditambah Biaya Admin, Donasi, dan Lainnya. Tiap kategori utama punya subkategori sesuai kebiasaan pengguna. Grafik dan anggaran memakai kategori utama supaya ringkas seperti di Ollo; subkategori dipakai untuk rincian dan tebakan kata kunci.

- Rumah & Tagihan: Kos, Galon & Air, Langganan, Paket Data, Perlengkapan Rumah
- Makan & Minum: Kafe & Kopi, Makan Harian, Sayur & Bahan Dapur
- Belanja: Belanja Bulanan, Perlengkapan, Gadget & Aksesori
- Transportasi: Bensin, Parkir, Ojol & Angkutan Umum
- Belajar: Buku & Kursus, Keperluan Kuliah
- Kesehatan: Obat & Vitamin, Periksa
- Hiburan: Nongkrong & Jalan, Game
- Tanpa subkategori: Biaya Admin, Donasi, Lainnya
- Pemasukan: Beasiswa, Honor, Kiriman, Lainnya

### Tahap 2: sinkron (Apps Script + Google Sheets)

| ID | Kebutuhan | Kriteria diterima |
| --- | --- | --- |
| S1 | Web app Apps Script untuk baca dan tulis ke Sheets (tab transaksi, dompet, kategori, anggaran, target) | Perubahan di HP muncul di laptop setelah sinkron |
| S2 | IndexedDB tetap sumber utama; perubahan dikirim ke Sheets di belakang layar | Aplikasi tetap bisa dipakai saat offline dan mengirim antrean saat online |
| S3 | Penyelesaian konflik: perubahan dengan updatedAt terbaru menang | Tidak ada data hilang diam-diam; penghapusan memakai penanda dihapus |
| S4 | Token rahasia di setiap request, dicek di script | Request tanpa token ditolak |
| S5 | Pemulihan penuh dari Sheets ke perangkat baru | Data perangkat baru sama dengan Sheets |

### Tahap 3: draf otomatis dari Gmail

| ID | Kebutuhan | Kriteria diterima |
| --- | --- | --- |
| G1 | Trigger Apps Script tiap jam membaca email dari pengirim dan label yang dipilih | Email di luar daftar pengirim tidak pernah dibaca |
| G2 | Satu parser per pengirim untuk nominal, merchant, metode, waktu, nomor referensi | Contoh email nyata terbaca dengan nominal benar |
| G3 | Layar Periksa draf: terima, ubah, tolak, simpan sekaligus | Draf yang diterima jadi transaksi dengan sumber “gmail” |
| G4 | Tanpa dobel: cek ID pesan atau nomor referensi; penanda untuk email gagal terbaca | Email yang sama diproses sekali; email gagal parse tampil di daftar |
| G5 | Batas privasi: hanya simpan nominal, merchant, waktu, referensi | Isi email utuh tidak tersimpan di Sheets |

Format email yang sudah dicek di Gmail pengguna (Desember 2026):

| Pengirim | Jenis email | Data yang terbaca |
| --- | --- | --- |
| mbanking@bpddiy.co.id | Notifikasi Transaksi QRPAY | No. resi, waktu, nama merchant, nominal, tip, jumlah bayar |
| mbanking@bpddiy.co.id | Notifikasi Transfer BPD DIY dan Transfer BI Fast | No. referensi, keterangan, jumlah, biaya admin |
| mbanking@bpddiy.co.id | Notifikasi Pembelian DANA dan GO-PAY, Top Up GO-PAY | Isi belum dilihat; subjek menyebut e-wallet tujuan |
| noreply@jago.com | Transaksi melalui GoPay, membayar ke merchant | Mitra atau merchant, jumlah, tanggal dan jam WIB |
| noreply@jago.com | Menerima uang dari GoPay, menerima sejumlah uang | Jumlah; tanpa jam di isi email, pakai waktu email dikirim |
| noreply@jago.com | Transfer dan top up e-Wallet | Isi belum dilihat |

Aturan parser yang diusulkan dari contoh itu:

- Saring dengan pola subjek, karena pengirim yang sama juga mengirim promosi.
- Satu transfer antar dompet sendiri bisa menghasilkan dua email (keluar dari satu bank, masuk ke bank lain). Pasangkan berdasarkan nominal dan waktu berdekatan, lalu jadikan satu draf transfer.
- Top up e-wallet dari bank menjadi draf transfer ke dompet e-wallet, bukan pengeluaran.
- Pembayaran dari saldo DANA, GoPay, atau ShopeePay belum punya email yang terlihat, jadi dicatat lewat input cepat.
- Nomor rekening, PAN, dan nama pemilik tidak disimpan.

## Alur pengguna utama

Navigasi bawah mengikuti Spendee: Beranda, Dompet, Ringkasan, Anggaran, Lainnya, dengan tombol Tambah hijau mengambang di kanan bawah. Riwayat per hari ada di Beranda.

Catat dengan input cepat:

1. Ketuk Tambah.
2. Ketik “kopi 25k”.
3. Aplikasi menampilkan draf: nominal Rp 25.000, kategori Kopi, dompet default.
4. Ubah bila perlu, lalu simpan.

Konfirmasi draf dari Gmail (tahap 3):

1. Buka Beranda; lencana menunjukkan jumlah draf baru.
2. Buka Periksa draf; tiap baris menampilkan merchant, nominal, metode, dan kategori tebakan.
3. Ubah kategori atau dompet bila salah, tolak yang bukan transaksi.
4. Ketuk Simpan semua; draf yang diterima menjadi transaksi.

Cek anggaran:

1. Buka Beranda: pengeluaran bulan ini, selisih dengan bulan lalu dalam rupiah, dan sisa aman per hari.
2. Ketuk satu kategori untuk melihat progres anggaran dan transaksi penyusunnya.

## Model data

Nominal disimpan sebagai bilangan bulat rupiah, tanpa desimal, supaya penjumlahan tidak meleset. Setiap catatan punya id, updatedAt, dan penanda dihapus agar sinkron tahap 2 bisa menggabungkan perubahan.

| Entitas | Field utama |
| --- | --- |
| Dompet | id, nama, jenis (tunai, bank, e-wallet), saldoAwal, ikon |
| Kategori | id, nama, ikon, jenis (masuk atau keluar), indukId (kosong untuk kategori utama), kataKunci |
| Transaksi | id, tipe (masuk, keluar, transfer), nominal, biayaAdmin, dompetId, dompetTujuanId, kategoriId, tanggal, catatan, sumber (manual, cepat, gmail), refId |
| Anggaran | id, kategoriId, bulan, batas |
| Target | id, nama, target, tenggat, terkumpul |
| Draf | id, sumber, nominal, merchant, kategoriTebakan, waktu, refId, messageId, status (baru, diterima, ditolak, gagal parse) |

## Arsitektur dan stack

Seluruh logika berjalan di browser; Apps Script hanya dipakai untuk sinkron dan membaca Gmail pada tahap 2 dan 3.

*Diagram: Aplikasi jalan di browser; Apps Script hanya menyinkronkan dan membaca Gmail (arsitektur · 3 tahap, 4 komponen)*

Satu proyek Apps Script\
Aplikasi web (PWA) · di GitHub Pages\
IndexedDB · sumber data utama\
Apps Script web app · API + token rahasia\
Trigger tiap jam · baca Gmail, parse email\
Google Sheets · data dan tab draf\
Gmail · email bukti bayar\
sinkron\
baca/tulis\
tulis draf\
pengirim terpilih\
Tahap 1: jalan sendiri di browser · Tahap 2 dan 3: Apps Script, Sheets, Gmail

Kotak berwarna adalah tahap 1 yang sudah bisa dipakai penuh. Garis ke Apps Script baru dipakai di tahap 2 dan 3.

| Lapisan | Pilihan | Catatan |
| --- | --- | --- |
| Build | Vite | base path diatur ke nama repo agar jalan di GitHub Pages |
| Framework | Vue 3 | Pilihan pengguna: lebih ringan dan tampilannya cocok |
| Penyimpanan lokal | IndexedDB lewat Dexie atau idb | Kapasitas lebih besar dan tidak memblokir UI dibanding localStorage |
| Grafik | Chart.js atau ECharts | Pie, batang, tren, heatmap |
| PWA | vite-plugin-pwa | Service worker dan manifest untuk install dan offline |
| Hosting | GitHub Pages lewat GitHub Actions | Deploy otomatis tiap push ke main |
| Backend opsional | Apps Script web app, Google Sheets, GmailApp | Tahap 2 dan 3; request POST memakai text/plain agar lolos CORS |
| Uji | Vitest | Logika saldo, anggaran, dan parser input cepat |

## Keamanan dan privasi

Repo di GitHub Pages bersifat publik, jadi kode terlihat siapa saja. Data keuangan tidak ikut ke GitHub karena tersimpan di browser dan di Google Sheets pemilik.

- Data tahap 1 hanya ada di IndexedDB perangkat; tidak ada yang dikirim ke server.
- Apps Script dipasang dengan akses “Anyone”, jadi setiap request wajib membawa token rahasia yang dicek di script. Token disimpan di Script Properties, bukan di kode di repo.
- Token yang dimasukkan lewat pengaturan aplikasi disimpan di perangkat, bukan di berkas yang di-commit. Token tetap bisa dilihat dari perangkat pemilik, jadi ini pengaman dasar, bukan otentikasi penuh.
- Pembaca Gmail berjalan di akun Google pemilik, hanya mencari pengirim dan label yang dipilih, dan hanya menyimpan nominal, merchant, waktu, dan nomor referensi.
- Tidak ada nomor rekening, kartu, atau kata sandi yang disimpan atau diminta aplikasi.
- Ekspor JSON berisi data pribadi; perlakukan sebagai berkas rahasia.

## Kebutuhan non-fungsional dan prinsip UI

- **Mobile-first:** dirancang untuk layar 360 sampai 430 px, area ketuk minimal 44 px, tetap rapi di laptop.
- **Offline:** semua fitur tahap 1 jalan tanpa internet setelah pemuatan pertama (service worker).
- **Cepat:** tampilan pertama tidak menunggu jaringan; data dibaca dari IndexedDB.
- **Bahasa dan format:** Bahasa Indonesia, rupiah tanpa desimal dengan titik ribuan (Rp 1.264.000).
- **Aksesibilitas:** kontras teks cukup di mode terang dan gelap, tidak bergantung pada warna saja.
- **Dirawat sendiri:** kode modular, ada dokumentasi singkat per modul, dan uji untuk perhitungan saldo, anggaran, dan parser input cepat.

Prinsip UI, dirangkum dari Ollo dan Oyenza:

- Beranda menampilkan satu angka utama, yaitu pengeluaran bulan ini, dengan selisih terhadap bulan lalu dalam rupiah.
- Mencatat harus selesai dalam beberapa ketukan; input cepat jadi aksi utama.
- Kategori punya ikon dan warna konsisten agar daftar mudah dipindai.
- Draf selalu bisa diperiksa dan diubah sebelum disimpan.

## Metrik keberhasilan dan kriteria selesai

Angka di bawah adalah target awal yang diusulkan; ubah sesuai kebutuhan.

| Area | Target |
| --- | --- |
| Kecepatan mencatat | Transaksi manual selesai dalam 10 detik atau kurang |
| Muat pertama | 2 detik atau kurang di jaringan 4G |
| Offline | 100% fitur tahap 1 berjalan tanpa internet |
| PWA | Bisa di-install di Android dan iOS dari browser |
| Akurasi saldo | Saldo dompet dan total anggaran cocok dengan hitungan manual pada data uji |
| Sinkron (tahap 2) | Perubahan muncul di perangkat lain dalam 1 menit saat online |
| Gmail (tahap 3) | Draf muncul dalam 1 jam; sedikitnya 90% email dari pengirim terpilih terbaca benar setelah 2 minggu dipakai |

Tahap dianggap selesai bila semua kriteria diterima di tabel kebutuhan fungsional terpenuhi dan aplikasi dipakai untuk pencatatan nyata selama seminggu tanpa kehilangan data.

## Risiko dan asumsi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Browser menghapus data situs, terutama yang jarang dibuka di iOS | Riwayat transaksi hilang | Install ke layar utama, ekspor JSON berkala, sinkron ke Sheets (tahap 2) |
| Tidak semua transaksi punya email bukti bayar | Draf Gmail tidak lengkap | Input cepat tetap jadi jalur utama cadangan |
| Bank atau e-wallet mengubah format email | Parser salah baca atau gagal | Penanda gagal parse, uji parser dengan contoh email nyata |
| Apps Script tidak mengirim header CORS | Request dari GitHub Pages gagal | Kirim POST dengan Content-Type text/plain berisi JSON |
| URL dan token Apps Script bocor | Orang lain bisa baca atau tulis data | Token di Script Properties, rotasi token, jangan simpan data yang tidak perlu |
| Kuota atau jeda Apps Script | Sinkron lambat | Kirim perubahan dalam batch, IndexedDB tetap sumber utama |

Asumsi: pengguna tunggal, satu mata uang (rupiah), dan bank atau e-wallet yang dipakai memang mengirim email bukti bayar. Asumsi terakhir harus dicek di Gmail sebelum tahap 3 dikerjakan. Sudah dicek di Gmail pengguna: BPD DIY Syariah dan Bank Jago mengirim email notifikasi transaksi. Email dari DANA, GoPay, dan ShopeePay belum terlihat, jadi pembayaran dari saldo e-wallet tetap lewat input cepat.

## Roadmap dan urutan pengerjaan

Tiga tahap dikerjakan berurutan, masing-masing dengan syarat lanjut.

*Diagram: Tahap 1 sudah bisa dipakai penuh sebelum Apps Script dibuat (roadmap · 3 tahap, 3 syarat lanjut)*

Tahap 1: inti lokal · Dompet, transaksi, input cepat · Anggaran, target, statistik · PWA offline, ekspor CSV dan JSON\
Tahap 2: sinkron · Apps Script dan Google Sheets · Sinkron dua arah dengan token · Pemulihan dari Sheets\
Tahap 3: Gmail · Trigger per jam membaca Gmail · Parser per bank atau e-wallet · Layar Periksa draf\
Lanjut bila F1 sampai F10 lolos · dan dipakai nyata 1 minggu\
Lanjut bila data HP dan · laptop sama setelah sinkron\
Selesai bila G1 sampai G5 lolos · dan draf terbaca benar

Tahap 3 dimulai setelah contoh email dari bank dan e-wallet yang dipakai terkumpul.

Urutan di tahap 1:

1. Kerangka proyek Vite dan Vue 3, skema data, dan penyimpanan IndexedDB.
2. Dompet dan transaksi, termasuk transfer.
3. Input cepat dan kategori dengan kata kunci.
4. Anggaran, sisa aman per hari, dan target tabungan.
5. Statistik dan perbandingan dengan bulan lalu.
6. PWA, mode gelap, ekspor dan impor, lalu deploy ke GitHub Pages.

## Pertanyaan terbuka dan referensi UI

Keputusan pengguna:

- Framework: Vue 3.
- Nama aplikasi: ItoCash.
- Dompet: Tunai (selalu ada), BPD DIY Syariah, Bank Jago, DANA, GoPay, ShopeePay.
- Tampilan mengikuti Spendee (tangkapan layar dari pengguna): deretan kategori berbingkai progres di atas, angka arus kas bulan ini dengan pil pemasukan dan pengeluaran, grafik batang pemasukan dan pengeluaran per bulan, daftar transaksi per hari, tombol Tambah hijau mengambang, navigasi bawah.
- Fitur dan kategori mengikuti Ollo.

Pertanyaan terbuka:

- [ ] DANA, GoPay, dan ShopeePay tidak mengirim email transaksi; pembayaran dari saldo mereka dicatat lewat input cepat. Hanya email BPD DIY Syariah dan Bank Jago yang dibaca di tahap 3.
- [ ] Contoh email e-wallet tidak diperlukan karena e-wallet tidak mengirim email.
- [ ] Daftar kategori dan subkategori bawaan sudah disusun; ubah bila ada yang kurang atau berlebih.
- [ ] Biaya admin diisi manual tiap transfer, tanpa nominal bawaan per rute.
- [ ] Warna aksen hijau seperti di tangkapan layar Spendee (tombol Tambah, pil pemasukan, cincin progres); logo dibuat Gemini saat pengerjaan.

Referensi UI yang sudah dilihat langsung:

| Referensi | Yang bisa ditiru | Catatan |
| --- | --- | --- |
| [Oyenza](https://oyenza.com/id/) | Beranda satu angka, selisih dengan bulan lalu dalam rupiah, sisa aman per hari, riwayat dengan kategori dan dompet, layar Periksa draf | Paling dekat dengan alur tahap 3 |
| [Ollo](https://www.ollowithyou.xyz/) | Multi-dompet, anggaran, target tabungan, statistik | Delapan tangkapan layar dari halaman Google Play sudah dilihat dan disimpan di folder referensi-ui/ollo |
| [ExTrack](https://extrack.madhukm.com) | Kartu total bulan ini, menu Home, Categories, Analysis, All Transactions, pengingat backup | PWA dengan tema gelap; [kode](https://github.com/gammaSpeck/expense-tracker) |
| [ExpenseWise](https://exwise.vercel.app/) | Tampilan Month, Day, Year, kalender, tab Income | Tampilan masih sederhana; ada ajakan install PWA |
| [TailExpense](https://tailexpense.tonmoydeb.com) | Halaman pembuka dan nuansa warna hijau | Baru halaman pembuka yang dilihat |

Referensi lain dari deskripsi toko aplikasi dan galeri desain, belum dibuka satu per satu: [Pefi](https://play.google.com/store/apps/details?id=app.pefi), [Fynn](https://apps.apple.com/app/id6758525384), [Dribbble: Expense Tracker App](https://dribbble.com/shots/24560839-Expense-Tracker-App), [Dribbble: Finance Mobile App design](https://dribbble.com/shots/23695469-Finance-Mobile-App-design).

Yang diambil dari Ollo (dari tangkapan layar Google Play):

- Beranda: kartu total saldo dengan rincian pemasukan dan pengeluaran bulan ini, lalu daftar dompet (Tunai, bank, e-wallet).
- Sheet tambah transaksi: tab Pengeluaran, Pemasukan, Transfer; deretan ikon kategori; nominal dengan numpad kalkulator; catatan; pilih dompet.
- Riwayat per hari dengan filter waktu, jenis, kategori, dompet, rentang nominal, dan urutan.
- Statistik: donat per kategori utama dengan persentase; pilihan Mingguan, Bulanan, Tahunan, Rentang.
- Anggaran bulanan dengan persen terpakai dan kartu progres per kategori; target tabungan dengan persen tercapai.
- Ada di Ollo tapi tidak dibuat: tagihan dan pengingat, scan struk, Reimburse, Split Bill, CC/Paylater.
