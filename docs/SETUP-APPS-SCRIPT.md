# Panduan Setup Google Apps Script (Sinkron Sheets & Draf Gmail)

Panduan langkah demi langkah untuk menghubungkan ItoCash dengan Google Sheets milikmu sendiri (Tahap 2). Seluruh data keuangan tetap tersimpan di akun Google milikmu, tidak pernah lewat server pihak ketiga.

## Bagian 1: Pasang Sinkron Google Sheets (Tahap 2)

### 1. Buat Google Spreadsheet Baru
1. Buka Google Sheets dan buat Spreadsheet kosong baru, beri nama misalnya **ItoCash Data**.
2. Tidak perlu membuat tab/sheet secara manual — skrip akan membuatkan seluruh tab (`dompet`, `kategori`, `transaksi`, `anggaran`, `targetTabungan`, `setoranTabungan`, `aturanInputCepat`, `draf`, `pengaturan`) secara otomatis saat sinkron pertama.

### 2. Pasang Kode Apps Script
1. Di menu atas Spreadsheet, klik **Extensions → Apps Script**.
2. Hapus isi bawaan di berkas `Code.gs`.
3. Buka berkas `apps-script/Code.gs` dari repositori ini, salin seluruh isinya, lalu tempel ke `Code.gs` di editor Apps Script.
4. Klik ikon **Save** (atau `Ctrl+S`).

### 3. Buat Token Rahasia di Script Properties
1. Siapkan satu string acak sepanjang minimal **32 karakter** (gabungan huruf besar, huruf kecil, dan angka, misalnya dihasilkan dari password manager).
2. Di editor Apps Script, buka menu **Project Settings** (ikon roda gigi di kiri).
3. Gulir ke bagian **Script Properties**, klik **Add script property**:
   - **Property**: `TOKEN`
   - **Value**: *(tempel token acak 32+ karakter milikmu)*
4. Klik **Save script properties**.
5. **Penting**: Jangan pernah menuliskan token ini di dalam kode `Code.gs`, catatan publik, atau repositori GitHub.

### 4. Deploy sebagai Web App
1. Klik tombol **Deploy → New deployment** di kanan atas editor Apps Script.
2. Klik ikon roda gigi di samping *Select type* → pilih **Web app**.
3. Isi pengaturan berikut:
   - **Description**: `ItoCash Sync v1`
   - **Execute as**: **Me** (akun Google-mu)
   - **Who has access**: **Anyone** *(wajib agar aplikasi ItoCash di GitHub Pages bisa mengirim permintaan; keamanan dijaga oleh `TOKEN`)*
4. Klik **Deploy**.
5. Saat muncul permintaan izin (*Authorize access*), pilih akun Google-mu. Jika muncul layar *"Google hasn't verified this app"*, klik **Advanced → Go to ... (unsafe) → Allow** (aman karena skrip ini kamu sendiri yang membuatnya dan hanya berjalan di akunmu).
6. Salin **Web app URL** yang berakhiran `/exec`.

### 5. Hubungkan di Pengaturan ItoCash
1. Buka aplikasi **ItoCash** → menu **Pengaturan** → bagian **Sinkron Google Sheets**.
2. Tempel **Web app URL** dan **Token rahasia** yang sama persis.
3. Klik **Tes koneksi** untuk memastikan terhubung.
4. Klik **Sinkron sekarang**:
   - Jika Spreadsheet masih kosong, seluruh data lokalmu akan didorong ke Sheet.
   - Jika perangkat baru masih kosong dan Sheet sudah berisi, seluruh data dari Sheet akan ditarik ke perangkat.
   - Jika keduanya sudah berisi data, ItoCash akan menampilkan ringkasan penggabungan (`updatedAt` terbaru menang) untuk kamu konfirmasi sebelum diterapkan.

## Peringatan Keamanan & Cara Ganti Token

- Web app Apps Script memakai akses **Anyone**, sehingga **siapa pun yang mengetahui URL Web App sekaligus `TOKEN`-mu** dapat membaca atau menulis isi Spreadsheet tersebut.
- Perlakukan URL dan `TOKEN` seperti kata sandi: gunakan token acak yang panjang (32+ karakter), jangan bagikan tangkapan layar yang menampilkan token, dan jangan pernah memasukkannya ke file di repositori publik.
- **Cara mengganti (rotasi) token jika curiga bocor**:
  1. Buka **Project Settings → Script Properties** di Apps Script, ubah nilai `TOKEN` ke string acak baru, lalu simpan.
  2. Perbarui token yang sama di menu **Pengaturan → Sinkron Google Sheets** di setiap perangkatmu.
  3. Token lama langsung ditolak secara otomatis.

## Bagian 2: Aktifkan Pembaca Email Gmail (Tahap 3)

Tahap 3 membaca email notifikasi transaksi **hanya dari dua pengirim**:
- `mbanking@bpddiy.co.id` (BPD DIY Syariah: QRPAY termasuk tip, Transfer BPD DIY, Transfer BI Fast, Pembelian/Top Up DANA & GO-PAY)
- `noreply@jago.com` (Bank Jago: Transaksi via GoPay, Membayar ke merchant, Menerima uang, Transfer & Top Up e-Wallet)

Email promo diabaikan secara otomatis, dan parser **tidak pernah menyimpan nomor rekening, nomor kartu/PAN, nama pemilik rekening, maupun isi email mentah** ke Spreadsheet.

### 1. Tambahkan Berkas `parser.js` ke Proyek Apps Script
1. Buka kembali editor Apps Script dari Spreadsheet **ItoCash Data** (**Extensions → Apps Script**).
2. Perbarui isi `Code.gs` dengan versi terbaru dari `apps-script/Code.gs` di repositori ini.
3. Klik tombol **+** di samping tulisan **Files** → pilih **Script** → beri nama `parser` (akan tersimpan sebagai `parser.gs`).
4. Salin seluruh isi berkas `apps-script/parser.js` dari repositori ini lalu tempel ke `parser.gs` tersebut, kemudian tekan **Save** (`Ctrl+S`).

### 2. Deploy Versi Baru Web App
1. Klik **Deploy → Manage deployments** → klik ikon pensil (**Edit**) pada deployment yang sudah ada.
2. Pada dropdown **Version**, pilih **New version** lalu klik **Deploy** (agar URL Web App tetap sama dan tidak perlu diganti di aplikasi).

### 3. Berikan Izin Gmail & Uji `bacaEmail` Sekali
1. Di toolbar atas editor Apps Script, pilih fungsi **`bacaEmail`** dari dropdown fungsi lalu klik **Run**.
2. Muncul dialog izin baru untuk membaca & memberi label Gmail (`ItoCash/diproses`). Pilih akun Google-mu → **Advanced → Go to ... (unsafe) → Allow**.
3. Setelah selesai, periksa tab `draf` di Spreadsheet: email transaksi dalam 3 hari terakhir (jika ada) akan masuk sebagai draf dan thread Gmail-nya otomatis diberi label `ItoCash/diproses`.

### 4. Pasang Pemicu Otomatis Tiap Jam (`pasangTrigger`)
1. Di toolbar atas editor Apps Script, pilih fungsi **`pasangTrigger`** lalu klik **Run** sekali.
2. Pemicu otomatis tiap 1 jam untuk `bacaEmail` akan aktif (aman dijalankan ulang, tidak membuat pemicu ganda).
3. Di aplikasi **ItoCash**, buka **Pengaturan → Periksa Draf Gmail** (atau banner notifikasi di Beranda) lalu ketuk **Ambil dari Gmail** kapan pun ingin memeriksa draf terbaru secara langsung.

### 5. Cara Mencabut Izin atau Mematikan Pembaca Email
- Untuk mematikan pembacaan otomatis sementara: buka menu **Triggers** (ikon jam di kiri editor Apps Script) dan hapus pemicu `bacaEmail`.
- Untuk mencabut akses Gmail & Sheets sepenuhnya: buka pengaturan **Keamanan Akun Google** (Google Account → Security → Third-party apps & services / Akses aplikasi) lalu cabut akses proyek Apps Script **ItoCash Data**.
