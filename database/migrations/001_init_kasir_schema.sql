-- Migrasi awal skema Aplikasi Kasir - Heidy (MySQL)
-- Standar: ULID CHAR(26) PK, kolom non-PK nullable, prefix singkatan nama tabel

CREATE TABLE IF NOT EXISTS `kasir_kategori_datas` (
  `id` CHAR(26) NOT NULL,
  `kkd_nama` VARCHAR(120) NULL,
  `kkd_keterangan` VARCHAR(255) NULL,
  `kkd_created_at` DATETIME NULL,
  `kkd_updated_at` DATETIME NULL,
  `kkd_deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_kkd_deleted` (`kkd_deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kasir_satuan_datas` (
  `id` CHAR(26) NOT NULL,
  `ksd_nama` VARCHAR(80) NULL,
  `ksd_kode` VARCHAR(30) NULL,
  `ksd_grup` VARCHAR(40) NULL,
  `ksd_faktor_dasar` DECIMAL(15,4) NULL,
  `ksd_created_at` DATETIME NULL,
  `ksd_updated_at` DATETIME NULL,
  `ksd_deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_ksd_grup` (`ksd_grup`),
  INDEX `idx_ksd_deleted` (`ksd_deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kasir_produk_datas` (
  `id` CHAR(26) NOT NULL,
  `kpd_kategori_id` CHAR(26) NULL,
  `kpd_satuan_dasar_id` CHAR(26) NULL,
  `kpd_kode` VARCHAR(80) NULL,
  `kpd_nama` VARCHAR(160) NULL,
  `kpd_harga_jual` DECIMAL(15,2) NULL,
  `kpd_harga_modal` DECIMAL(15,2) NULL,
  `kpd_stok` DECIMAL(15,4) NULL,
  `kpd_stok_minimum` DECIMAL(15,4) NULL,
  `kpd_aktif` TINYINT(1) NULL,
  `kpd_created_at` DATETIME NULL,
  `kpd_updated_at` DATETIME NULL,
  `kpd_deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_kpd_kategori` (`kpd_kategori_id`),
  INDEX `idx_kpd_satuan` (`kpd_satuan_dasar_id`),
  INDEX `idx_kpd_deleted` (`kpd_deleted_at`),
  CONSTRAINT `fk_kpd_kategori` FOREIGN KEY (`kpd_kategori_id`) REFERENCES `kasir_kategori_datas` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_kpd_satuan` FOREIGN KEY (`kpd_satuan_dasar_id`) REFERENCES `kasir_satuan_datas` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kasir_transaksi_datas` (
  `id` CHAR(26) NOT NULL,
  `ktd_client_uuid` CHAR(36) NULL,
  `ktd_nomor_nota` VARCHAR(50) NULL,
  `ktd_tanggal` DATETIME NULL,
  `ktd_metode_bayar` VARCHAR(30) NULL,
  `ktd_total_item` INT NULL,
  `ktd_subtotal` DECIMAL(15,2) NULL,
  `ktd_diskon` DECIMAL(15,2) NULL,
  `ktd_total_akhir` DECIMAL(15,2) NULL,
  `ktd_jumlah_bayar` DECIMAL(15,2) NULL,
  `ktd_kembalian` DECIMAL(15,2) NULL,
  `ktd_catatan` VARCHAR(255) NULL,
  `ktd_created_at` DATETIME NULL,
  `ktd_updated_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `uq_ktd_client_uuid` (`ktd_client_uuid`),
  INDEX `idx_ktd_tanggal` (`ktd_tanggal`),
  INDEX `idx_ktd_nota` (`ktd_nomor_nota`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `kasir_transaksi_detail_datas` (
  `id` CHAR(26) NOT NULL,
  `ktdd_transaksi_id` CHAR(26) NULL,
  `ktdd_produk_id` CHAR(26) NULL,
  `ktdd_nama_produk` VARCHAR(160) NULL,
  `ktdd_satuan_beli_id` CHAR(26) NULL,
  `ktdd_nama_satuan_beli` VARCHAR(80) NULL,
  `ktdd_qty_beli` DECIMAL(15,4) NULL,
  `ktdd_faktor_konversi` DECIMAL(15,6) NULL,
  `ktdd_qty_stok_terpakai` DECIMAL(15,4) NULL,
  `ktdd_harga_satuan_beli` DECIMAL(15,2) NULL,
  `ktdd_subtotal` DECIMAL(15,2) NULL,
  `ktdd_created_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_ktdd_transaksi` (`ktdd_transaksi_id`),
  INDEX `idx_ktdd_produk` (`ktdd_produk_id`),
  CONSTRAINT `fk_ktdd_transaksi` FOREIGN KEY (`ktdd_transaksi_id`) REFERENCES `kasir_transaksi_datas` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ktdd_produk` FOREIGN KEY (`ktdd_produk_id`) REFERENCES `kasir_produk_datas` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ktdd_satuan` FOREIGN KEY (`ktdd_satuan_beli_id`) REFERENCES `kasir_satuan_datas` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
