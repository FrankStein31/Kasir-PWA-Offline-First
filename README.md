# Kasir PWA Offline-First

Live demo: [https://pos-pwa.page.gd/](https://pos-pwa.page.gd/)

Aplikasi kasir (*Point of Sale*) berbasis **Progressive Web App (PWA)** yang cepat, ringan, dan bekerja **100% offline** menggunakan **IndexedDB (`Dexie.js`)** dengan sinkronisasi otomatis ke **MySQL (`PHP PDO`)**. Dirancang dengan antarmuka *Phone-First Neumorphism* (Mode Terang & Gelap) serta dukungan konversi satuan & harga otomatis.

---

## Video Demo

![Demo Kasir PWA Offline-First](docs/demo/kasir-pwa-demo.gif)

- [Unduh / Putar Video Full HD 1080p (MP4)](https://github.com/FrankStein31/Kasir-PWA-Offline-First/raw/main/docs/demo/kasir-pwa-demo.mp4)
- [Subtitle Bahasa Indonesia (SRT)](docs/demo/kasir-pwa-demo.srt)

---

## Tampilan Aplikasi (Showcase)

### Dashboard (Light & Dark Mode) & Kasir
| Dashboard (Light) | Dashboard (Dark) | Kasir — Pilih Produk | Kasir — Keranjang & Konversi |
| :---: | :---: | :---: | :---: |
| ![Dashboard Light](docs/screenshots/01-dashboard-light.png) | ![Dashboard Dark](docs/screenshots/02-dashboard-dark.png) | ![Kasir Katalog](docs/screenshots/03-kasir-katalog.png) | ![Kasir Keranjang](docs/screenshots/04-kasir-keranjang.png) |

### Manajemen Produk, Satuan, Riwayat & Cetak Struk
| Produk & Perlu Restok | Master Satuan & Konversi | Riwayat & Perbandingan | Detail Nota & Cetak 58mm/80mm |
| :---: | :---: | :---: | :---: |
| ![Produk Restok](docs/screenshots/05-produk-restock.png) | ![Master Satuan](docs/screenshots/06-master-satuan.png) | ![Riwayat Mingguan](docs/screenshots/07-riwayat-mingguan.png) | ![Detail Nota](docs/screenshots/08-detail-nota.png) |

### Pengaturan Toko, Bahasa & Install Aplikasi (PWA)
| Pengaturan Identitas & Bahasa (ID/EN) | Tentang Aplikasi & Install PWA |
| :---: | :---: |
| ![Pengaturan Toko](docs/screenshots/09-pengaturan-toko.png) | ![Tentang Aplikasi](docs/screenshots/10-tentang-aplikasi.png) |

---

## Fitur Utama

- **Offline-First & Auto-Sync MySQL:** Seluruh data produk, kategori, satuan, transaksi, dan pengaturan tersimpan lokal di IndexedDB (`Dexie.js`). Transaksi tetap berjalan saat tidak ada sinyal dan otomatis tersinkron ke MySQL saat koneksi kembali (idempoten via `client_uuid`).
- **Konversi Satuan & Harga Otomatis:** Produk berharga dasar `kg`, `L`, atau `lusin` dapat langsung dibeli dalam `ons`, `gram`, `ml`, atau `pcs` dengan perhitungan harga, subtotal, pemotongan stok, serta penyesuaian qty otomatis mengikuti sisa stok yang tersedia.
- **Manajemen Stok & Restok Cepat (`+ Stok`):** Produk yang habis (`0`) atau menipis otomatis dikelompokkan di bagian paling atas halaman Produk dan Dashboard, lengkap dengan modal **Tambah Stok** 1-ketuk.
- **Dashboard & Perbandingan Mingguan/Bulanan:** Kartu KPI dengan persentase perbandingan (`vs kemarin` & `vs bln lalu`), grafik 7 hari terakhir, serta perbandingan omzet **Minggu Ini vs Minggu Lalu** dan **Bulan Ini vs Bulan Lalu** di halaman Riwayat.
- **Cetak Struk Thermal 58mm & 80mm:** Dukungan cetak struk langsung dari browser dengan layout khusus kertas thermal (`css/print-receipt.css`).
- **Kustomisasi Identitas, Logo, Install PWA & Bilingual (ID / EN):** Nama toko, subjudul, logo aplikasi, catatan kaki struk, tema Terang/Gelap, bahasa Indonesia/English, serta tombol **Install Aplikasi** tersedia langsung dari antarmuka.
- **Auto-Check Update & Ketahanan Gangguan Server:** Strategi navigasi *Network-First* dengan fallback cache App Shell, deteksi versi otomatis + *hard refresh* aman tanpa menghapus data IndexedDB, serta ketahanan terhadap gangguan server sementara (`502`/`503`/timeout).

---

## Rumus Konversi Satuan Otomatis

Setiap satuan memiliki **Grup** (`berat`, `jumlah`, `volume`) dan **Faktor Dasar** terhadap unit terkecil grupnya:
- **Berat:** `gram` = `1`, `ons` = `100`, `kg` = `1000`
- **Jumlah:** `pcs` = `1`, `lusin` = `12`, `kodi` = `20`
- **Volume:** `ml` = `1`, `L` = `1000`

Contoh: *Gula Pasir* berharga `Rp 18.000 / kg` (`faktor = 1000`), dibeli `5 ons` (`faktor = 100`):
1. `faktor_konversi = 100 / 1000 = 0.1`
2. `harga_satuan = 18.000 × 0.1 = Rp 1.800 / ons`
3. `subtotal = 5 × 1.800 = Rp 9.000`
4. `stok_terpakai = 5 × 0.1 = 0.5 kg`

---

## Tech Stack & Arsitektur

- **Frontend:** Native HTML5, CSS3 (*Neumorphism UI*), Vanilla JavaScript, `Dexie.js` (IndexedDB), `Chart.js`, Service Worker (`sw.js`).
- **Backend:** Native PHP 8+ (3-Layer Architecture: `controllers/` → `services/` → `repositories/` + `validators/`) dengan `PDO MySQL`.
- **Database:** MySQL / MariaDB (Primary Key ULID `CHAR(26)`, migrasi di `database/migrations/`).

---

## Instalasi Lokal / Hosting

1. Salin `.env.example` menjadi `.env` dan sesuaikan konfigurasi database MySQL:
   ```env
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=kasir_heidy
   DB_USERNAME=root
   DB_PASSWORD=
   ```
2. Jalankan migrasi SQL melalui CLI:
   ```bash
   php database/migrate.php
   ```
3. *(Opsional)* Isi data demo produk & transaksi:
   ```bash
   php database/seed_demo.php
   ```
4. Buka aplikasi melalui browser (disarankan HTTPS untuk dukungan Service Worker & install PWA).

---

## Regenerasi Screenshot Showcase (Playwright)

Untuk memperbarui seluruh screenshot showcase di `docs/screenshots/`:
```bash
python tests/capture-showcase.py
```

---

Dibuat oleh **Frankie Steinlie, S.Tr.Kom** — [Steinlie.tech](https://frankie-steinlie.page.gd/) & [Steinliejoki](https://steinliejoki.page.gd/) ([@FrankStein31](https://github.com/FrankStein31))
