# Panduan onboarding Vendor IMS

## Prinsip utama

Rules Firestore dibuat **satu kali untuk semua vendor**. Tidak perlu mengubah Rules setiap kali menambahkan vendor. Akses ditentukan dari `vendorId` pada profil pengguna dan dicocokkan dengan dokumen identitas vendor serta field `vendorId` pada data milik vendor.

Gunakan ID teknis yang stabil dan sama persis di seluruh dokumen. Contoh untuk Nugra Karsera: `vendor_nugra_karsera`. Nama tampilan (`Nugra Karsera`) berbeda dari ID teknis tersebut. Jangan memakai `vendorID`, UID akun, atau nama tampilan sebagai pengganti field `vendorId`.

## Dokumen dan akun yang perlu disiapkan

### 1. Akun Firebase Authentication — bukan dokumen Firestore

Admin membuat akun Email/Password di Firebase Authentication dan mencatat UID yang dihasilkan. UID ini dipakai sebagai ID dokumen profil di langkah berikutnya. Jangan mencatat atau membagikan password vendor di Firestore atau catatan ini.

### 2. Profil pengguna — dibuat oleh Admin

Buat dokumen `users/{UID_AUTH}` di Firestore. `{UID_AUTH}` harus persis sama dengan UID dari Firebase Authentication. Isi field berikut:

```text
role: "vendor"                  // string
isActive: true                   // boolean
vendorId: "vendor_nugra_karsera" // string; ganti sesuai vendor
```

`vendorId` harus sama persis dengan ID dokumen vendor. Jangan gunakan `vendorID` (huruf D besar).

### 3. Identitas vendor — dibuat otomatis atau oleh Admin

Dokumen harus berada di `vendors/{VENDOR_ID}` agar Rules dapat memverifikasi identitas vendor. Field yang digunakan aplikasi:

```text
name: "Nugra Karsera" // string, nama tampilan
```

Aplikasi membuat/memperbarui dokumen ini saat Admin menyimpan barang dengan vendor tersebut. ID dibuat dari nama secara konsisten (contoh `Nugra Karsera` menjadi `vendor_nugra_karsera`). Jika akan menyiapkan akun vendor sebelum barangnya dibuat, Admin dapat membuat dokumen identitas ini lebih dahulu di Firebase Console. Periksa agar ID-nya unik dan sama dengan `vendorId` pada profil.

### 4. Dokumen `inventory` dan `transactions` — umumnya dibuat aplikasi

**Jangan membuat dokumen kosong secara manual** untuk stok atau transaksi yang akan dicatat melalui aplikasi. Admin memilih vendor pada barang; aplikasi menyimpan `vendorId` pada barang dan meneruskannya ke dokumen inventori serta transaksi baru.

Contoh field penting pada dokumen inventori yang disinkronkan aplikasi:

```text
 type: "inventory"
 name: "Nama barang"
 code: "KODE-BARANG"
 location: "Depo"                   // salah satu lokasi yang tersedia di aplikasi
 stock: 10                            // number
 vendor: "Nugra Karsera"             // nama tampilan
 vendorId: "vendor_nugra_karsera"   // string, kunci akses vendor
 date: "2025-01-31T00:00:00.000Z"   // tanggal/waktu pencatatan
```

Contoh transaksi dibuat aplikasi saat stok awal, stok masuk/keluar, atau pemindahan dicatat. Field pentingnya mencakup:

```text
 type: "STOCK_IN"                    // contoh: INITIAL_STOCK, STOCK_IN, STOCK_OUT, TRANSFER
 productId: "ID-BARANG"
 productName: "Nama barang"
 code: "KODE-BARANG"
 vendorId: "vendor_nugra_karsera"   // string
 quantity: 2                           // number
 date: "2025-01-31"                  // tanggal transaksi
 createdAt: "2025-01-31T10:00:00.000Z" // waktu pencatatan
```

Aplikasi juga menyimpan rincian transaksi lain seperti lokasi asal/tujuan, jumlah stok sebelum/sesudah, alasan, dan catatan sesuai jenis transaksi. Biarkan aplikasi membentuk field-field itu agar formatnya konsisten.

## Urutan menambahkan vendor baru

1. Tentukan nama tampilan dan ID teknis unik. Contoh: `Nugra Karsera` → `vendor_nugra_karsera`. Catat ID ini.
2. Buat akun Email/Password di Firebase Authentication melalui proses Admin; salin UID-nya.
3. Buat dokumen `vendors/{VENDOR_ID}` lebih dulu, **atau** biarkan aplikasi membuatnya ketika Admin menyimpan barang dengan nama vendor tersebut. Pastikan ID hasil aplikasi sama dengan ID yang akan dipakai profil.
4. Di aplikasi sebagai Admin, tambahkan atau edit barang dan pilih vendor. Simpan barang. Dokumen inventori dan transaksi baru selanjutnya akan membawa `vendorId` secara otomatis.
5. Buat `users/{UID_AUTH}` dengan field `role`, `isActive`, dan `vendorId` seperti contoh di atas. Aktifkan akun hanya setelah identitas vendor dan pemetaan data siap.
6. Publikasikan Rules aman yang berlaku umum di Firebase Console untuk project yang dipakai aplikasi. Jangan gunakan aturan terbuka seperti `allow read, write: if true`.
7. Masuk sebagai Vendor dan uji bahwa hanya data dengan `vendorId` miliknya yang dapat dibaca. Vendor tidak boleh dapat menulis data atau membaca snapshot global Admin.

## Data lama

Dokumen `inventory` dan `transactions` yang sudah ada tidak otomatis dapat dianggap milik vendor. Tambahkan field string `vendorId` hanya pada dokumen yang kepemilikannya telah diverifikasi. Untuk banyak dokumen, buat daftar pemetaan yang ditinjau Admin dan backup terlebih dahulu; jangan melakukan bulk update berdasarkan nama tampilan saja.

Setelah produk yang sudah terverifikasi disimpan Admin dengan vendor yang benar, sinkronisasi aplikasi dapat mengisi `vendorId` pada dokumen inventori lokasinya. Transaksi lama tetap perlu ditinjau/dipetakan terpisah; jangan mengubah pemilik transaksi tanpa verifikasi.

## Koleksi yang tidak perlu dibuat manual

- `inventory` dan `transactions`: dibuat/diperbarui aplikasi ketika Admin mencatat barang dan transaksi.
- `ims_workspace/inventoryState`: snapshot aplikasi yang dibuat/dikelola aplikasi dan hanya untuk Admin; jangan membuat profil Vendor atau memberi Vendor akses ke snapshot ini.
- Koleksi `products`: Rules mungkin menyediakan jalurnya, tetapi alur aplikasi ini menggunakan snapshot Admin dan koleksi `inventory`/`transactions` untuk akses vendor. Jangan menambahkan dokumen di sana kecuali ada fitur lain yang secara khusus memerlukannya.

## Checklist jika Vendor tidak bisa masuk atau datanya kosong

- UID akun Authentication sama dengan ID dokumen `users/{UID_AUTH}`.
- Profil memiliki `role: "vendor"`, `isActive: true`, dan field persis `vendorId`.
- Dokumen `vendors/{VENDOR_ID}` ada; ID dokumen itu sama persis dengan `vendorId` profil.
- Dokumen `inventory`/`transactions` yang harus terlihat memiliki field string `vendorId` yang sama persis. Nama `vendor` saja tidak cukup.
- Rules yang benar sudah dipublikasikan pada project Firebase yang sama dengan aplikasi.
- Jika Rules tampak benar tetapi muncul `Missing or insufficient permissions`, periksa logika Rules dan kecocokan field pada dokumen, bukan dengan melonggarkan akses.

## Contoh lengkap: Nugra Karsera

```text
Firebase Authentication:
  akun Email/Password
  UID: <UID dari Authentication>

users/<UID dari Authentication>:
  role: "vendor"
  isActive: true
  vendorId: "vendor_nugra_karsera"

vendors/vendor_nugra_karsera:
  name: "Nugra Karsera"

inventory/<dibuat aplikasi untuk barang/lokasi Nugra>:
  type: "inventory"
  name: "Nama barang"
  code: "KODE-BARANG"
  location: "Depo"
  stock: 10
  vendor: "Nugra Karsera"
  vendorId: "vendor_nugra_karsera"
  date: "<tanggal/waktu pencatatan>"

transactions/<dibuat aplikasi saat transaksi Nugra>:
  type: "STOCK_IN"
  productId: "<ID barang>"
  productName: "Nama barang"
  code: "KODE-BARANG"
  vendorId: "vendor_nugra_karsera"
  quantity: 2
  date: "<tanggal transaksi>"
  createdAt: "<waktu pencatatan>"
```

Ganti placeholder dengan nilai nyata. Buat manual hanya dokumen profil pengguna dan, jika belum dibuat melalui alur Admin, dokumen identitas vendor. Jangan menyalin placeholder ke Firestore.
